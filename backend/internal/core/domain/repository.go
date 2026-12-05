package domain

import "context"

type BagRepository interface {
	NearbyListings(ctx context.Context, f NearbyFilter) ([]Listing, error)
	GetListing(ctx context.Context, id string) (*Listing, error)
	CreateListing(ctx context.Context, in CreateListingInput) (*Listing, error)
	CreateListingReview(ctx context.Context, userID, listingID string, input CreateReviewInput) (*Review, error)
	CreateBusinessReview(ctx context.Context, userID, businessID string, input CreateReviewInput) (*Review, error)
	ListingReviews(ctx context.Context, listingID string) (*ReviewList, error)
	BusinessReviews(ctx context.Context, businessID string) (*ReviewList, error)
	Reserve(ctx context.Context, userID, listingID string, input ReservationInput) (*Reservation, error)
	ListReservations(ctx context.Context, userID string, scope ReservationScope) ([]Reservation, error)
	CancelReservation(ctx context.Context, userID, reservationID string) error
	CompletePickup(ctx context.Context, ownerID, code string) (*Reservation, error)
	BusinessOverview(ctx context.Context, ownerID string) (*BusinessOverview, error)
	BusinessListings(ctx context.Context, ownerID string) ([]BusinessListing, error)
	BusinessReservations(ctx context.Context, ownerID string) ([]Reservation, error)
	GetUserStats(ctx context.Context, userID string) (*UserStats, error)
	AddFavorite(ctx context.Context, userID, businessID string) error
	RemoveFavorite(ctx context.Context, userID, businessID string) error
	ListFavoriteListings(ctx context.Context, userID string) ([]Listing, error)
	ListFavoriteBusinesses(ctx context.Context, userID string) ([]FavoriteBusiness, error)
	UpdateFavoriteBusinessNotifications(ctx context.Context, userID, businessID string, enabled bool) error
	GetUserPreferences(ctx context.Context, userID string) (*UserPreferences, error)
	UpdateUserPreferences(ctx context.Context, userID string, preferences UserPreferences) (*UserPreferences, error)
	RegisterPushToken(ctx context.Context, userID, token, platform string) error
	RemovePushToken(ctx context.Context, userID, token string) error
}
