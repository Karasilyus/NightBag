package repository

import "testing"

func TestPaginate(t *testing.T) {
	tests := []struct {
		name          string
		page          int
		pageSize      int
		total         int
		wantPage      int
		wantOffset    int
		wantTotalPage int
	}{
		{name: "middle page", page: 2, pageSize: 20, total: 45, wantPage: 2, wantOffset: 20, wantTotalPage: 3},
		{name: "clamps past last page", page: 9, pageSize: 20, total: 45, wantPage: 3, wantOffset: 40, wantTotalPage: 3},
		{name: "empty result", page: 4, pageSize: 20, total: 0, wantPage: 1, wantOffset: 0, wantTotalPage: 0},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			page, offset, metadata := paginate(tt.page, tt.pageSize, tt.total)
			if page != tt.wantPage || offset != tt.wantOffset || metadata.TotalPages != tt.wantTotalPage {
				t.Fatalf(
					"paginate() = (%d, %d, %d pages), want (%d, %d, %d pages)",
					page, offset, metadata.TotalPages, tt.wantPage, tt.wantOffset, tt.wantTotalPage,
				)
			}
		})
	}
}
