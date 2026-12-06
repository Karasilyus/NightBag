package repository

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"nightbag/internal/core/domain"
)

type BagRepository struct {
	pool *pgxpool.Pool
}

func NewBagRepository(pool *pgxpool.Pool) *BagRepository {
	return &BagRepository{pool: pool}
}

var _ domain.BagRepository = (*BagRepository)(nil)

func newPickupCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("NB-%06d", n.Int64()), nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

// ---------- Listings ----------

func listingSelect(distanceExpr string) string {
	return `SELECT l.id::text, b.id::text, b.name, l.title, l.category::text,
        COALESCE(l.description, ''), l.content_tags, l.allergen_note,
        l.original_value::float8, l.price::float8, l.quantity_total, l.quantity_remaining,
        to_char(l.pickup_date, 'YYYY-MM-DD'), to_char(l.pickup_start, 'HH24:MI'), to_char(l.pickup_end, 'HH24:MI'),
        COALESCE(l.photo_url, b.photo_url), l.status::text, ST_X(b.geom)::float8, ST_Y(b.geom)::float8, ` + distanceExpr + `,
        COALESCE((SELECT AVG(rv.rating)::float8 FROM reviews rv WHERE rv.business_id = b.id), 0),
        (SELECT COUNT(*)::int FROM reviews rv WHERE rv.business_id = b.id),
        COALESCE((SELECT AVG(rv.rating)::float8 FROM reviews rv WHERE rv.listing_id = l.id), 0)::float8,
        (SELECT COUNT(*)::int FROM reviews rv WHERE rv.listing_id = l.id)
    FROM bag_listings l JOIN businesses b ON b.id = l.business_id `
}

func scanListing(row rowScanner) (domain.Listing, error) {
	var l domain.Listing
	var category string
	err := row.Scan(
		&l.ID, &l.BusinessID, &l.BusinessName, &l.Title, &category,
		&l.Description, &l.ContentTags, &l.AllergenNote,
		&l.OriginalValue, &l.Price, &l.QuantityTotal, &l.QuantityRemaining,
		&l.PickupDate, &l.PickupStart, &l.PickupEnd,
		&l.PhotoURL, &l.Status, &l.Lon, &l.Lat, &l.DistanceM,
		&l.Rating, &l.ReviewCount,
		&l.ListingRating, &l.ListingReviewCount,
	)
	l.Category = domain.BagCategory(category)
	if l.ContentTags == nil {
		l.ContentTags = []string{}
	}
	return l, err
}

func (r *BagRepository) NearbyListings(ctx context.Context, f domain.NearbyFilter) ([]domain.Listing, error) {
	const point = `ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)::geography`
	const dist = `ST_Distance(b.geom::geography, ` + point + `)::float8`

	q := listingSelect(dist) + `
	WHERE b.is_active
	  AND ST_DWithin(b.geom::geography, ` + point + `, $3::float8)
	  AND l.status = 'published'
	  AND l.quantity_remaining > 0
	  AND (l.pickup_date + l.pickup_end) > (now() AT TIME ZONE 'Europe/Istanbul')
	  AND ($4::text = '' OR l.category::text = $4::text
	    OR ($4::text = 'tatli' AND l.category::text = 'pastane')
	    OR ($4::text = 'kafe' AND l.category::text = 'cay_evi')
	    OR ($4::text = 'yemek' AND l.category::text IN ('restoran','hizli_yemek','market','manav','sarkuteri','kasap','diger')))
	  AND ($5::text = '' OR b.name ILIKE '%' || $5::text || '%' OR l.title ILIKE '%' || $5::text || '%')
	ORDER BY CASE WHEN $7::text = 'rating' THEN
	  (SELECT AVG(rv.rating) FROM reviews rv WHERE rv.business_id=b.id) END DESC NULLS LAST,
	  ` + dist + `, l.pickup_end, l.id
	LIMIT $6::int`

	rows, err := r.pool.Query(ctx, q, f.Lon, f.Lat, f.RadiusM, string(f.Category), f.Query, f.Limit, f.Sort)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []domain.Listing{}
	for rows.Next() {
		l, err := scanListing(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func (r *BagRepository) GetListing(ctx context.Context, id string) (*domain.Listing, error) {
	q := listingSelect("NULL::float8") + ` WHERE l.id = $1 AND l.status <> 'draft' AND b.is_active`
	l, err := scanListing(r.pool.QueryRow(ctx, q, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &l, nil
}

func scanReview(row rowScanner) (domain.Review, error) {
	var review domain.Review
	err := row.Scan(
		&review.ID, &review.ReviewerName, &review.Rating, &review.Comment,
		&review.CreatedAt, &review.ReviewerPhotoURL,
	)
	return review, err
}

func (r *BagRepository) createReview(ctx context.Context, userID, targetID string, input domain.CreateReviewInput, target string) (*domain.Review, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var insertQuery string
	var targetExistsQuery string
	switch target {
	case "listing":
		insertQuery = `
			INSERT INTO reviews (user_id, listing_id, rating, comment)
			SELECT $1, l.id, $3, $4
			FROM bag_listings l
			WHERE l.id = $2
			  AND EXISTS (
			      SELECT 1 FROM reservations r
			      WHERE r.user_id = $1 AND r.listing_id = l.id AND r.status = 'picked_up'
			  )
			ON CONFLICT (user_id, listing_id) WHERE listing_id IS NOT NULL
			DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = now()
			RETURNING id::text, (SELECT full_name FROM users WHERE users.id = reviews.user_id), rating::int, comment, created_at,
			          (SELECT photo_url FROM users WHERE users.id = reviews.user_id)`
		targetExistsQuery = `SELECT EXISTS(SELECT 1 FROM bag_listings WHERE id = $1)`
	case "business":
		// Serialize changes to the cached aggregate for this business.
		var lockedID string
		err := tx.QueryRow(ctx, `SELECT id::text FROM businesses WHERE id = $1 AND is_active AND approval_status = 'approved' FOR UPDATE`, targetID).Scan(&lockedID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrNotFound
		}
		if err != nil {
			return nil, err
		}
		insertQuery = `
			INSERT INTO reviews (user_id, business_id, rating, comment)
			SELECT $1, b.id, $3, $4
			FROM businesses b
			WHERE b.id = $2
			  AND EXISTS (
			      SELECT 1 FROM reservations r
			      JOIN bag_listings l ON l.id = r.listing_id
			      WHERE r.user_id = $1 AND l.business_id = b.id AND r.status = 'picked_up'
			  )
			RETURNING id::text, (SELECT full_name FROM users WHERE users.id = reviews.user_id), rating::int, comment, created_at,
			          (SELECT photo_url FROM users WHERE users.id = reviews.user_id)`
		targetExistsQuery = `SELECT EXISTS(SELECT 1 FROM businesses WHERE id = $1)`
	default:
		return nil, domain.ErrInvalidInput
	}

	review, err := scanReview(tx.QueryRow(ctx, insertQuery, userID, targetID, input.Rating, input.Comment))
	if errors.Is(err, pgx.ErrNoRows) {
		var exists bool
		if err := tx.QueryRow(ctx, targetExistsQuery, targetID).Scan(&exists); err != nil {
			return nil, err
		}
		if !exists {
			return nil, domain.ErrNotFound
		}
		return nil, domain.ErrReviewNotEligible
	}
	if err != nil {
		return nil, err
	}

	if target == "business" {
		_, err = tx.Exec(ctx, `
			UPDATE businesses b
			SET rating = stats.rating, review_count = stats.review_count
			FROM (
				SELECT COALESCE(AVG(rating), 0)::numeric(3,2) AS rating, COUNT(*)::int AS review_count
				FROM reviews WHERE business_id = $1
			) stats
			WHERE b.id = $1`, targetID)
		if err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &review, nil
}

func (r *BagRepository) CreateListingReview(ctx context.Context, userID, listingID string, input domain.CreateReviewInput) (*domain.Review, error) {
	return r.createReview(ctx, userID, listingID, input, "listing")
}

func (r *BagRepository) CreateBusinessReview(ctx context.Context, userID, businessID string, input domain.CreateReviewInput) (*domain.Review, error) {
	return r.createReview(ctx, userID, businessID, input, "business")
}

func (r *BagRepository) listReviews(ctx context.Context, targetID, target string) (*domain.ReviewList, error) {
	var whereClause string
	var targetExistsQuery string
	switch target {
	case "listing":
		whereClause = "listing_id = $1"
		targetExistsQuery = `SELECT EXISTS(SELECT 1 FROM bag_listings WHERE id = $1)`
	case "business":
		whereClause = "business_id = $1"
		targetExistsQuery = `SELECT EXISTS(SELECT 1 FROM businesses WHERE id = $1)`
	default:
		return nil, domain.ErrInvalidInput
	}

	var result domain.ReviewList
	if err := r.pool.QueryRow(ctx, `
		SELECT COALESCE(AVG(rating), 0)::float8, COUNT(*)::int
		FROM reviews WHERE `+whereClause, targetID,
	).Scan(&result.Rating, &result.ReviewCount); err != nil {
		return nil, err
	}

	rows, err := r.pool.Query(ctx, `
		SELECT r.id::text, u.full_name, r.rating::int, r.comment, r.created_at, u.photo_url
		FROM reviews r
		JOIN users u ON u.id = r.user_id
		WHERE r.`+whereClause+`
		ORDER BY r.created_at DESC, r.id DESC`, targetID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result.Reviews = []domain.Review{}
	for rows.Next() {
		review, err := scanReview(rows)
		if err != nil {
			return nil, err
		}
		result.Reviews = append(result.Reviews, review)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(result.Reviews) == 0 && result.ReviewCount == 0 {
		var exists bool
		if err := r.pool.QueryRow(ctx, targetExistsQuery, targetID).Scan(&exists); err != nil {
			return nil, err
		}
		if !exists {
			return nil, domain.ErrNotFound
		}
	}
	return &result, nil
}

func (r *BagRepository) ListingReviews(ctx context.Context, listingID string) (*domain.ReviewList, error) {
	return r.listReviews(ctx, listingID, "listing")
}

func (r *BagRepository) BusinessReviews(ctx context.Context, businessID string) (*domain.ReviewList, error) {
	return r.listReviews(ctx, businessID, "business")
}

func (r *BagRepository) CreateListing(ctx context.Context, in domain.CreateListingInput) (*domain.Listing, error) {
	if in.ContentTags == nil {
		in.ContentTags = []string{}
	}

	var approvalStatus string
	err := r.pool.QueryRow(ctx, `
		SELECT approval_status
		FROM businesses
		WHERE id = $1::uuid AND owner_id = $2`,
		in.BusinessID, in.OwnerID,
	).Scan(&approvalStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrForbidden
	}
	if err != nil {
		return nil, err
	}
	switch approvalStatus {
	case "pending":
		return nil, domain.ErrBusinessPending
	case "rejected":
		return nil, domain.ErrBusinessRejected
	case "approved":
	default:
		return nil, domain.ErrForbidden
	}

	const q = `
	WITH created AS (
		INSERT INTO bag_listings (business_id, title, category, description, content_tags, allergen_note,
			original_value, price, quantity_total, quantity_remaining,
			pickup_date, pickup_start, pickup_end, photo_url, status, published_at)
		SELECT b.id, $3::text, $4::text::bag_category, NULLIF($5::text, ''), $6::text[], $7::text,
			$8::numeric, $9::numeric, $10::int, $10::int,
			$11::date, $12::time, $13::time, $14::text, 'published'::listing_status, now()
		FROM businesses b
		WHERE b.owner_id = $2 AND b.id = $1::uuid AND b.is_active
		RETURNING id, business_id
	), queued AS (
		INSERT INTO favorite_listing_notification_deliveries (listing_id, expo_push_token)
		SELECT created.id, dpt.expo_push_token
		FROM created
		JOIN favorite_businesses fb
		  ON fb.business_id = created.business_id AND fb.notifications_enabled
		JOIN users u ON u.id = fb.user_id AND u.notifications_enabled
		JOIN device_push_tokens dpt ON dpt.user_id = u.id
		ON CONFLICT (listing_id, expo_push_token) DO NOTHING
		RETURNING listing_id
	)
	SELECT created.id::text
	FROM created CROSS JOIN (SELECT count(*) FROM queued) AS queued_count`

	var id string
	err = r.pool.QueryRow(ctx, q,
		in.BusinessID, in.OwnerID, in.Title, string(in.Category), in.Description, in.ContentTags,
		in.AllergenNote, in.OriginalValue, in.Price, in.Quantity,
		in.PickupDate, in.PickupStart, in.PickupEnd, in.PhotoURL,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrForbidden
	}
	if err != nil {
		return nil, err
	}
	return r.GetListing(ctx, id)
}

// ---------- Reservations ----------

const reservationSelect = `SELECT r.id::text, r.listing_id::text, b.id::text, b.name, b.address, l.title,
		COALESCE(l.photo_url, b.photo_url),
		to_char(l.pickup_date, 'YYYY-MM-DD'), to_char(l.pickup_start, 'HH24:MI'), to_char(l.pickup_end, 'HH24:MI'),
		r.quantity, r.unit_price::float8, r.total_price::float8, r.pickup_code, r.status::text,
		CASE WHEN EXISTS (
			SELECT 1 FROM payment_orders po
			WHERE po.reservation_id = r.id AND po.status = 'paid'
		) THEN 'online' ELSE 'at_business' END,
		ST_X(b.geom)::float8, ST_Y(b.geom)::float8, r.created_at, r.picked_up_at
	FROM reservations r
	JOIN bag_listings l ON l.id = r.listing_id
	JOIN businesses  b ON b.id = l.business_id `

func scanReservation(row rowScanner) (domain.Reservation, error) {
	var x domain.Reservation
	err := row.Scan(
		&x.ID, &x.ListingID, &x.BusinessID, &x.BusinessName, &x.BusinessAddress, &x.Title, &x.PhotoURL,
		&x.PickupDate, &x.PickupStart, &x.PickupEnd,
		&x.Quantity, &x.UnitPrice, &x.TotalPrice, &x.PickupCode, &x.Status,
		&x.PaymentMethod,
		&x.Lon, &x.Lat, &x.CreatedAt, &x.PickedUpAt,
	)
	return x, err
}

func (r *BagRepository) getReservation(ctx context.Context, id string) (*domain.Reservation, error) {
	x, err := scanReservation(r.pool.QueryRow(ctx, reservationSelect+` WHERE r.id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrReservationNotFound
	}
	if err != nil {
		return nil, err
	}
	return &x, nil
}

func isForeignKeyViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

func (r *BagRepository) Reserve(ctx context.Context, userID, listingID string, input domain.ReservationInput) (*domain.Reservation, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var lockedUserID string
	if err := tx.QueryRow(ctx, `SELECT id::text FROM users WHERE id = $1 FOR UPDATE`, userID).Scan(&lockedUserID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrUserNotFound
		}
		return nil, err
	}

	var activeBags int
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(quantity), 0)::int
		FROM reservations
		WHERE user_id = $1 AND status = 'pending_pickup'`, userID,
	).Scan(&activeBags); err != nil {
		return nil, err
	}
	if activeBags+input.Quantity > domain.MaxActiveReservationBags {
		return nil, domain.ErrReservationLimit
	}

	var (
		price, original float64
		remaining       int
		status          string
		windowPassed    bool
		active          bool
		ownerID         string
	)
	err = tx.QueryRow(ctx, `
		SELECT l.price::float8, l.original_value::float8, l.quantity_remaining, l.status::text,
		       (l.pickup_date + l.pickup_end) <= (now() AT TIME ZONE 'Europe/Istanbul'),
		       b.is_active, b.owner_id::text
		FROM bag_listings l JOIN businesses b ON b.id = l.business_id
		WHERE l.id = $1 FOR UPDATE OF l`, listingID,
	).Scan(&price, &original, &remaining, &status, &windowPassed, &active, &ownerID)

	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	switch {
	case ownerID == userID:
		return nil, domain.ErrOwnListing
	case status != "published", !active:
		return nil, domain.ErrListingNotAvailable
	case windowPassed:
		return nil, domain.ErrPickupWindowPassed
	case remaining < input.Quantity:
		return nil, domain.ErrInsufficientStock
	}

	var resID string
	for attempt := 0; attempt < 20; attempt++ {
		code, cerr := newPickupCode()
		if cerr != nil {
			return nil, cerr
		}
		err = tx.QueryRow(ctx, `
			INSERT INTO reservations (user_id, listing_id, quantity, unit_price, unit_original_value, pickup_code, terms_accepted)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			ON CONFLICT (pickup_code) WHERE status = 'pending_pickup' DO NOTHING
			RETURNING id::text`,
			userID, listingID, input.Quantity, price, original, code, input.AcceptedTerms,
		).Scan(&resID)
		if err == nil {
			break
		}
		if errors.Is(err, pgx.ErrNoRows) { // kod çakıştı, yenisini dene
			continue
		}
		if isForeignKeyViolation(err) {
			return nil, domain.ErrUserNotFound
		}
		return nil, err
	}
	if resID == "" {
		return nil, errors.New("teslim alma kodu üretilemedi")
	}

	_, err = tx.Exec(ctx, `
		UPDATE bag_listings
		   SET quantity_remaining = quantity_remaining - $2::int,
		       status = CASE WHEN quantity_remaining - $2::int = 0
		                     THEN 'sold_out'::listing_status ELSE status END
		 WHERE id = $1`, listingID, input.Quantity)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.getReservation(ctx, resID)
}

func (r *BagRepository) ListReservations(ctx context.Context, userID string, scope domain.ReservationScope) ([]domain.Reservation, error) {
	q := reservationSelect + ` WHERE r.user_id = $1`
	switch scope {
	case domain.ScopeActive:
		q += ` AND r.status = 'pending_pickup'`
	case domain.ScopePast:
		q += ` AND r.status <> 'pending_pickup'`
	}
	q += ` ORDER BY r.created_at DESC`

	rows, err := r.pool.Query(ctx, q, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []domain.Reservation{}
	for rows.Next() {
		x, err := scanReservation(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

func (r *BagRepository) CancelReservation(ctx context.Context, userID, reservationID string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var (
		listingID, status string
		qty               int
		windowPassed      bool
	)
	err = tx.QueryRow(ctx, `
		SELECT r.listing_id::text, r.quantity, r.status::text,
		       (l.pickup_date + l.pickup_end) <= (now() AT TIME ZONE 'Europe/Istanbul')
		FROM reservations r JOIN bag_listings l ON l.id = r.listing_id
		WHERE r.id = $1 AND r.user_id = $2 FOR UPDATE OF r`,
		reservationID, userID,
	).Scan(&listingID, &qty, &status, &windowPassed)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrReservationNotFound
	}
	if err != nil {
		return err
	}
	if status != "pending_pickup" {
		return domain.ErrNotCancellable
	}
	if windowPassed {
		return domain.ErrPickupWindowPassed
	}

	if _, err = tx.Exec(ctx,
		`UPDATE reservations SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, reservationID); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `
		UPDATE bag_listings
		   SET quantity_remaining = quantity_remaining + $2::int,
		       status = CASE WHEN status = 'sold_out' THEN 'published'::listing_status ELSE status END
		 WHERE id = $1`, listingID, qty); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *BagRepository) CompletePickup(ctx context.Context, ownerID, code string) (*domain.Reservation, error) {
	var id string
	err := r.pool.QueryRow(ctx, `
		UPDATE reservations r
		   SET status = 'picked_up', picked_up_at = now()
		  FROM bag_listings l
		  JOIN businesses b ON b.id = l.business_id
		 WHERE r.listing_id = l.id
		   AND b.owner_id = $1
		   AND r.pickup_code = $2
		   AND r.status = 'pending_pickup'
		   AND NOT EXISTS (
		       SELECT 1 FROM payment_orders po
		       WHERE po.reservation_id = r.id
		         AND po.refund_status IN ('pending', 'unknown')
		   )
		RETURNING r.id::text`, ownerID, code,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrReservationNotFound
	}
	if err != nil {
		return nil, err
	}
	return r.getReservation(ctx, id)
}

func (r *BagRepository) BusinessOverview(ctx context.Context, ownerID string) (*domain.BusinessOverview, error) {
	var o domain.BusinessOverview
	var title, photoURL *string

	err := r.pool.QueryRow(ctx, `
        SELECT COALESCE(SUM(l.quantity_total), 0)::int,
               COALESCE(SUM(l.quantity_total - l.quantity_remaining), 0)::int,
               COALESCE(SUM(l.quantity_remaining), 0)::int,
               (ARRAY_AGG(l.title ORDER BY l.created_at DESC))[1],
               (ARRAY_AGG(COALESCE(l.photo_url, b.photo_url) ORDER BY l.created_at DESC))[1]
        FROM bag_listings l
        JOIN businesses b ON b.id = l.business_id
        WHERE b.owner_id = $1 AND l.status <> 'draft'
          AND l.pickup_date = (now() AT TIME ZONE 'Europe/Istanbul')::date`, ownerID,
	).Scan(&o.Published, &o.Reserved, &o.Remaining, &title, &photoURL)
	if err != nil {
		return nil, err
	}

	if o.Published > 0 && title != nil {
		o.TodaysBag = &domain.TodaysBag{Title: *title, ImageUrl: photoURL}
	}
	return &o, nil
}

func (r *BagRepository) BusinessListings(ctx context.Context, ownerID string) ([]domain.BusinessListing, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT l.id::text, l.title, l.category::text, COALESCE(l.description,''),
		       l.allergen_note, l.original_value::float8, l.price::float8,
		       l.quantity_total, l.quantity_remaining,
		       to_char(l.pickup_date,'YYYY-MM-DD'),
		       to_char(l.pickup_start,'HH24:MI'), to_char(l.pickup_end,'HH24:MI'),
		       l.photo_url, l.status::text,
		       activity.is_active,
		       to_char(COALESCE(l.published_at,l.created_at),'YYYY-MM-DD HH24:MI')
		FROM bag_listings l
		JOIN businesses b ON b.id=l.business_id
		CROSS JOIN LATERAL (
			SELECT l.status='published' AND l.quantity_remaining>0
			       AND (l.pickup_date+l.pickup_end)>(now() AT TIME ZONE 'Europe/Istanbul') AS is_active
		) activity
		WHERE b.owner_id=$1 AND l.status<>'draft'
		ORDER BY activity.is_active DESC,
		         CASE WHEN activity.is_active THEN l.pickup_date END ASC NULLS LAST,
		         CASE WHEN activity.is_active THEN l.pickup_start END ASC NULLS LAST,
		         COALESCE(l.published_at,l.created_at) DESC`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []domain.BusinessListing{}
	for rows.Next() {
		var item domain.BusinessListing
		var category string
		if err := rows.Scan(
			&item.ID, &item.Title, &category, &item.Description, &item.AllergenNote,
			&item.OriginalValue, &item.Price, &item.QuantityTotal, &item.QuantityRemaining,
			&item.PickupDate, &item.PickupStart, &item.PickupEnd, &item.PhotoURL,
			&item.Status, &item.IsActive, &item.PublishedAt,
		); err != nil {
			return nil, err
		}
		item.Category = domain.BagCategory(category)
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *BagRepository) BusinessReservations(ctx context.Context, ownerID string) ([]domain.Reservation, error) {
	q := reservationSelect + ` WHERE b.owner_id = $1 AND r.status = 'pending_pickup' ORDER BY r.created_at ASC`

	rows, err := r.pool.Query(ctx, q, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []domain.Reservation{}
	for rows.Next() {
		x, err := scanReservation(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

func (r *BagRepository) GetUserStats(ctx context.Context, userID string) (*domain.UserStats, error) {
	var stats domain.UserStats
	err := r.pool.QueryRow(ctx, `
        SELECT COALESCE(SUM(quantity), 0)::int,
               COALESCE(SUM((unit_original_value - unit_price) * quantity), 0)::float8
        FROM reservations
        WHERE user_id = $1 AND status = 'picked_up'
    `, userID).Scan(&stats.BagsSaved, &stats.MoneySaved)

	if err != nil {
		return nil, err
	}
	return &stats, nil
}

func (r *BagRepository) AddFavorite(ctx context.Context, userID, businessID string) error {
	_, err := r.pool.Exec(ctx, `
        INSERT INTO favorite_businesses (user_id, business_id) 
        VALUES ($1, $2) ON CONFLICT DO NOTHING`, userID, businessID)
	if isForeignKeyViolation(err) {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && strings.HasSuffix(pgErr.ConstraintName, "_business_id_fkey") {
			return domain.ErrBusinessNotFound
		}
		return domain.ErrUserNotFound
	}
	return err
}

func (r *BagRepository) RemoveFavorite(ctx context.Context, userID, businessID string) error {
	_, err := r.pool.Exec(ctx, `
        DELETE FROM favorite_businesses 
        WHERE user_id = $1 AND business_id = $2`, userID, businessID)
	return err
}
func (r *BagRepository) ListFavoriteListings(ctx context.Context, userID string) ([]domain.Listing, error) {
	// Favoriye alınan işletmelerin sadece 'published' olan (aktif) ilanlarını getirir
	q := listingSelect("NULL::float8") + `
        JOIN favorite_businesses fb ON fb.business_id = b.id
        WHERE fb.user_id = $1 AND l.status = 'published' AND l.quantity_remaining > 0
		 AND (l.pickup_date + l.pickup_end) > (now() AT TIME ZONE 'Europe/Istanbul')
        ORDER BY l.pickup_date ASC, l.pickup_end ASC`

	rows, err := r.pool.Query(ctx, q, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []domain.Listing{}
	for rows.Next() {
		l, err := scanListing(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func (r *BagRepository) ListFavoriteBusinesses(ctx context.Context, userID string) ([]domain.FavoriteBusiness, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT b.id::text, b.name, b.photo_url, fb.notifications_enabled
		FROM favorite_businesses fb
		JOIN businesses b ON b.id = fb.business_id AND b.is_active
		WHERE fb.user_id = $1
		ORDER BY fb.created_at DESC, b.name`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	businesses := []domain.FavoriteBusiness{}
	for rows.Next() {
		var business domain.FavoriteBusiness
		var photoURL *string
		if err := rows.Scan(
			&business.BusinessID,
			&business.BusinessName,
			&photoURL,
			&business.NotificationsEnabled,
		); err != nil {
			return nil, err
		}
		business.PhotoURL = photoURL
		businesses = append(businesses, business)
	}
	return businesses, rows.Err()
}

func (r *BagRepository) UpdateFavoriteBusinessNotifications(ctx context.Context, userID, businessID string, enabled bool) error {
	result, err := r.pool.Exec(ctx, `
		UPDATE favorite_businesses
		SET notifications_enabled = $3
		WHERE user_id = $1 AND business_id = $2`, userID, businessID, enabled)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *BagRepository) GetUserPreferences(ctx context.Context, userID string) (*domain.UserPreferences, error) {
	var preferences domain.UserPreferences
	var latitude, longitude *float64
	var label *string
	err := r.pool.QueryRow(ctx, `
		SELECT search_radius_m, notifications_enabled, favorite_categories,
		       CASE WHEN last_location IS NULL THEN NULL ELSE ST_Y(last_location)::float8 END,
		       CASE WHEN last_location IS NULL THEN NULL ELSE ST_X(last_location)::float8 END,
		       location_label
		FROM users WHERE id = $1`, userID,
	).Scan(&preferences.SearchRadiusM, &preferences.NotificationsEnabled, &preferences.FavoriteCategories, &latitude, &longitude, &label)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	if latitude != nil && longitude != nil {
		locationLabel := ""
		if label != nil {
			locationLabel = *label
		}
		preferences.Location = &domain.UserLocation{
			Latitude: *latitude, Longitude: *longitude, Label: locationLabel,
		}
	}
	if preferences.FavoriteCategories == nil {
		preferences.FavoriteCategories = []string{}
	}
	return &preferences, nil
}

func (r *BagRepository) UpdateUserPreferences(ctx context.Context, userID string, preferences domain.UserPreferences) (*domain.UserPreferences, error) {
	var latitude, longitude *float64
	var label *string
	if preferences.Location != nil {
		latitude = &preferences.Location.Latitude
		longitude = &preferences.Location.Longitude
		label = &preferences.Location.Label
	}
	_, err := r.pool.Exec(ctx, `
		UPDATE users
		SET search_radius_m = $2, notifications_enabled = $3, favorite_categories = $4,
		    last_location = CASE
		        WHEN $5::float8 IS NULL OR $6::float8 IS NULL THEN NULL
		        ELSE ST_SetSRID(ST_MakePoint($6::float8, $5::float8), 4326)
		    END,
		    location_label = $7
		WHERE id = $1`,
		userID, preferences.SearchRadiusM, preferences.NotificationsEnabled,
		preferences.FavoriteCategories, latitude, longitude, label)
	if err != nil {
		return nil, err
	}
	return r.GetUserPreferences(ctx, userID)
}

func (r *BagRepository) RegisterPushToken(ctx context.Context, userID, token, platform string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO device_push_tokens (expo_push_token, user_id, platform)
		VALUES ($1, $2, $3)
		ON CONFLICT (expo_push_token) DO UPDATE
		SET user_id = EXCLUDED.user_id,
		    platform = EXCLUDED.platform,
		    updated_at = now()`,
		token, userID, platform)
	return err
}

func (r *BagRepository) RemovePushToken(ctx context.Context, userID, token string) error {
	_, err := r.pool.Exec(ctx, `
		DELETE FROM device_push_tokens WHERE user_id = $1 AND expo_push_token = $2`,
		userID, token)
	return err
}
