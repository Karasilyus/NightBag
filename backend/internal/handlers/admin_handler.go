package handlers

import (
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"nightbag/internal/core/domain"
	"nightbag/internal/core/services"
	"nightbag/internal/repository"
)

type AdminHandler struct {
	repo    *repository.AdminRepository
	authSvc *services.AuthService
}

func NewAdminHandler(repo *repository.AdminRepository, authSvc *services.AuthService) *AdminHandler {
	return &AdminHandler{repo: repo, authSvc: authSvc}
}

func (h *AdminHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/admin/dashboard", h.auth(h.dashboard))
	mux.HandleFunc("GET /api/v1/admin/businesses", h.auth(h.businesses))
	mux.HandleFunc("PATCH /api/v1/admin/businesses/{id}/approval", h.auth(h.approveBusiness))
	mux.HandleFunc("PUT /api/v1/admin/businesses/{id}", h.auth(h.updateBusiness))
	mux.HandleFunc("GET /api/v1/admin/businesses/{id}/stats", h.auth(h.businessStats))
	mux.HandleFunc("GET /api/v1/admin/users", h.auth(h.users))
	mux.HandleFunc("PATCH /api/v1/admin/users/{id}/ban", h.auth(h.banUser))
	mux.HandleFunc("POST /api/v1/admin/users/{id}/password-change", h.auth(h.requirePasswordChange))
	mux.HandleFunc("POST /api/v1/admin/users/password-change", h.auth(h.requirePasswordChangeMany))
	mux.HandleFunc("GET /api/v1/admin/complaints", h.auth(h.complaints))
	mux.HandleFunc("GET /api/v1/admin/reviews", h.auth(h.businessReviews))
	mux.HandleFunc("PATCH /api/v1/admin/complaints/{id}", h.auth(h.updateComplaint))
	mux.HandleFunc("POST /api/v1/complaints", h.userAuth(h.createComplaint))
	mux.HandleFunc("GET /api/v1/users/me/complaints", h.userAuth(h.myComplaints))
	mux.HandleFunc("GET /api/v1/businesses", h.publicBusinesses)
	mux.HandleFunc("GET /api/v1/businesses/{id}", h.publicBusiness)
	mux.HandleFunc("POST /api/v1/reviews/{id}/reports", h.userAuth(h.reportBusinessReview))
	mux.HandleFunc("DELETE /api/v1/admin/reviews/{id}", h.auth(h.deleteBusinessReview))
	mux.HandleFunc("GET /api/v1/users/me/notifications", h.userAuth(h.notifications))
}

func (h *AdminHandler) publicBusinesses(w http.ResponseWriter, r *http.Request) {
	items, err := h.repo.PublicBusinesses(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (h *AdminHandler) publicBusiness(w http.ResponseWriter, r *http.Request) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	item, err := h.repo.PublicBusiness(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, item)
}

func (h *AdminHandler) reportBusinessReview(w http.ResponseWriter, r *http.Request, userID string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Message string `json:"message"`
	}
	if !decode(w, r, &req) {
		return
	}
	req.Message = strings.TrimSpace(req.Message)
	if n := utf8.RuneCountInString(req.Message); n < 10 || n > 1000 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Bildirim 10 ile 1000 karakter arasında olmalı"})
		return
	}
	if err := h.repo.ReportBusinessReview(r.Context(), userID, id, req.Message); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusCreated)
}

func (h *AdminHandler) deleteBusinessReview(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	if err := h.repo.DeleteBusinessReview(r.Context(), id); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AdminHandler) userAuth(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID, ok, err := h.authSvc.UserID(r.Context(), r)
		if err != nil {
			writeError(w, err)
			return
		}
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "giriş yapmanız gerekiyor"})
			return
		}
		next(w, r, userID)
	}
}

func (h *AdminHandler) auth(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID, ok, err := h.authSvc.UserID(r.Context(), r)
		if err != nil {
			writeError(w, err)
			return
		}
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "giriş yapmanız gerekiyor"})
			return
		}
		user, err := h.authSvc.GetAuthUser(r.Context(), userID)
		if err != nil {
			writeError(w, err)
			return
		}
		if user.Role != domain.RoleAdmin {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "bu işlem için admin yetkisi gerekir"})
			return
		}
		next(w, r, userID)
	}
}

func (h *AdminHandler) dashboard(w http.ResponseWriter, r *http.Request, _ string) {
	data, err := h.repo.Dashboard(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func parseAdminPage(r *http.Request) (int, int, error) {
	page, pageSize := 1, 20
	query := r.URL.Query()
	if rawPage := query.Get("page"); rawPage != "" {
		value, err := strconv.Atoi(rawPage)
		if err != nil || value < 1 {
			return 0, 0, domain.ErrInvalidInput
		}
		page = value
	}
	if rawPageSize := query.Get("page_size"); rawPageSize != "" {
		value, err := strconv.Atoi(rawPageSize)
		if err != nil || value < 1 {
			return 0, 0, domain.ErrInvalidInput
		}
		pageSize = value
	}
	if pageSize > 100 {
		pageSize = 100
	}
	return page, pageSize, nil
}

func adminSearch(r *http.Request) (string, error) {
	search := strings.TrimSpace(r.URL.Query().Get("q"))
	if utf8.RuneCountInString(search) > 100 {
		return "", domain.ErrInvalidInput
	}
	return search, nil
}

func adminDateFilter(r *http.Request, key string) (string, error) {
	value := strings.TrimSpace(r.URL.Query().Get(key))
	if value == "" {
		return "", nil
	}
	if _, err := time.Parse(time.DateOnly, value); err != nil {
		return "", domain.ErrInvalidInput
	}
	return value, nil
}

func (h *AdminHandler) businesses(w http.ResponseWriter, r *http.Request, _ string) {
	page, pageSize, err := parseAdminPage(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "sayfalama bilgisi geçersiz"})
		return
	}
	search, err := adminSearch(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "arama metni en fazla 100 karakter olabilir"})
		return
	}
	createdFrom, err := adminDateFilter(r, "created_from")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "başlangıç tarihi YYYY-AA-GG biçiminde olmalı"})
		return
	}
	createdTo, err := adminDateFilter(r, "created_to")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "bitiş tarihi YYYY-AA-GG biçiminde olmalı"})
		return
	}
	sortOrder := r.URL.Query().Get("sort")
	if sortOrder == "" {
		sortOrder = "desc"
	}
	if sortOrder != "asc" && sortOrder != "desc" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "sıralama değeri geçersiz"})
		return
	}
	data, err := h.repo.Businesses(r.Context(), page, pageSize, search, createdFrom, createdTo, sortOrder)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func (h *AdminHandler) approveBusiness(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Status string `json:"status"`
		Reason string `json:"reason"`
	}
	if !decode(w, r, &req) {
		return
	}
	if err := h.repo.SetBusinessApproval(r.Context(), id, req.Status, req.Reason); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AdminHandler) updateBusiness(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var b domain.Business
	if !decode(w, r, &b) {
		return
	}
	b.ID = id
	if b.Name == "" || b.Address == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "firma adı ve adres zorunlu"})
		return
	}
	if b.Category != "firin" && b.Category != "kafe" && b.Category != "tatli" && b.Category != "yemek" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz kategori"})
		return
	}
	if b.Lat < -90 || b.Lat > 90 || b.Lon < -180 || b.Lon > 180 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz konum"})
		return
	}
	data, err := h.repo.UpdateBusiness(r.Context(), id, b)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func (h *AdminHandler) businessStats(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	data, err := h.repo.BusinessStats(r.Context(), id)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func (h *AdminHandler) users(w http.ResponseWriter, r *http.Request, _ string) {
	page, pageSize, err := parseAdminPage(r)
	if err != nil {
		writeError(w, err)
		return
	}
	search, err := adminSearch(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "arama metni en fazla 100 karakter olabilir"})
		return
	}
	createdFrom, err := adminDateFilter(r, "created_from")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "başlangıç tarihi YYYY-AA-GG biçiminde olmalı"})
		return
	}
	createdTo, err := adminDateFilter(r, "created_to")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "bitiş tarihi YYYY-AA-GG biçiminde olmalı"})
		return
	}
	sortOrder := r.URL.Query().Get("sort")
	if sortOrder == "" {
		sortOrder = "desc"
	}
	if sortOrder != "asc" && sortOrder != "desc" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "sıralama değeri geçersiz"})
		return
	}
	data, err := h.repo.Users(r.Context(), page, pageSize, search, createdFrom, createdTo, sortOrder)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func (h *AdminHandler) banUser(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Banned *bool `json:"banned"`
	}
	if !decode(w, r, &req) || req.Banned == nil {
		if req.Banned == nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "banned alanı zorunlu"})
		}
		return
	}
	if err := h.repo.SetUserBan(r.Context(), id, *req.Banned); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AdminHandler) requirePasswordChange(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Message string `json:"message"`
	}
	if !decode(w, r, &req) {
		return
	}
	title := "Zorunlu şifre değişikliği"
	message := req.Message
	if message == "" {
		message = "Güvenliğiniz için lütfen şifrenizi şimdi değiştirin."
	}
	if err := h.repo.RequirePasswordChange(r.Context(), id, title, message); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AdminHandler) requirePasswordChangeMany(w http.ResponseWriter, r *http.Request, _ string) {
	var req struct {
		UserIDs []string `json:"user_ids"`
		Message string   `json:"message"`
	}
	if !decode(w, r, &req) {
		return
	}
	if len(req.UserIDs) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "en az bir kullanıcı seçilmelidir"})
		return
	}
	seen := make(map[string]struct{}, len(req.UserIDs))
	for _, id := range req.UserIDs {
		if !domain.IsUUID(id) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz kullanıcı kimliği"})
			return
		}
		if _, exists := seen[id]; exists {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "aynı kullanıcı birden fazla seçilemez"})
			return
		}
		seen[id] = struct{}{}
	}
	title := "Zorunlu şifre değişikliği"
	message := req.Message
	if message == "" {
		message = "Güvenliğiniz için lütfen şifrenizi şimdi değiştirin."
	}
	if err := h.repo.RequirePasswordChangeMany(r.Context(), req.UserIDs, title, message); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AdminHandler) complaints(w http.ResponseWriter, r *http.Request, _ string) {
	page, pageSize, err := parseAdminPage(r)
	if err != nil {
		writeError(w, err)
		return
	}
	search, err := adminSearch(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "arama metni en fazla 100 karakter olabilir"})
		return
	}
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	if status == "all" {
		status = ""
	}
	if status != "" && status != "open" && status != "in_review" && status != "resolved" && status != "rejected" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "şikayet durumu geçersiz"})
		return
	}
	data, err := h.repo.Complaints(r.Context(), page, pageSize, search, status)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func (h *AdminHandler) businessReviews(w http.ResponseWriter, r *http.Request, _ string) {
	page, pageSize, err := parseAdminPage(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "sayfalama bilgisi geçersiz"})
		return
	}
	search, err := adminSearch(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "arama metni en fazla 100 karakter olabilir"})
		return
	}
	data, err := h.repo.BusinessReviews(r.Context(), page, pageSize, search)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func (h *AdminHandler) myComplaints(w http.ResponseWriter, r *http.Request, userID string) {
	page, pageSize, err := parseAdminPage(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "sayfalama bilgisi geçersiz"})
		return
	}
	data, err := h.repo.UserComplaints(r.Context(), userID, page, pageSize)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, data)
}

func (h *AdminHandler) updateComplaint(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if !decode(w, r, &req) {
		return
	}
	if err := h.repo.UpdateComplaint(r.Context(), id, req.Status, req.Note); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AdminHandler) createComplaint(w http.ResponseWriter, r *http.Request, userID string) {
	var req struct {
		Subject    string `json:"subject"`
		Message    string `json:"message"`
		BusinessID string `json:"business_id"`
		ListingID  string `json:"listing_id"`
	}
	if !decode(w, r, &req) {
		return
	}
	if req.Subject == "" || req.Message == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "konu ve mesaj zorunlu"})
		return
	}
	if (req.BusinessID != "" && !domain.IsUUID(req.BusinessID)) || (req.ListingID != "" && !domain.IsUUID(req.ListingID)) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz işletme veya çanta kimliği"})
		return
	}
	if req.BusinessID != "" && req.ListingID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "işletme şikayeti teslim alınmış bir çantayla ilişkilendirilmeli"})
		return
	}
	data, err := h.repo.CreateComplaint(r.Context(), userID, req.Subject, req.Message, req.BusinessID, req.ListingID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, data)
}

func (h *AdminHandler) notifications(w http.ResponseWriter, r *http.Request, userID string) {
	data, err := h.repo.Notifications(r.Context(), userID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"notifications": data})
}
