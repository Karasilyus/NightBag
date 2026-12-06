package services

import (
	"encoding/json"
	"errors"
	"net/url"
	"testing"

	"nightbag/internal/core/domain"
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

func TestCallbackURLForPlatform(t *testing.T) {
	service := &PaymentService{
		callbackURL:  "https://api.example.test/api/v1/payments/iyzico/callback?source=checkout",
		webReturnURL: "https://nightbag.example.test/payment/complete",
	}

	nativeURL, err := service.callbackURLForPlatform("native")
	if err != nil {
		t.Fatalf("native callback URL error = %v", err)
	}
	if nativeURL != service.callbackURL {
		t.Fatalf("native callback URL = %q, want %q", nativeURL, service.callbackURL)
	}

	webURL, err := service.callbackURLForPlatform("web")
	if err != nil {
		t.Fatalf("web callback URL error = %v", err)
	}
	parsed, err := url.Parse(webURL)
	if err != nil {
		t.Fatalf("url.Parse() error = %v", err)
	}
	if parsed.Query().Get("platform") != "web" || parsed.Query().Get("source") != "checkout" {
		t.Fatalf("web callback query = %q", parsed.RawQuery)
	}

	if _, err := service.callbackURLForPlatform("desktop"); !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("invalid platform error = %v, want ErrInvalidInput", err)
	}
	service.webReturnURL = "file:///payment/complete"
	if _, err := service.callbackURLForPlatform("web"); !errors.Is(err, domain.ErrPaymentProvider) {
		t.Fatalf("invalid web return URL error = %v, want ErrPaymentProvider", err)
	}
}
