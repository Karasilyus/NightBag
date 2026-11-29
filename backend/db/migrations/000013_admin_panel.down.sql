DROP TABLE IF EXISTS admin_notifications;
DROP TABLE IF EXISTS complaints;

ALTER TABLE businesses
    DROP COLUMN IF EXISTS reviewed_at,
    DROP COLUMN IF EXISTS rejection_reason,
    DROP COLUMN IF EXISTS approval_status;

ALTER TABLE users
    DROP COLUMN IF EXISTS password_change_required,
    DROP COLUMN IF EXISTS banned_at,
    DROP COLUMN IF EXISTS is_banned;
