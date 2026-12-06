package repository

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"nightbag/internal/core/domain"
)

const publicBusinessSelect = `SELECT b.id::text, b.name, b.category::text,
	COALESCE(b.description,''), b.address, COALESCE(b.district,''), b.city,
	ST_Y(b.geom)::float8, ST_X(b.geom)::float8,
	COALESCE((SELECT AVG(r.rating)::float8 FROM reviews r WHERE r.business_id=b.id),0),
	(SELECT COUNT(*)::int FROM reviews r WHERE r.business_id=b.id),
	COALESCE(b.phone,''), b.photo_url
	FROM businesses b WHERE b.is_active AND b.approval_status='approved' `

func scanPublicBusiness(row rowScanner) (domain.Business, error) {
	var b domain.Business
	err := row.Scan(&b.ID, &b.Name, &b.Category, &b.Description, &b.Address, &b.District,
		&b.City, &b.Lat, &b.Lon, &b.Rating, &b.ReviewCount, &b.Phone, &b.PhotoURL)
	return b, err
}

func (r *AdminRepository) PublicBusinesses(ctx context.Context) ([]domain.Business, error) {
	rows, err := r.pool.Query(ctx, publicBusinessSelect+`ORDER BY b.name, b.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []domain.Business{}
	for rows.Next() {
		b, err := scanPublicBusiness(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, b)
	}
	return items, rows.Err()
}

func (r *AdminRepository) PublicBusiness(ctx context.Context, id string) (*domain.Business, error) {
	b, err := scanPublicBusiness(r.pool.QueryRow(ctx, publicBusinessSelect+`AND b.id=$1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &b, nil
}

func (r *AdminRepository) BusinessReviews(
	ctx context.Context,
	page, pageSize int,
	search string,
) (domain.PaginatedResponse[domain.AdminBusinessReview], error) {
	var total int
	if err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM reviews rv
		JOIN businesses b ON b.id = rv.business_id
		JOIN users u ON u.id = rv.user_id
		WHERE rv.business_id IS NOT NULL
		  AND ($1 = '' OR b.name ILIKE '%' || $1 || '%'
		       OR u.full_name ILIKE '%' || $1 || '%'
		       OR u.email ILIKE '%' || $1 || '%'
		       OR rv.comment ILIKE '%' || $1 || '%')`,
		search,
	).Scan(&total); err != nil {
		return domain.PaginatedResponse[domain.AdminBusinessReview]{}, err
	}
	page, offset, metadata := paginate(page, pageSize, total)
	rows, err := r.pool.Query(ctx, `
		SELECT rv.id::text, rv.business_id::text, b.name, rv.user_id::text,
		       u.full_name, u.email, rv.rating::int, rv.comment,
		       to_char(rv.created_at, 'YYYY-MM-DD HH24:MI')
		FROM reviews rv
		JOIN businesses b ON b.id = rv.business_id
		JOIN users u ON u.id = rv.user_id
		WHERE rv.business_id IS NOT NULL
		  AND ($1 = '' OR b.name ILIKE '%' || $1 || '%'
		       OR u.full_name ILIKE '%' || $1 || '%'
		       OR u.email ILIKE '%' || $1 || '%'
		       OR rv.comment ILIKE '%' || $1 || '%')
		ORDER BY rv.created_at DESC, rv.id DESC
		LIMIT $2 OFFSET $3`, search, pageSize, offset)
	if err != nil {
		return domain.PaginatedResponse[domain.AdminBusinessReview]{}, err
	}
	defer rows.Close()
	items := []domain.AdminBusinessReview{}
	for rows.Next() {
		var item domain.AdminBusinessReview
		if err := rows.Scan(
			&item.ID, &item.BusinessID, &item.BusinessName, &item.ReviewerID,
			&item.ReviewerName, &item.ReviewerEmail, &item.Rating, &item.Comment, &item.CreatedAt,
		); err != nil {
			return domain.PaginatedResponse[domain.AdminBusinessReview]{}, err
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.PaginatedResponse[domain.AdminBusinessReview]{}, err
	}
	rows.Close()
	for i := range items {
		items[i].ReservationHistory, err = r.reviewReservationHistory(ctx, items[i].ReviewerID, items[i].BusinessID)
		if err != nil {
			return domain.PaginatedResponse[domain.AdminBusinessReview]{}, err
		}
	}
	return domain.PaginatedResponse[domain.AdminBusinessReview]{Items: items, Pagination: metadata}, nil
}

func (r *AdminRepository) ReportBusinessReview(ctx context.Context, reporterID, reviewID, message string) error {
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO complaints (reporter_id, subject, message, business_id, review_id,
			review_author_id, review_author_name, review_comment, review_rating)
		SELECT $1, 'İşletme yorumu bildirimi', $3, rv.business_id, rv.id,
			rv.user_id, u.full_name, rv.comment, rv.rating
		FROM reviews rv JOIN users u ON u.id=rv.user_id
		JOIN businesses b ON b.id=rv.business_id
		WHERE rv.id=$2 AND b.is_active AND b.approval_status='approved'`, reporterID, reviewID, message)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *AdminRepository) DeleteBusinessReview(ctx context.Context, reviewID string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var businessID string
	err = tx.QueryRow(ctx, `SELECT business_id::text FROM reviews WHERE id=$1 AND business_id IS NOT NULL`, reviewID).Scan(&businessID)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrNotFound
	}
	if err != nil {
		return err
	}
	var locked string
	if err = tx.QueryRow(ctx, `SELECT id::text FROM businesses WHERE id=$1 FOR UPDATE`, businessID).Scan(&locked); err != nil {
		return err
	}
	tag, err := tx.Exec(ctx, `DELETE FROM reviews WHERE id=$1 AND business_id=$2`, reviewID, businessID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	_, err = tx.Exec(ctx, `UPDATE businesses SET
		rating=COALESCE((SELECT AVG(rating) FROM reviews WHERE business_id=$1),0),
		review_count=(SELECT COUNT(*) FROM reviews WHERE business_id=$1) WHERE id=$1`, businessID)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}
