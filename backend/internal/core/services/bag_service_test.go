package services

import (
	"context"
	"errors"
	"math"
	"strings"
	"testing"
	"time"

	"nightbag/internal/core/domain"
)

type reviewRepositoryStub struct {
	domain.BagRepository
	input domain.CreateReviewInput
}

func (r *reviewRepositoryStub) CreateListingReview(_ context.Context, _, _ string, input domain.CreateReviewInput) (*domain.Review, error) {
	r.input = input
	return &domain.Review{Rating: input.Rating, Comment: input.Comment}, nil
}

func (r *reviewRepositoryStub) CreateBusinessReview(_ context.Context, _, _ string, input domain.CreateReviewInput) (*domain.Review, error) {
	r.input = input
	return &domain.Review{Rating: input.Rating, Comment: input.Comment}, nil
}

func TestCreateBusinessReviewValidatesAndTrims(t *testing.T) {
	repo := &reviewRepositoryStub{}
	svc := NewBagService(repo)
	if _, err := svc.CreateBusinessReview(context.Background(), "user", "business",
		domain.CreateReviewInput{Rating: 0, Comment: "test"}); !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("invalid rating must be rejected, got %v", err)
	}
	if _, err := svc.CreateBusinessReview(context.Background(), "user", "business",
		domain.CreateReviewInput{Rating: 4, Comment: "  yorum  "}); err != nil || repo.input.Comment != "yorum" {
		t.Fatalf("business review must be trimmed, got %+v, %v", repo.input, err)
	}
}

type listingRepositoryStub struct {
	domain.BagRepository
}

func (r *listingRepositoryStub) CreateListing(_ context.Context, input domain.CreateListingInput) (*domain.Listing, error) {
	return &domain.Listing{PhotoURL: input.PhotoURL}, nil
}

func TestNearbyRejectsNonFiniteValues(t *testing.T) {
	svc := NewBagService(nil)
	tests := []domain.NearbyFilter{
		{Lat: math.NaN(), Lon: 29},
		{Lat: 40, Lon: math.Inf(1)},
		{Lat: 40, Lon: 29, RadiusM: math.NaN()},
	}
	for _, filter := range tests {
		if _, err := svc.NearbyListings(context.Background(), filter); !errors.Is(err, domain.ErrInvalidInput) {
			t.Fatalf("beklenen geçersiz girdi hatası, alınan: %v", err)
		}
	}
}

func TestNearbyRejectsLongSearchQuery(t *testing.T) {
	svc := NewBagService(nil)
	_, err := svc.NearbyListings(context.Background(), domain.NearbyFilter{
		Lat: 40, Lon: 29, Query: strings.Repeat("x", 101),
	})
	if !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("beklenen geçersiz girdi hatası, alınan: %v", err)
	}

}

func TestNearbyRejectsInvalidSort(t *testing.T) {
	_, err := NewBagService(nil).NearbyListings(context.Background(), domain.NearbyFilter{
		Lat: 40, Lon: 29, Sort: "rating; DROP TABLE reviews",
	})
	if !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("invalid sort must be rejected, got %v", err)
	}
}

func TestCreateListingRejectsNumericOverflow(t *testing.T) {
	svc := NewBagService(nil)
	_, err := svc.CreateListing(context.Background(), domain.CreateListingInput{
		Title:         "Geçerli başlık",
		Category:      domain.CategoryFirin,
		OriginalValue: maxPrice + 1,
		Price:         1,
		Quantity:      1,
	})
	if !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("beklenen geçersiz girdi hatası, alınan: %v", err)
	}
}

func TestCreateListingAcceptsUploadedBagPhoto(t *testing.T) {
	repo := &listingRepositoryStub{}
	svc := NewBagService(repo)
	photoURL := "/uploads/0123456789abcdef0123456789abcdef.jpg"
	pickupDate := time.Now().In(turkeyTZ).AddDate(0, 0, 1).Format("2006-01-02")

	listing, err := svc.CreateListing(context.Background(), domain.CreateListingInput{
		Title: "Sürpriz çanta", Category: domain.CategoryFirin,
		OriginalValue: 100, Price: 50, Quantity: 1,
		PickupDate: pickupDate, PickupStart: "20:00", PickupEnd: "21:00",
		PhotoURL: &photoURL,
	})
	if err != nil {
		t.Fatalf("yüklenen çanta fotoğrafı kabul edilmeliydi: %v", err)
	}
	if listing.PhotoURL == nil || *listing.PhotoURL != photoURL {
		t.Fatalf("fotoğraf bağlantısı korunmadı: %v", listing.PhotoURL)
	}
}

func TestCreateReviewValidatesAndTrimsInput(t *testing.T) {
	tests := []domain.CreateReviewInput{
		{Rating: 0, Comment: "yorum"},
		{Rating: 6, Comment: "yorum"},
		{Rating: 5, Comment: "  "},
		{Rating: 5, Comment: strings.Repeat("x", 1001)},
	}
	for _, input := range tests {
		if _, err := NewBagService(nil).CreateListingReview(context.Background(), "user", "listing", input); !errors.Is(err, domain.ErrInvalidInput) {
			t.Fatalf("beklenen geçersiz değerlendirme hatası, alınan: %v", err)
		}
	}

	repo := &reviewRepositoryStub{}
	review, err := NewBagService(repo).CreateListingReview(context.Background(), "user", "listing", domain.CreateReviewInput{
		Rating: 5, Comment: "  Çok iyiydi  ",
	})
	if err != nil {
		t.Fatalf("geçerli değerlendirme reddedildi: %v", err)
	}
	if repo.input.Comment != "Çok iyiydi" || review.Comment != "Çok iyiydi" {
		t.Fatalf("yorum boşlukları temizlenmedi: %q", repo.input.Comment)
	}

	if _, err := NewBagService(&reviewRepositoryStub{}).CreateListingReview(
		context.Background(), "user", "listing",
		domain.CreateReviewInput{Rating: 5, Comment: strings.Repeat("ş", 1000)},
	); err != nil {
		t.Fatalf("1000 karakterlik Türkçe yorum kabul edilmeliydi: %v", err)
	}
}

func TestReserveRequiresTermsAcceptance(t *testing.T) {
	svc := NewBagService(nil)
	_, err := svc.Reserve(context.Background(), "user-id", "listing-id", domain.ReservationInput{
		Quantity: 1,
	})
	if !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("beklenen geçersiz girdi hatası, alınan: %v", err)
	}
}

func TestUpdateUserPreferencesValidatesRadiusAndCategories(t *testing.T) {
	svc := NewBagService(nil)
	tests := []domain.UserPreferences{
		{SearchRadiusM: 499, NotificationsEnabled: true},
		{SearchRadiusM: 50001, NotificationsEnabled: true},
		{SearchRadiusM: 5000, FavoriteCategories: []string{"unknown"}},
		{SearchRadiusM: 5000, FavoriteCategories: []string{"firin", "firin"}},
	}
	for _, preferences := range tests {
		if _, err := svc.UpdateUserPreferences(context.Background(), "user-id", preferences); !errors.Is(err, domain.ErrInvalidInput) {
			t.Fatalf("beklenen geçersiz tercih hatası, alınan: %v", err)
		}
	}
}

func TestUpdateUserPreferencesValidatesLocation(t *testing.T) {
	svc := NewBagService(nil)
	_, err := svc.UpdateUserPreferences(context.Background(), "user-id", domain.UserPreferences{
		SearchRadiusM: 5000,
		Location:      &domain.UserLocation{Latitude: math.NaN(), Longitude: 29, Label: "Konum"},
	})
	if !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("beklenen geçersiz konum hatası, alınan: %v", err)
	}
}

func TestRegisterPushTokenValidatesTokenAndPlatform(t *testing.T) {
	svc := NewBagService(nil)
	tests := []struct {
		name, token, platform string
	}{
		{name: "missing token", platform: "ios"},
		{name: "invalid token format", token: "not-a-push-token", platform: "ios"},
		{name: "invalid platform", token: "ExpoPushToken[abc123]", platform: "web"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			err := svc.RegisterPushToken(context.Background(), "user-id", test.token, test.platform)
			if !errors.Is(err, domain.ErrInvalidInput) {
				t.Fatalf("beklenen geçersiz girdi hatası, alınan: %v", err)
			}
		})
	}
}
