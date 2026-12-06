package handlers

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"nightbag/internal/core/domain"
	"nightbag/internal/core/services"
)

type BagHandler struct {
	svc                    *services.BagService
	authSvc                *services.AuthService
	paymentSvc             *services.PaymentService
	notificationDispatcher *services.NotificationDispatcher
	uploadDir              string
	loginLim               *loginLimiter
	authIPLim              *loginLimiter
	registerIPLim          *loginLimiter
}

func NewBagHandler(
	svc *services.BagService,
	authSvc *services.AuthService,
	paymentSvc *services.PaymentService,
	notificationDispatcher *services.NotificationDispatcher,
) *BagHandler {
	uploadDir := os.Getenv("UPLOAD_DIR")
	if uploadDir == "" {
		uploadDir = "./uploads"
	}
	return &BagHandler{
		svc:                    svc,
		authSvc:                authSvc,
		paymentSvc:             paymentSvc,
		notificationDispatcher: notificationDispatcher,
		uploadDir:              uploadDir,
		loginLim:               newDefaultLoginLimiter(),
		authIPLim:              newLoginLimiter(60, 15*time.Minute),
		registerIPLim:          newLoginLimiter(5, time.Hour),
	}
}

func (h *BagHandler) Register(mux *http.ServeMux) {
	// Herkese açık
	mux.HandleFunc("GET /api/v1/listings/nearby", h.nearby)
	mux.HandleFunc("GET /api/v1/listings/{id}", h.getListing)
	mux.HandleFunc("GET /api/v1/listings/{id}/reviews", h.listingReviews)
	mux.HandleFunc("POST /api/v1/listings/{id}/reviews", h.auth(h.createListingReview))
	mux.HandleFunc("GET /api/v1/businesses/{id}/reviews", h.businessReviews)
	mux.HandleFunc("POST /api/v1/businesses/{id}/reviews", h.auth(h.createBusinessReview))

	// Kimlik doğrulama
	mux.HandleFunc("POST /api/v1/auth/register", h.register)
	mux.HandleFunc("POST /api/v1/auth/login", h.login)
	mux.HandleFunc("POST /api/v1/auth/logout", h.auth(h.logout))
	mux.HandleFunc("PUT /api/v1/auth/password", h.auth(h.changePassword))

	// Müşteri
	mux.HandleFunc("GET /api/v1/users/me/stats", h.auth(h.getUserStats))
	mux.HandleFunc("PUT /api/v1/users/me", h.auth(h.updateMe))
	mux.HandleFunc("GET /api/v1/users/me/preferences", h.auth(h.getUserPreferences))
	mux.HandleFunc("PUT /api/v1/users/me/preferences", h.auth(h.updateUserPreferences))
	mux.HandleFunc("POST /api/v1/users/me/push-token", h.auth(h.registerPushToken))
	mux.HandleFunc("DELETE /api/v1/users/me/push-token", h.auth(h.removePushToken))
	mux.HandleFunc("POST /api/v1/listings/{id}/reserve", h.auth(h.reserve))
	mux.HandleFunc("GET /api/v1/reservations", h.auth(h.listReservations))
	mux.HandleFunc("POST /api/v1/reservations/{id}/cancel", h.auth(h.cancelReservation))

	mux.HandleFunc("POST /api/v1/favorites/{businessID}", h.auth(h.addFavorite))
	mux.HandleFunc("DELETE /api/v1/favorites/{businessID}", h.auth(h.removeFavorite))
	mux.HandleFunc("PUT /api/v1/favorites/{businessID}/notifications", h.auth(h.updateFavoriteBusinessNotifications))

	mux.HandleFunc("GET /api/v1/users/me", h.auth(h.getMe))
	mux.HandleFunc("GET /api/v1/favorites", h.auth(h.listFavorites))
	mux.HandleFunc("GET /api/v1/favorites/businesses", h.auth(h.listFavoriteBusinesses))

	mux.HandleFunc("POST /api/v1/business/{businessID}/listings", h.auth(h.createListing))
	mux.HandleFunc("GET /api/v1/business/listings", h.auth(h.businessListings))
	mux.HandleFunc("GET /api/v1/business/overview", h.auth(h.overview))
	mux.HandleFunc("GET /api/v1/business/me", h.auth(h.myBusiness))
	mux.HandleFunc("PUT /api/v1/business/me", h.auth(h.updateMyBusiness))
	mux.HandleFunc("POST /api/v1/business/me/photo", h.auth(h.uploadBusinessPhoto))
	mux.HandleFunc("POST /api/v1/business/me/listings/photo", h.auth(h.uploadListingPhoto))
	mux.HandleFunc("GET /api/v1/business/reservations", h.auth(h.businessReservations))
	mux.HandleFunc("POST /api/v1/business/pickups", h.auth(h.completePickup))
	mux.Handle("GET /uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir(h.uploadDir))))
}

func (h *BagHandler) auth(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		uid, ok, err := h.authSvc.UserID(r.Context(), r)
		if err != nil {
			writeError(w, err)
			return
		}
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "giriş yapmanız gerekiyor"})
			return
		}
		next(w, r, uid)
	}
}
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("json encode: %v", err)
	}
}

func writeError(w http.ResponseWriter, err error) {
	status := http.StatusInternalServerError
	msg := "sunucu hatası"

	switch {
	case errors.Is(err, domain.ErrComplaintPickupRequired):
		status, msg = http.StatusBadRequest, err.Error()
	case errors.Is(err, domain.ErrReviewNotEligible):
		status, msg = http.StatusForbidden, err.Error()
	case errors.Is(err, domain.ErrInvalidInput):
		status, msg = http.StatusBadRequest, err.Error()
	case errors.Is(err, domain.ErrNotFound), errors.Is(err, domain.ErrReservationNotFound):
		status, msg = http.StatusNotFound, err.Error()
	case errors.Is(err, domain.ErrUserNotFound), errors.Is(err, domain.ErrInvalidCredentials):
		status, msg = http.StatusUnauthorized, err.Error()
	case errors.Is(err, domain.ErrUserBanned):
		status, msg = http.StatusForbidden, err.Error()
	case errors.Is(err, domain.ErrBusinessPending):
		status, msg = http.StatusForbidden, err.Error()
	case errors.Is(err, domain.ErrBusinessRejected):
		status, msg = http.StatusForbidden, err.Error()
	case errors.Is(err, domain.ErrBusinessNotFound):
		status, msg = http.StatusNotFound, err.Error()
	case errors.Is(err, domain.ErrEmailTaken):
		status, msg = http.StatusConflict, err.Error()
	case errors.Is(err, domain.ErrForbidden), errors.Is(err, domain.ErrOwnListing):
		status, msg = http.StatusForbidden, err.Error()
	case errors.Is(err, domain.ErrReservationLimit),
		errors.Is(err, domain.ErrListingNotAvailable),
		errors.Is(err, domain.ErrInsufficientStock),
		errors.Is(err, domain.ErrPickupWindowPassed),
		errors.Is(err, domain.ErrNotCancellable),
		errors.Is(err, domain.ErrRefundPending):
		status, msg = http.StatusConflict, err.Error()
	case errors.Is(err, domain.ErrRefundFailed), errors.Is(err, domain.ErrRefundNotRetryable):
		status, msg = http.StatusBadGateway, err.Error()
	case errors.Is(err, domain.ErrPaymentProvider):
		status, msg = http.StatusBadGateway, err.Error()
	case errors.Is(err, domain.ErrPaymentRejected):
		status, msg = http.StatusBadGateway, err.Error()
	default:
		var providerErr *services.IyzicoHTTPError
		if errors.As(err, &providerErr) {
			status = http.StatusBadGateway
			msg = "iyzico ödeme isteğini işleyemedi"
		} else {
			log.Printf("internal error: %v", err)
		}
	}
	writeJSON(w, status, map[string]string{"error": msg})
}

func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return false
	}
	return true
}

func pathUUID(w http.ResponseWriter, r *http.Request, name string) (string, bool) {
	v := r.PathValue(name)
	if !domain.IsUUID(v) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": name + " geçerli bir UUID olmalı"})
		return "", false
	}
	return v, true
}

// ---------- herkese açık ----------

func (h *BagHandler) nearby(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()

	lat, err1 := strconv.ParseFloat(q.Get("lat"), 64)
	lon, err2 := strconv.ParseFloat(q.Get("lon"), 64)
	if err1 != nil || err2 != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "lat ve lon zorunlu"})
		return
	}
	var radius float64
	if rawRadius := q.Get("radius"); rawRadius != "" {
		parsedRadius, parseErr := strconv.ParseFloat(rawRadius, 64)
		if parseErr != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "radius geçerli bir sayı olmalı"})
			return
		}
		radius = parsedRadius
	}
	limit, _ := strconv.Atoi(q.Get("limit"))

	items, err := h.svc.NearbyListings(r.Context(), domain.NearbyFilter{
		Lat: lat, Lon: lon, RadiusM: radius,
		Category: domain.BagCategory(q.Get("category")),
		Query:    q.Get("q"),
		Limit:    limit,
		Sort:     q.Get("sort"),
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *BagHandler) getListing(w http.ResponseWriter, r *http.Request) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	l, err := h.svc.GetListing(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, l)
}

func (h *BagHandler) listingReviews(w http.ResponseWriter, r *http.Request) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	reviews, err := h.svc.ListingReviews(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, reviews)
}

func (h *BagHandler) businessReviews(w http.ResponseWriter, r *http.Request) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	reviews, err := h.svc.BusinessReviews(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, reviews)
}

func (h *BagHandler) createListingReview(w http.ResponseWriter, r *http.Request, userID string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Rating  int    `json:"rating"`
		Comment string `json:"comment"`
	}
	if !decode(w, r, &req) {
		return
	}
	review, err := h.svc.CreateListingReview(r.Context(), userID, id, domain.CreateReviewInput{
		Rating: req.Rating, Comment: req.Comment,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, review)
}

func (h *BagHandler) createBusinessReview(w http.ResponseWriter, r *http.Request, userID string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Rating  int    `json:"rating"`
		Comment string `json:"comment"`
	}
	if !decode(w, r, &req) {
		return
	}
	review, err := h.svc.CreateBusinessReview(r.Context(), userID, id, domain.CreateReviewInput{
		Rating: req.Rating, Comment: req.Comment,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, review)
}

// ---------- müşteri ----------

func (h *BagHandler) reserve(w http.ResponseWriter, r *http.Request, userID string) {
	listingID, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Quantity      int  `json:"quantity"`
		AcceptedTerms bool `json:"accepted_terms"`
	}
	if r.ContentLength != 0 && !decode(w, r, &req) {
		return
	}
	if req.Quantity == 0 {
		req.Quantity = 1
	}

	res, err := h.svc.Reserve(r.Context(), userID, listingID, domain.ReservationInput{
		Quantity: req.Quantity, AcceptedTerms: req.AcceptedTerms,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, res)
}

func (h *BagHandler) listReservations(w http.ResponseWriter, r *http.Request, userID string) {
	items, err := h.svc.ListReservations(r.Context(), userID, domain.ReservationScope(r.URL.Query().Get("status")))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *BagHandler) cancelReservation(w http.ResponseWriter, r *http.Request, userID string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	if err := h.paymentSvc.CancelReservation(r.Context(), userID, id, clientIP(r)); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *BagHandler) registerPushToken(w http.ResponseWriter, r *http.Request, userID string) {
	var req struct {
		Token    string `json:"token"`
		Platform string `json:"platform"`
	}
	if !decode(w, r, &req) {
		return
	}
	if err := h.svc.RegisterPushToken(r.Context(), userID, req.Token, req.Platform); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *BagHandler) removePushToken(w http.ResponseWriter, r *http.Request, userID string) {
	var req struct {
		Token string `json:"token"`
	}
	if !decode(w, r, &req) {
		return
	}
	if err := h.svc.RemovePushToken(r.Context(), userID, req.Token); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ---------- işletme ----------

type createListingRequest struct {
	Title         string   `json:"title"`
	Category      string   `json:"category"`
	Description   string   `json:"description"`
	ContentTags   []string `json:"content_tags"`
	AllergenNote  *string  `json:"allergen_note"`
	OriginalValue float64  `json:"original_value"`
	Price         float64  `json:"price"`
	Quantity      int      `json:"quantity"`
	PickupDate    string   `json:"pickup_date"`
	PickupStart   string   `json:"pickup_start"`
	PickupEnd     string   `json:"pickup_end"`
	PhotoURL      *string  `json:"photo_url"`
}

func (h *BagHandler) createListing(w http.ResponseWriter, r *http.Request, ownerID string) {
	businessID, ok := pathUUID(w, r, "businessID")
	if !ok {
		return
	}
	var req createListingRequest
	if !decode(w, r, &req) {
		return
	}

	l, err := h.svc.CreateListing(r.Context(), domain.CreateListingInput{
		BusinessID:    businessID,
		OwnerID:       ownerID,
		Title:         req.Title,
		Category:      domain.BagCategory(req.Category),
		Description:   req.Description,
		ContentTags:   req.ContentTags,
		AllergenNote:  req.AllergenNote,
		OriginalValue: req.OriginalValue,
		Price:         req.Price,
		Quantity:      req.Quantity,
		PickupDate:    req.PickupDate,
		PickupStart:   req.PickupStart,
		PickupEnd:     req.PickupEnd,
		PhotoURL:      req.PhotoURL,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	if h.notificationDispatcher != nil {
		h.notificationDispatcher.ListingPublished(l.ID)
	}
	writeJSON(w, http.StatusCreated, l)
}

func (h *BagHandler) overview(w http.ResponseWriter, r *http.Request, ownerID string) {
	o, err := h.svc.BusinessOverview(r.Context(), ownerID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, o)
}

func (h *BagHandler) businessListings(w http.ResponseWriter, r *http.Request, ownerID string) {
	items, err := h.svc.BusinessListings(r.Context(), ownerID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *BagHandler) completePickup(w http.ResponseWriter, r *http.Request, ownerID string) {
	var req struct {
		Code string `json:"code"`
	}
	if !decode(w, r, &req) {
		return
	}
	res, err := h.svc.CompletePickup(r.Context(), ownerID, req.Code)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (h *BagHandler) getUserStats(w http.ResponseWriter, r *http.Request, userID string) {
	stats, err := h.svc.GetUserStats(r.Context(), userID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, stats)
}

func (h *BagHandler) addFavorite(w http.ResponseWriter, r *http.Request, userID string) {
	businessID, ok := pathUUID(w, r, "businessID")
	if !ok {
		return
	}
	if err := h.svc.AddFavorite(r.Context(), userID, businessID); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"status": "ok"})
}

func (h *BagHandler) removeFavorite(w http.ResponseWriter, r *http.Request, userID string) {
	businessID, ok := pathUUID(w, r, "businessID")
	if !ok {
		return
	}
	if err := h.svc.RemoveFavorite(r.Context(), userID, businessID); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *BagHandler) listFavoriteBusinesses(w http.ResponseWriter, r *http.Request, userID string) {
	items, err := h.svc.ListFavoriteBusinesses(r.Context(), userID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *BagHandler) updateFavoriteBusinessNotifications(w http.ResponseWriter, r *http.Request, userID string) {
	businessID, ok := pathUUID(w, r, "businessID")
	if !ok {
		return
	}
	var req struct {
		Enabled *bool `json:"enabled"`
	}
	if !decode(w, r, &req) {
		return
	}
	if req.Enabled == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "enabled alanı zorunlu"})
		return
	}
	if err := h.svc.UpdateFavoriteBusinessNotifications(r.Context(), userID, businessID, *req.Enabled); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *BagHandler) getMe(w http.ResponseWriter, r *http.Request, userID string) {
	u, err := h.authSvc.GetAuthUser(r.Context(), userID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

func (h *BagHandler) businessReservations(w http.ResponseWriter, r *http.Request, ownerID string) {
	items, err := h.svc.BusinessReservations(r.Context(), ownerID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *BagHandler) logout(w http.ResponseWriter, r *http.Request, userID string) {
	if err := h.authSvc.RevokeTokens(r.Context(), userID); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *BagHandler) listFavorites(w http.ResponseWriter, r *http.Request, userID string) {
	items, err := h.svc.ListFavoriteListings(r.Context(), userID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *BagHandler) updateMe(w http.ResponseWriter, r *http.Request, userID string) {
	var req struct {
		FullName string `json:"full_name"`
		Phone    string `json:"phone"`
	}
	if !decode(w, r, &req) {
		return
	}
	user, err := h.authSvc.UpdateUserProfile(r.Context(), userID, req.FullName, req.Phone)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (h *BagHandler) getUserPreferences(w http.ResponseWriter, r *http.Request, userID string) {
	preferences, err := h.svc.GetUserPreferences(r.Context(), userID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, preferences)
}

func (h *BagHandler) updateUserPreferences(w http.ResponseWriter, r *http.Request, userID string) {
	var preferences domain.UserPreferences
	if !decode(w, r, &preferences) {
		return
	}
	savedPreferences, err := h.svc.UpdateUserPreferences(r.Context(), userID, preferences)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, savedPreferences)
}

func (h *BagHandler) updateMyBusiness(w http.ResponseWriter, r *http.Request, ownerID string) {
	var req struct {
		Name        string  `json:"name"`
		Category    string  `json:"category"`
		Description string  `json:"description"`
		Address     string  `json:"address"`
		District    string  `json:"district"`
		Lat         float64 `json:"lat"`
		Lon         float64 `json:"lon"`
		Phone       string  `json:"phone"`
		PhotoURL    *string `json:"photo_url"`
	}
	if !decode(w, r, &req) {
		return
	}
	current, err := h.authSvc.MyBusiness(r.Context(), ownerID)
	if err != nil {
		writeError(w, err)
		return
	}
	updated, err := h.authSvc.UpdateMyBusiness(r.Context(), ownerID, domain.Business{
		ID: current.ID, Name: req.Name, Category: req.Category, Description: req.Description,
		Address: req.Address, District: req.District, Lat: req.Lat, Lon: req.Lon,
		Phone: req.Phone, PhotoURL: req.PhotoURL,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

const (
	maxBusinessPhotoBytes  = 5 << 20
	maxBusinessPhotoPixels = 20_000_000
)

func (h *BagHandler) uploadBusinessPhoto(w http.ResponseWriter, r *http.Request, ownerID string) {
	if _, err := h.authSvc.MyBusiness(r.Context(), ownerID); err != nil {
		writeError(w, err)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxBusinessPhotoBytes+(1<<20))
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "görsel en fazla 5 MB olabilir"})
		} else {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçerli bir görsel dosyası gerekli"})
		}
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}

	file, _, err := r.FormFile("file")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "görsel dosyası gerekli"})
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, maxBusinessPhotoBytes+1))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "görsel okunamadı"})
		return
	}
	if len(data) > maxBusinessPhotoBytes {
		writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "görsel en fazla 5 MB olabilir"})
		return
	}

	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width < 1 || config.Height < 1 ||
		int64(config.Width)*int64(config.Height) > maxBusinessPhotoPixels {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçerli ve uygun boyutta bir görsel yükleyin"})
		return
	}
	extension := ""
	switch format {
	case "jpeg":
		extension = ".jpg"
	case "png":
		extension = ".png"
	default:
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "yalnızca JPEG veya PNG görseller destekleniyor"})
		return
	}

	if err := os.MkdirAll(h.uploadDir, 0755); err != nil {
		log.Printf("business photo directory: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "görsel sunucuya kaydedilemedi"})
		return
	}
	randomName := make([]byte, 16)
	if _, err := rand.Read(randomName); err != nil {
		log.Printf("business photo filename: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "görsel sunucuya kaydedilemedi"})
		return
	}
	filename := hex.EncodeToString(randomName) + extension
	destination := filepath.Join(h.uploadDir, filename)
	if err := os.WriteFile(destination, data, 0644); err != nil {
		log.Printf("business photo write: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "görsel sunucuya kaydedilemedi"})
		return
	}

	writeJSON(w, http.StatusCreated, map[string]string{"photo_url": "/uploads/" + filename})
}

func (h *BagHandler) uploadListingPhoto(w http.ResponseWriter, r *http.Request, ownerID string) {
	h.uploadBusinessPhoto(w, r, ownerID)
}

func (h *BagHandler) changePassword(w http.ResponseWriter, r *http.Request, userID string) {
	if !h.loginLim.allow("password:" + userID) {
		w.Header().Set("Retry-After", "900")
		writeJSON(w, http.StatusTooManyRequests, map[string]string{
			"error": "çok fazla şifre değiştirme isteği, lütfen 15 dakika sonra tekrar deneyin",
		})
		return
	}
	var req struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if !decode(w, r, &req) {
		return
	}
	result, err := h.authSvc.ChangePassword(r.Context(), userID, req.CurrentPassword, req.NewPassword)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}
