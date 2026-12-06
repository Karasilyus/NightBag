package repository

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"nightbag/internal/core/domain"
)

type AdminRepository struct {
	pool *pgxpool.Pool
}

func NewAdminRepository(pool *pgxpool.Pool) *AdminRepository {
	return &AdminRepository{pool: pool}
}

func paginate(page, pageSize, total int) (int, int, domain.PageMetadata) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 20
	}
	totalPages := (total + pageSize - 1) / pageSize
	if totalPages > 0 && page > totalPages {
		page = totalPages
	}
	if totalPages == 0 {
		page = 1
	}
	return page, (page - 1) * pageSize, domain.PageMetadata{
		Page:       page,
		PageSize:   pageSize,
		Total:      total,
		TotalPages: totalPages,
	}
}

func (r *AdminRepository) Dashboard(ctx context.Context) (*domain.AdminDashboard, error) {
	var d domain.AdminDashboard
	err := r.pool.QueryRow(ctx, `
		SELECT
			(SELECT COUNT(*)::int FROM users),
			(SELECT COUNT(*)::int FROM businesses),
			(SELECT COUNT(*)::int FROM businesses WHERE approval_status = 'pending'),
			(SELECT COUNT(*)::int FROM complaints WHERE status IN ('open','in_review')),
			(SELECT COUNT(*)::int FROM reservations
			 WHERE status = 'picked_up'
			   AND picked_up_at >= date_trunc('month', now())),
			COALESCE((SELECT SUM(total_price)::float8 FROM reservations
			 WHERE status = 'picked_up'
			   AND picked_up_at >= date_trunc('month', now())), 0)
	`).Scan(&d.UsersTotal, &d.BusinessesTotal, &d.PendingBusinesses, &d.OpenComplaints, &d.BagsSoldMonth, &d.RevenueMonth)
	return &d, err
}

func (r *AdminRepository) Businesses(
	ctx context.Context,
	page, pageSize int,
	search, createdFrom, createdTo, sortOrder string,
) (domain.PaginatedResponse[domain.AdminBusiness], error) {
	var total int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM businesses b
		JOIN users u ON u.id = b.owner_id
		WHERE ($1 = '' OR b.name ILIKE '%' || $1 || '%'
		       OR u.full_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
		  AND (NULLIF($2, '') IS NULL OR b.created_at >= NULLIF($2, '')::date)
		  AND (NULLIF($3, '') IS NULL OR b.created_at < NULLIF($3, '')::date + interval '1 day')`,
		search, createdFrom, createdTo,
	).Scan(&total)
	if err != nil {
		return domain.PaginatedResponse[domain.AdminBusiness]{}, err
	}
	page, offset, metadata := paginate(page, pageSize, total)
	order := "DESC"
	if sortOrder == "asc" {
		order = "ASC"
	}

	rows, err := r.pool.Query(ctx, `
		SELECT b.id::text, b.name, b.category::text, COALESCE(b.description,''), b.address,
		       COALESCE(b.district,''), b.city, COALESCE(b.phone,''),
		       ST_Y(b.geom)::float8, ST_X(b.geom)::float8,
		       u.full_name, u.email, b.approval_status,
		       COALESCE(b.rejection_reason,''), b.is_active,
		       COUNT(r.id) FILTER (WHERE r.status = 'picked_up')::int,
		       COALESCE(SUM(r.total_price) FILTER (WHERE r.status = 'picked_up'), 0)::float8,
		       COUNT(DISTINCT r.user_id) FILTER (WHERE r.status = 'picked_up')::int,
		       COALESCE(AVG(r.unit_price) FILTER (WHERE r.status = 'picked_up'), 0)::float8,
		       b.created_at
		FROM businesses b
		JOIN users u ON u.id = b.owner_id
		LEFT JOIN bag_listings l ON l.business_id = b.id
		LEFT JOIN reservations r ON r.listing_id = l.id
		WHERE ($1 = '' OR b.name ILIKE '%' || $1 || '%'
		       OR u.full_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
		  AND (NULLIF($2, '') IS NULL OR b.created_at >= NULLIF($2, '')::date)
		  AND (NULLIF($3, '') IS NULL OR b.created_at < NULLIF($3, '')::date + interval '1 day')
		GROUP BY b.id, b.name, b.category, b.description, b.address, b.district, b.city, b.phone,
		         u.full_name, u.email, b.approval_status, b.rejection_reason, b.is_active, b.created_at
		ORDER BY b.created_at `+order+`, b.id `+order+`
		LIMIT $4 OFFSET $5`, search, createdFrom, createdTo, pageSize, offset)
	if err != nil {
		return domain.PaginatedResponse[domain.AdminBusiness]{}, err
	}
	defer rows.Close()
	items := []domain.AdminBusiness{}
	for rows.Next() {
		var b domain.AdminBusiness
		if err := rows.Scan(&b.ID, &b.Name, &b.Category, &b.Description, &b.Address, &b.District, &b.City,
			&b.Phone, &b.Lat, &b.Lon, &b.OwnerName, &b.OwnerEmail, &b.ApprovalStatus,
			&b.RejectionReason, &b.IsActive, &b.BagsSold, &b.Revenue, &b.Customers, &b.AveragePrice,
			&b.CreatedAt); err != nil {
			return domain.PaginatedResponse[domain.AdminBusiness]{}, err
		}
		items = append(items, b)
	}
	if err := rows.Err(); err != nil {
		return domain.PaginatedResponse[domain.AdminBusiness]{}, err
	}
	return domain.PaginatedResponse[domain.AdminBusiness]{Items: items, Pagination: metadata}, nil
}

func (r *AdminRepository) BusinessStats(ctx context.Context, businessID string) (*domain.AdminBusinessStats, error) {
	stats := &domain.AdminBusinessStats{BagTypes: []domain.AdminBagTypeStat{}, Monthly: []domain.AdminMonthStat{}}
	rows, err := r.pool.Query(ctx, `
		SELECT l.category::text,
		       COALESCE(SUM(r.quantity), 0)::int,
		       COALESCE(SUM(r.total_price), 0)::float8
		FROM bag_listings l
		JOIN reservations r ON r.listing_id = l.id AND r.status = 'picked_up'
		WHERE l.business_id = $1
		GROUP BY l.category
		ORDER BY 3 DESC`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var s domain.AdminBagTypeStat
		if err := rows.Scan(&s.Category, &s.BagsSold, &s.Revenue); err != nil {
			return nil, err
		}
		stats.BagTypes = append(stats.BagTypes, s)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows.Close()

	monthRows, err := r.pool.Query(ctx, `
		SELECT to_char(m.month, 'YYYY-MM'),
		       COALESCE(SUM(r.quantity), 0)::int,
		       COALESCE(SUM(r.total_price), 0)::float8
		FROM generate_series(date_trunc('month', now()) - interval '5 months',
		                     date_trunc('month', now()), interval '1 month') AS m(month)
		LEFT JOIN (
			SELECT r.quantity, r.total_price, r.picked_up_at
			FROM reservations r
			JOIN bag_listings l ON l.id = r.listing_id
			WHERE l.business_id = $1 AND r.status = 'picked_up'
		) r ON date_trunc('month', r.picked_up_at) = m.month
		GROUP BY m.month
		ORDER BY m.month`, businessID)
	if err != nil {
		return nil, err
	}
	defer monthRows.Close()
	for monthRows.Next() {
		var s domain.AdminMonthStat
		if err := monthRows.Scan(&s.Month, &s.BagsSold, &s.Revenue); err != nil {
			return nil, err
		}
		stats.Monthly = append(stats.Monthly, s)
	}
	return stats, monthRows.Err()
}

func (r *AdminRepository) SetBusinessApproval(ctx context.Context, businessID, status, reason string) error {
	if status != "pending" && status != "approved" && status != "rejected" {
		return domain.ErrInvalidInput
	}
	tag, err := r.pool.Exec(ctx, `
		UPDATE businesses
		SET approval_status = $2, rejection_reason = NULLIF($3,''),
		    reviewed_at = now(), is_active = ($2 = 'approved')
		WHERE id = $1`,
		businessID, status, reason)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrBusinessNotFound
	}
	return nil
}

func (r *AdminRepository) UpdateBusiness(ctx context.Context, businessID string, b domain.Business) (*domain.Business, error) {
	tag, err := r.pool.Exec(ctx, `
		UPDATE businesses
		SET name=$2, category=$3::text::bag_category, description=NULLIF($4,''),
		    address=$5, district=NULLIF($6,''), geom=ST_SetSRID(ST_MakePoint($7::float8,$8::float8),4326),
		    phone=NULLIF($9,'')
		WHERE id=$1`,
		businessID, b.Name, b.Category, b.Description, b.Address, b.District, b.Lon, b.Lat, b.Phone)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, domain.ErrBusinessNotFound
	}
	var out domain.Business
	err = r.pool.QueryRow(ctx, `
		SELECT id::text,name,category::text,COALESCE(description,''),address,
		       COALESCE(district,''),city,ST_X(geom)::float8,ST_Y(geom)::float8,
		       rating::float8,review_count::int,COALESCE(phone,''),photo_url
		FROM businesses WHERE id=$1`, businessID,
	).Scan(&out.ID, &out.Name, &out.Category, &out.Description, &out.Address, &out.District,
		&out.City, &out.Lon, &out.Lat, &out.Rating, &out.ReviewCount, &out.Phone, &out.PhotoURL)
	return &out, err
}

func (r *AdminRepository) Users(
	ctx context.Context,
	page, pageSize int,
	search, createdFrom, createdTo, sortOrder string,
) (domain.PaginatedResponse[domain.AdminUser], error) {
	var total int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM users
		WHERE ($1 = '' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
		  AND (NULLIF($2, '') IS NULL OR created_at >= NULLIF($2, '')::date)
		  AND (NULLIF($3, '') IS NULL OR created_at < NULLIF($3, '')::date + interval '1 day')`,
		search, createdFrom, createdTo,
	).Scan(&total)
	if err != nil {
		return domain.PaginatedResponse[domain.AdminUser]{}, err
	}
	page, offset, metadata := paginate(page, pageSize, total)
	order := "DESC"
	if sortOrder == "asc" {
		order = "ASC"
	}

	rows, err := r.pool.Query(ctx, `
		SELECT id::text,full_name,email,role::text,COALESCE(phone,''),
		       is_banned,password_change_required,created_at
		FROM users
		WHERE ($1 = '' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
		  AND (NULLIF($2, '') IS NULL OR created_at >= NULLIF($2, '')::date)
		  AND (NULLIF($3, '') IS NULL OR created_at < NULLIF($3, '')::date + interval '1 day')
		ORDER BY created_at `+order+`, id `+order+`
		LIMIT $4 OFFSET $5`, search, createdFrom, createdTo, pageSize, offset)
	if err != nil {
		return domain.PaginatedResponse[domain.AdminUser]{}, err
	}
	defer rows.Close()
	items := []domain.AdminUser{}
	for rows.Next() {
		var u domain.AdminUser
		if err := rows.Scan(&u.ID, &u.FullName, &u.Email, &u.Role, &u.Phone,
			&u.IsBanned, &u.PasswordChangeRequired, &u.CreatedAt); err != nil {
			return domain.PaginatedResponse[domain.AdminUser]{}, err
		}
		items = append(items, u)
	}
	if err := rows.Err(); err != nil {
		return domain.PaginatedResponse[domain.AdminUser]{}, err
	}
	return domain.PaginatedResponse[domain.AdminUser]{Items: items, Pagination: metadata}, nil
}

func (r *AdminRepository) SetUserBan(ctx context.Context, userID string, banned bool) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE users SET is_banned=$2,banned_at=CASE WHEN $2 THEN now() ELSE NULL END,
		       token_version=token_version+1 WHERE id=$1`, userID, banned)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

func (r *AdminRepository) RequirePasswordChange(ctx context.Context, userID, title, message string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `
		UPDATE users SET password_change_required=TRUE,token_version=token_version+1 WHERE id=$1`, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO admin_notifications(user_id,title,message,type)
		VALUES($1,$2,$3,'password_change')`, userID, title, message)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *AdminRepository) RequirePasswordChangeMany(ctx context.Context, userIDs []string, title, message string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `
		UPDATE users
		SET password_change_required=TRUE, token_version=token_version+1
		WHERE id::text = ANY($1::text[]) AND role <> 'admin'`, userIDs)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != int64(len(userIDs)) {
		return domain.ErrInvalidInput
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO admin_notifications(user_id,title,message,type)
		SELECT id,$2,$3,'password_change'
		FROM users
		WHERE id::text = ANY($1::text[]) AND role <> 'admin'`, userIDs, title, message)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *AdminRepository) CreateComplaint(ctx context.Context, reporterID, subject, message, businessID, listingID string) (*domain.Complaint, error) {
	if listingID != "" {
		var owner string
		err := r.pool.QueryRow(ctx, `
			SELECT l.business_id::text
			FROM bag_listings l
			WHERE l.id=$1
			  AND EXISTS (
				SELECT 1 FROM reservations r
				WHERE r.listing_id=l.id AND r.user_id=$2 AND r.status='picked_up'
			  )`, listingID, reporterID).Scan(&owner)
		if err == pgx.ErrNoRows {
			return nil, domain.ErrComplaintPickupRequired
		}
		if err != nil {
			return nil, err
		}
		if businessID != "" && businessID != owner {
			return nil, domain.ErrInvalidInput
		}
		businessID = owner
	} else if businessID != "" {
		return nil, domain.ErrInvalidInput
	}
	var c domain.Complaint
	err := r.pool.QueryRow(ctx, `
		INSERT INTO complaints(reporter_id,subject,message,business_id,listing_id)
		VALUES($1,NULLIF($2,''),NULLIF($3,''),NULLIF($4,'')::uuid,NULLIF($5,'')::uuid)
		RETURNING id::text,reporter_id::text,subject,message,COALESCE(business_id::text,''),
		         COALESCE(listing_id::text,''),status,
		         COALESCE(admin_note,''),to_char(created_at,'YYYY-MM-DD HH24:MI')`,
		reporterID, subject, message, businessID, listingID,
	).Scan(&c.ID, &c.ReporterID, &c.Subject, &c.Message, &c.BusinessID, &c.ListingID, &c.Status, &c.AdminNote, &c.CreatedAt)
	return &c, err
}

func (r *AdminRepository) Complaints(
	ctx context.Context,
	page, pageSize int,
	search, status string,
) (domain.PaginatedResponse[domain.Complaint], error) {
	var total int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM complaints c JOIN users u ON u.id=c.reporter_id
		LEFT JOIN businesses b ON b.id=c.business_id
		LEFT JOIN bag_listings l ON l.id=c.listing_id
		WHERE ($1 = '' OR c.status = $1)
		  AND ($2 = '' OR c.subject ILIKE '%' || $2 || '%'
		       OR c.message ILIKE '%' || $2 || '%'
		       OR u.full_name ILIKE '%' || $2 || '%'
		       OR COALESCE(b.name, '') ILIKE '%' || $2 || '%'
		       OR COALESCE(l.title, '') ILIKE '%' || $2 || '%')`,
		status, search,
	).Scan(&total)
	if err != nil {
		return domain.PaginatedResponse[domain.Complaint]{}, err
	}
	page, offset, metadata := paginate(page, pageSize, total)

	rows, err := r.pool.Query(ctx, `
		SELECT c.id::text,c.reporter_id::text,u.full_name,c.subject,c.message,
		       COALESCE(c.business_id::text,''),COALESCE(b.name,''),
		       COALESCE(c.listing_id::text,''),COALESCE(l.title,''),c.status,
		       COALESCE(c.admin_note,''),to_char(c.created_at,'YYYY-MM-DD HH24:MI'),
		       COALESCE(c.review_id::text,''), COALESCE(c.review_author_id::text,''),
		       COALESCE(c.review_author_name,''), COALESCE(reviewer.email,''), COALESCE(c.review_comment,''), COALESCE(c.review_rating,0)::int
		FROM complaints c JOIN users u ON u.id=c.reporter_id
		LEFT JOIN businesses b ON b.id=c.business_id
		LEFT JOIN bag_listings l ON l.id=c.listing_id
		LEFT JOIN users reviewer ON reviewer.id=c.review_author_id
		WHERE ($1 = '' OR c.status = $1)
		  AND ($2 = '' OR c.subject ILIKE '%' || $2 || '%'
		       OR c.message ILIKE '%' || $2 || '%'
		       OR u.full_name ILIKE '%' || $2 || '%'
		       OR COALESCE(b.name, '') ILIKE '%' || $2 || '%'
		       OR COALESCE(l.title, '') ILIKE '%' || $2 || '%')
		ORDER BY c.created_at DESC, c.id DESC
		LIMIT $3 OFFSET $4`, status, search, pageSize, offset)
	if err != nil {
		return domain.PaginatedResponse[domain.Complaint]{}, err
	}
	defer rows.Close()
	items := []domain.Complaint{}
	for rows.Next() {
		var c domain.Complaint
		if err := rows.Scan(&c.ID, &c.ReporterID, &c.ReporterName, &c.Subject, &c.Message,
			&c.BusinessID, &c.BusinessName, &c.ListingID, &c.ListingTitle, &c.Status, &c.AdminNote, &c.CreatedAt,
			&c.ReviewID, &c.ReviewAuthorID, &c.ReviewAuthorName, &c.ReviewAuthorEmail, &c.ReviewComment, &c.ReviewRating); err != nil {
			return domain.PaginatedResponse[domain.Complaint]{}, err
		}
		items = append(items, c)
	}
	if err := rows.Err(); err != nil {
		return domain.PaginatedResponse[domain.Complaint]{}, err
	}
	rows.Close()
	for i := range items {
		if items[i].ReviewAuthorID == "" {
			continue
		}
		items[i].ReviewHistory, err = r.reviewReservationHistory(ctx, items[i].ReviewAuthorID, items[i].BusinessID)
		if err != nil {
			return domain.PaginatedResponse[domain.Complaint]{}, err
		}
	}
	return domain.PaginatedResponse[domain.Complaint]{Items: items, Pagination: metadata}, nil
}

func (r *AdminRepository) UserComplaints(
	ctx context.Context,
	userID string,
	page, pageSize int,
) (domain.PaginatedResponse[domain.UserComplaint], error) {
	var total int
	if err := r.pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM complaints WHERE reporter_id=$1`, userID,
	).Scan(&total); err != nil {
		return domain.PaginatedResponse[domain.UserComplaint]{}, err
	}
	page, offset, metadata := paginate(page, pageSize, total)
	rows, err := r.pool.Query(ctx, `
		SELECT c.id::text,COALESCE(c.subject,''),COALESCE(c.message,''),
		       COALESCE(b.name,''),COALESCE(l.title,''),c.status,COALESCE(c.admin_note,''),
		       to_char(c.created_at,'DD.MM.YYYY HH24:MI')
		FROM complaints c
		LEFT JOIN businesses b ON b.id=c.business_id
		LEFT JOIN bag_listings l ON l.id=c.listing_id
		WHERE c.reporter_id=$1
		ORDER BY c.created_at DESC, c.id DESC
		LIMIT $2 OFFSET $3`, userID, pageSize, offset)
	if err != nil {
		return domain.PaginatedResponse[domain.UserComplaint]{}, err
	}
	defer rows.Close()

	items := []domain.UserComplaint{}
	for rows.Next() {
		var complaint domain.UserComplaint
		if err := rows.Scan(
			&complaint.ID, &complaint.Subject, &complaint.Message, &complaint.BusinessName,
			&complaint.ListingTitle, &complaint.Status, &complaint.AdminNote, &complaint.CreatedAt,
		); err != nil {
			return domain.PaginatedResponse[domain.UserComplaint]{}, err
		}
		items = append(items, complaint)
	}
	if err := rows.Err(); err != nil {
		return domain.PaginatedResponse[domain.UserComplaint]{}, err
	}
	return domain.PaginatedResponse[domain.UserComplaint]{Items: items, Pagination: metadata}, nil
}

func (r *AdminRepository) reviewReservationHistory(ctx context.Context, userID, businessID string) ([]domain.ReviewReservation, error) {
	rows, err := r.pool.Query(ctx, `SELECT b.name, l.title, r.status::text,
		to_char(r.created_at,'YYYY-MM-DD HH24:MI')
		FROM reservations r JOIN bag_listings l ON l.id=r.listing_id
		JOIN businesses b ON b.id=l.business_id
		WHERE r.user_id=$1 AND l.business_id=$2
		  AND r.status IN ('pending_pickup','picked_up','cancelled','expired')
		ORDER BY r.created_at DESC`, userID, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	history := []domain.ReviewReservation{}
	for rows.Next() {
		var entry domain.ReviewReservation
		if err := rows.Scan(&entry.BusinessName, &entry.ListingTitle, &entry.Status, &entry.CreatedAt); err != nil {
			return nil, err
		}
		history = append(history, entry)
	}
	return history, rows.Err()
}

func (r *AdminRepository) UpdateComplaint(ctx context.Context, complaintID, status, note string) error {
	if status != "open" && status != "in_review" && status != "resolved" && status != "rejected" {
		return domain.ErrInvalidInput
	}
	tag, err := r.pool.Exec(ctx, `
		UPDATE complaints SET status=$2,admin_note=NULLIF($3,''),
		       resolved_at=CASE WHEN $2 IN ('resolved','rejected') THEN now() ELSE NULL END
		WHERE id=$1`, complaintID, status, note)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *AdminRepository) Notifications(ctx context.Context, userID string) ([]map[string]any, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text,title,message,type,is_read,to_char(created_at,'YYYY-MM-DD HH24:MI')
		FROM admin_notifications WHERE user_id=$1 ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []map[string]any{}
	for rows.Next() {
		var id, title, message, typ, created string
		var read bool
		if err := rows.Scan(&id, &title, &message, &typ, &read, &created); err != nil {
			return nil, err
		}
		items = append(items, map[string]any{"id": id, "title": title, "message": message, "type": typ, "is_read": read, "created_at": created})
	}
	_, _ = r.pool.Exec(ctx, `UPDATE admin_notifications SET is_read=TRUE WHERE user_id=$1`, userID)
	return items, rows.Err()
}
