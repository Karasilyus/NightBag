package services

import (
	"encoding/json"
	"testing"
)

func TestRefundResponseDecimalPrice(t *testing.T) {
	tests := []struct {
		name string
		json string
		want float64
	}{
		{name: "string decimal", json: `{"status":"success","price":"125.50"}`, want: 125.50},
		{name: "numeric decimal", json: `{"status":"success","price":125.5}`, want: 125.5},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var response refundResponse
			if err := json.Unmarshal([]byte(tt.json), &response); err != nil {
				t.Fatalf("json.Unmarshal() error = %v", err)
			}
			if float64(response.Price) != tt.want {
				t.Fatalf("response.Price = %v, want %v", float64(response.Price), tt.want)
			}
		})
	}
}
