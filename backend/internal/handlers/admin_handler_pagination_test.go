package handlers

import (
	"net/http/httptest"
	"testing"
)

func TestParseAdminPage(t *testing.T) {
	tests := []struct {
		name         string
		query        string
		wantPage     int
		wantPageSize int
		wantError    bool
	}{
		{name: "defaults"},
		{name: "custom page", query: "?page=3&page_size=25", wantPage: 3, wantPageSize: 25},
		{name: "caps page size", query: "?page_size=150", wantPage: 1, wantPageSize: 100},
		{name: "rejects invalid page", query: "?page=0", wantError: true},
		{name: "rejects invalid page size", query: "?page_size=0", wantError: true},
		{name: "rejects non numeric page", query: "?page=next", wantError: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			request := httptest.NewRequest("GET", "/api/v1/admin/users"+tt.query, nil)
			page, pageSize, err := parseAdminPage(request)
			if (err != nil) != tt.wantError {
				t.Fatalf("parseAdminPage() error = %v, wantError %v", err, tt.wantError)
			}
			if err != nil {
				return
			}
			wantPage, wantPageSize := tt.wantPage, tt.wantPageSize
			if wantPage == 0 {
				wantPage = 1
			}
			if wantPageSize == 0 {
				wantPageSize = 20
			}
			if page != wantPage || pageSize != wantPageSize {
				t.Fatalf("parseAdminPage() = (%d, %d), want (%d, %d)", page, pageSize, wantPage, wantPageSize)
			}
		})
	}
}
