package handlers

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"

	"github.com/jackc/pgx/v5/pgxpool"

	"nightbag/internal/core/domain"
	"nightbag/internal/core/services"
)

const maxProfilePhotoBytes = 5 << 20

type UserPhotoHandler struct {
	pool      *pgxpool.Pool
	authSvc   *services.AuthService
	uploadDir string
}

func NewUserPhotoHandler(pool *pgxpool.Pool, authSvc *services.AuthService, uploadDir string) *UserPhotoHandler {
	return &UserPhotoHandler{pool: pool, authSvc: authSvc, uploadDir: uploadDir}
}

func (h *UserPhotoHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/users/me/photo", h.auth(h.getPhoto))
	mux.HandleFunc("POST /api/v1/users/me/photo", h.auth(h.uploadPhoto))
}

func (h *UserPhotoHandler) auth(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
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

func (h *UserPhotoHandler) getPhoto(w http.ResponseWriter, r *http.Request, userID string) {
	var photoURL string
	if err := h.pool.QueryRow(r.Context(),
		`SELECT COALESCE(photo_url, '') FROM users WHERE id = $1`, userID,
	).Scan(&photoURL); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"photo_url": photoURL})
}

func (h *UserPhotoHandler) uploadPhoto(w http.ResponseWriter, r *http.Request, userID string) {
	r.Body = http.MaxBytesReader(w, r.Body, maxProfilePhotoBytes+(1<<20))
	if err := r.ParseMultipartForm(maxProfilePhotoBytes); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Fotoğraf yüklenemedi. JPEG veya PNG dosyası 5 MB’tan küçük olmalı."})
		return
	}
	defer cleanupMultipartForm(r)

	file, _, err := r.FormFile("file")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Yüklenecek fotoğraf seçilmedi."})
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, maxProfilePhotoBytes+1))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Fotoğraf okunamadı. Dosyayı yeniden seçip deneyin."})
		return
	}
	if len(data) == 0 || len(data) > maxProfilePhotoBytes {
		writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "Profil fotoğrafı boş olamaz ve 5 MB’tan küçük olmalı."})
		return
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width < 1 || config.Height < 1 || int64(config.Width)*int64(config.Height) > 40_000_000 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Geçerli bir JPEG veya PNG fotoğrafı seçin."})
		return
	}
	if format != "jpeg" && format != "png" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Yalnızca JPEG veya PNG fotoğrafları destekleniyor."})
		return
	}

	random := make([]byte, 16)
	if _, err := rand.Read(random); err != nil {
		writeError(w, err)
		return
	}
	extension := ".jpg"
	if format == "png" {
		extension = ".png"
	}
	filename := hex.EncodeToString(random) + extension
	if err := os.MkdirAll(h.uploadDir, 0755); err != nil {
		writeError(w, err)
		return
	}
	destination := filepath.Join(h.uploadDir, filename)
	if err := os.WriteFile(destination, data, 0644); err != nil {
		writeError(w, err)
		return
	}

	photoURL := "/uploads/" + filename
	command, err := h.pool.Exec(r.Context(),
		`UPDATE users SET photo_url = $2 WHERE id = $1`, userID, photoURL,
	)
	if err != nil {
		if removeErr := os.Remove(destination); removeErr != nil && !errors.Is(removeErr, os.ErrNotExist) {
			writeError(w, fmt.Errorf("profil fotoğrafı kaydedilemedi (%v); yüklenen dosya temizlenemedi: %w", err, removeErr))
			return
		}
		writeError(w, err)
		return
	}
	if command.RowsAffected() == 0 {
		if removeErr := os.Remove(destination); removeErr != nil && !errors.Is(removeErr, os.ErrNotExist) {
			writeError(w, fmt.Errorf("%w; yüklenen fotoğraf temizlenemedi: %v", domain.ErrUserNotFound, removeErr))
			return
		}
		writeError(w, domain.ErrUserNotFound)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"photo_url": photoURL})
}

func cleanupMultipartForm(form *http.Request) {
	if form.MultipartForm != nil {
		if err := form.MultipartForm.RemoveAll(); err != nil {
			log.Printf("multipart geçici dosyaları temizlenemedi: %v", err)
		}
	}
}
