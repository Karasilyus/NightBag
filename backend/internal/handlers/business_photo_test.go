package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"nightbag/internal/core/domain"
	"nightbag/internal/core/services"
)

type businessPhotoAuthRepository struct {
	domain.AuthRepository
}

func (businessPhotoAuthRepository) GetBusinessByOwner(context.Context, string) (*domain.Business, error) {
	return &domain.Business{ID: "business-id", Name: "Test business"}, nil
}

func TestUploadBusinessPhotoStoresValidPNG(t *testing.T) {
	uploadDir := t.TempDir()
	authSvc := services.NewAuthService(businessPhotoAuthRepository{}, "test-secret")
	handler := &BagHandler{authSvc: authSvc, uploadDir: uploadDir}

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	file, err := writer.CreateFormFile("file", "business.png")
	if err != nil {
		t.Fatal(err)
	}
	img := image.NewRGBA(image.Rect(0, 0, 1, 1))
	img.Set(0, 0, color.White)
	if err := png.Encode(file, img); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/v1/business/me/photo", &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	recorder := httptest.NewRecorder()
	handler.uploadBusinessPhoto(recorder, req, "owner-id")

	if recorder.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d; body: %s", recorder.Code, http.StatusCreated, recorder.Body.String())
	}
	var response struct {
		PhotoURL string `json:"photo_url"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(response.PhotoURL, "/uploads/") ||
		len(response.PhotoURL) != len("/uploads/")+32+len(".png") ||
		filepath.Ext(response.PhotoURL) != ".png" {
		t.Fatalf("unexpected photo URL: %q", response.PhotoURL)
	}
	filename := filepath.Base(response.PhotoURL)
	if _, err := os.Stat(filepath.Join(uploadDir, filename)); err != nil {
		t.Fatalf("uploaded image was not persisted: %v", err)
	}

	mux := http.NewServeMux()
	mux.Handle("GET /uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir(uploadDir))))
	imageResponse := httptest.NewRecorder()
	mux.ServeHTTP(imageResponse, httptest.NewRequest(http.MethodGet, response.PhotoURL, nil))
	if imageResponse.Code != http.StatusOK {
		t.Fatalf("image GET status = %d, want %d", imageResponse.Code, http.StatusOK)
	}
}

func TestUploadBusinessPhotoRejectsInvalidImage(t *testing.T) {
	handler := &BagHandler{
		authSvc:   services.NewAuthService(businessPhotoAuthRepository{}, "test-secret"),
		uploadDir: t.TempDir(),
	}

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	file, err := writer.CreateFormFile("file", "not-an-image.png")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := file.Write([]byte("not an image")); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/v1/business/me/photo", &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	recorder := httptest.NewRecorder()
	handler.uploadBusinessPhoto(recorder, req, "owner-id")

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d; body: %s", recorder.Code, http.StatusBadRequest, recorder.Body.String())
	}
}
