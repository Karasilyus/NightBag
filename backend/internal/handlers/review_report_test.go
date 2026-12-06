package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestReviewReportRejectsInvalidInput(t *testing.T) {
	tests := []struct {
		id   string
		body string
	}{
		{"not-a-uuid", `{"message":"a sufficiently long report"}`},
		{"d9d4db3f-fadd-4bdb-92e9-17c5d6e4cc08", `{"message":"too short"}`},
		{"d9d4db3f-fadd-4bdb-92e9-17c5d6e4cc08", `{"message":"` + strings.Repeat("x", 1001) + `"}`},
		{"d9d4db3f-fadd-4bdb-92e9-17c5d6e4cc08", `{"message":"a sufficiently long report","extra":true}`},
	}
	for _, tt := range tests {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/reviews/"+tt.id+"/reports", strings.NewReader(tt.body))
		req.SetPathValue("id", tt.id)
		rec := httptest.NewRecorder()
		(&AdminHandler{}).reportBusinessReview(rec, req, "user")
		if rec.Code != http.StatusBadRequest {
			t.Errorf("id %q: expected 400, got %d", tt.id, rec.Code)
		}
	}
}
