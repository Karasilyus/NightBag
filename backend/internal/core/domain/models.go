package domain

import (
	"regexp"
	"time"
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

func IsUUID(value string) bool {
	return uuidPattern.MatchString(value)
}

type BagCategory string

const (
	CategoryFirin BagCategory = "firin"
	CategoryKafe  BagCategory = "kafe"
	CategoryYemek BagCategory = "yemek"
	CategoryTatli BagCategory = "tatli"
)

func (c BagCategory) Valid() bool {
	switch c {
	case CategoryFirin, CategoryKafe, CategoryYemek, CategoryTatli,
		"pastane", "cay_evi", "restoran", "hizli_yemek", "market", "manav", "sarkuteri", "kasap", "diger":
		return true
	}
	return false
}

type Listing struct {
	ID                 string      `json:"id"`
	BusinessID         string      `json:"business_id"`
	BusinessName       string      `json:"business_name"`
	Title              string      `json:"title"`
	Category           BagCategory `json:"category"`
	Description        string      `json:"description"`
	ContentTags        []string    `json:"content_tags"`
	AllergenNote       *string     `json:"allergen_note,omitempty"`
	OriginalValue      float64     `json:"original_value"`
	Price              float64     `json:"price"`
	QuantityTotal      int         `json:"quantity_total"`
	QuantityRemaining  int         `json:"quantity_remaining"`
	PickupDate         string      `json:"pickup_date"`  // YYYY-MM-DD
	PickupStart        string      `json:"pickup_start"` // HH:MM
	PickupEnd          string      `json:"pickup_end"`   // HH:MM
	PhotoURL           *string     `json:"photo_url,omitempty"`
	Status             string      `json:"status"`
	Lon                float64     `json:"lon"`
	Lat                float64     `json:"lat"`
	DistanceM          *float64    `json:"distance_m,omitempty"`
	Rating             float64     `json:"rating"`
	ReviewCount        int         `json:"review_count"`
	ListingRating      float64     `json:"listing_rating"`
	ListingReviewCount int         `json:"listing_review_count"`
}

type Review struct {
	ID               string    `json:"id"`
	ReviewerName     string    `json:"reviewer_name"`
	ReviewerPhotoURL *string   `json:"reviewer_photo_url,omitempty"`
	Rating           int       `json:"rating"`
	Comment          string    `json:"comment"`
	CreatedAt        time.Time `json:"created_at"`
}

type ReviewList struct {
	Reviews     []Review `json:"reviews"`
	Rating      float64  `json:"rating"`
	ReviewCount int      `json:"review_count"`
}

type CreateReviewInput struct {
	Rating  int
	Comment string
}

type FavoriteBusiness struct {
	BusinessID           string  `json:"business_id"`
	BusinessName         string  `json:"business_name"`
	PhotoURL             *string `json:"photo_url,omitempty"`
	NotificationsEnabled bool    `json:"notifications_enabled"`
}

type NearbyFilter struct {
	Sort     string
	Lon      float64
	Lat      float64
	RadiusM  float64
	Category BagCategory
	Query    string
	Limit    int
}

type CreateListingInput struct {
	BusinessID    string
	OwnerID       string
	Title         string
	Category      BagCategory
	Description   string
	ContentTags   []string
	AllergenNote  *string
	OriginalValue float64
	Price         float64
	Quantity      int
	PickupDate    string
	PickupStart   string
	PickupEnd     string
	PhotoURL      *string
}

type ReservationInput struct {
	Quantity      int
	AcceptedTerms bool
}

const MaxActiveReservationBags = 4

type ReservationScope string

const (
	ScopeAll    ReservationScope = "all"
	ScopeActive ReservationScope = "active"
	ScopePast   ReservationScope = "past"
)

type Reservation struct {
	ID              string     `json:"id"`
	ListingID       string     `json:"listing_id"`
	BusinessID      string     `json:"business_id"`
	BusinessName    string     `json:"business_name"`
	BusinessAddress string     `json:"business_address"`
	Title           string     `json:"title"`
	PhotoURL        *string    `json:"photo_url,omitempty"`
	PickupDate      string     `json:"pickup_date"`
	PickupStart     string     `json:"pickup_start"`
	PickupEnd       string     `json:"pickup_end"`
	Quantity        int        `json:"quantity"`
	UnitPrice       float64    `json:"unit_price"`
	TotalPrice      float64    `json:"total_price"`
	PickupCode      string     `json:"pickup_code"`
	Status          string     `json:"status"`
	PaymentMethod   string     `json:"payment_method"`
	Lon             float64    `json:"lon"`
	Lat             float64    `json:"lat"`
	CreatedAt       time.Time  `json:"created_at"`
	PickedUpAt      *time.Time `json:"picked_up_at,omitempty"`
}

type TodaysBag struct {
	Title    string  `json:"title"`
	ImageUrl *string `json:"imageUrl"`
}

type BusinessOverview struct {
	Published int        `json:"published"`
	Reserved  int        `json:"reserved"`
	Remaining int        `json:"remaining"`
	TodaysBag *TodaysBag `json:"todaysBag"`
}

type BusinessListing struct {
	ID                string      `json:"id"`
	Title             string      `json:"title"`
	Category          BagCategory `json:"category"`
	Description       string      `json:"description"`
	AllergenNote      *string     `json:"allergen_note,omitempty"`
	OriginalValue     float64     `json:"original_value"`
	Price             float64     `json:"price"`
	QuantityTotal     int         `json:"quantity_total"`
	QuantityRemaining int         `json:"quantity_remaining"`
	PickupDate        string      `json:"pickup_date"`
	PickupStart       string      `json:"pickup_start"`
	PickupEnd         string      `json:"pickup_end"`
	PhotoURL          *string     `json:"photo_url,omitempty"`
	Status            string      `json:"status"`
	IsActive          bool        `json:"is_active"`
	PublishedAt       string      `json:"published_at"`
}

type UserStats struct {
	BagsSaved  int     `json:"bags_saved"`
	MoneySaved float64 `json:"money_saved"`
}

type User struct {
	ID       string `json:"id"`
	FullName string `json:"full_name"`
	Email    string `json:"email"`
	Role     string `json:"role"`
	Phone    string `json:"phone,omitempty"`
}

type UserLocation struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
	Label     string  `json:"label"`
}

type UserPreferences struct {
	SearchRadiusM        int           `json:"search_radius_m"`
	NotificationsEnabled bool          `json:"notifications_enabled"`
	FavoriteCategories   []string      `json:"favorite_categories"`
	Location             *UserLocation `json:"location"`
}

type CheckoutInitResult struct {
	OrderID             string `json:"order_id"`
	PaymentID           string `json:"payment_id,omitempty"`
	Token               string `json:"token"`
	CheckoutFormContent string `json:"checkout_form_content,omitempty"`
	PaymentPageURL      string `json:"payment_page_url,omitempty"`
}

type PaymentOrderStatus struct {
	OrderID       string  `json:"order_id"`
	Status        string  `json:"status"`
	ReservationID *string `json:"reservation_id,omitempty"`
	RefundStatus  string  `json:"refund_status,omitempty"`
}

type AdminDashboard struct {
	UsersTotal        int     `json:"users_total"`
	BusinessesTotal   int     `json:"businesses_total"`
	PendingBusinesses int     `json:"pending_businesses"`
	OpenComplaints    int     `json:"open_complaints"`
	BagsSoldMonth     int     `json:"bags_sold_month"`
	RevenueMonth      float64 `json:"revenue_month"`
}

type PageMetadata struct {
	Page       int `json:"page"`
	PageSize   int `json:"page_size"`
	Total      int `json:"total"`
	TotalPages int `json:"total_pages"`
}

type PaginatedResponse[T any] struct {
	Items      []T          `json:"items"`
	Pagination PageMetadata `json:"pagination"`
}

type AdminBusiness struct {
	ID              string    `json:"id"`
	Name            string    `json:"name"`
	Category        string    `json:"category"`
	Description     string    `json:"description"`
	Address         string    `json:"address"`
	District        string    `json:"district"`
	City            string    `json:"city"`
	Lat             float64   `json:"lat"`
	Lon             float64   `json:"lon"`
	Phone           string    `json:"phone"`
	OwnerName       string    `json:"owner_name"`
	OwnerEmail      string    `json:"owner_email"`
	ApprovalStatus  string    `json:"approval_status"`
	RejectionReason string    `json:"rejection_reason"`
	IsActive        bool      `json:"is_active"`
	BagsSold        int       `json:"bags_sold"`
	Revenue         float64   `json:"revenue"`
	Customers       int       `json:"customers"`
	AveragePrice    float64   `json:"average_price"`
	CreatedAt       time.Time `json:"created_at"`
}

type AdminBagTypeStat struct {
	Category string  `json:"category"`
	BagsSold int     `json:"bags_sold"`
	Revenue  float64 `json:"revenue"`
}

type AdminMonthStat struct {
	Month    string  `json:"month"`
	BagsSold int     `json:"bags_sold"`
	Revenue  float64 `json:"revenue"`
}

type AdminBusinessStats struct {
	BagTypes []AdminBagTypeStat `json:"bag_types"`
	Monthly  []AdminMonthStat   `json:"monthly"`
}

type AdminUser struct {
	ID                     string    `json:"id"`
	FullName               string    `json:"full_name"`
	Email                  string    `json:"email"`
	Role                   string    `json:"role"`
	Phone                  string    `json:"phone"`
	IsBanned               bool      `json:"is_banned"`
	PasswordChangeRequired bool      `json:"password_change_required"`
	CreatedAt              time.Time `json:"created_at"`
}

type Complaint struct {
	ID                string              `json:"id"`
	ReporterID        string              `json:"reporter_id"`
	ReporterName      string              `json:"reporter_name"`
	Subject           string              `json:"subject"`
	Message           string              `json:"message"`
	BusinessID        string              `json:"business_id,omitempty"`
	BusinessName      string              `json:"business_name,omitempty"`
	ListingID         string              `json:"listing_id,omitempty"`
	ListingTitle      string              `json:"listing_title,omitempty"`
	Status            string              `json:"status"`
	AdminNote         string              `json:"admin_note"`
	CreatedAt         string              `json:"created_at"`
	ReviewID          string              `json:"review_id,omitempty"`
	ReviewAuthorID    string              `json:"review_author_id,omitempty"`
	ReviewAuthorName  string              `json:"review_author_name,omitempty"`
	ReviewAuthorEmail string              `json:"review_author_email,omitempty"`
	ReviewComment     string              `json:"review_comment,omitempty"`
	ReviewRating      int                 `json:"review_rating,omitempty"`
	ReviewHistory     []ReviewReservation `json:"review_history,omitempty"`
}

type UserComplaint struct {
	ID           string `json:"id"`
	Subject      string `json:"subject"`
	Message      string `json:"message"`
	BusinessName string `json:"business_name"`
	ListingTitle string `json:"listing_title"`
	Status       string `json:"status"`
	AdminNote    string `json:"admin_note"`
	CreatedAt    string `json:"created_at"`
}

type ReviewReservation struct {
	BusinessName string `json:"business_name"`
	ListingTitle string `json:"listing_title"`
	Status       string `json:"status"`
	CreatedAt    string `json:"created_at"`
}

type AdminBusinessReview struct {
	ID                 string              `json:"id"`
	BusinessID         string              `json:"business_id"`
	BusinessName       string              `json:"business_name"`
	ReviewerID         string              `json:"reviewer_id"`
	ReviewerName       string              `json:"reviewer_name"`
	ReviewerEmail      string              `json:"reviewer_email"`
	Rating             int                 `json:"rating"`
	Comment            string              `json:"comment"`
	CreatedAt          string              `json:"created_at"`
	ReservationHistory []ReviewReservation `json:"reservation_history"`
}
