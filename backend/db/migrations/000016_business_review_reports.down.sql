-- Refuse a lossy rollback if users have posted multiple business reviews.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM reviews WHERE business_id IS NOT NULL
        GROUP BY user_id, business_id HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Cannot roll back: multiple business reviews exist for a user';
    END IF;
END $$;
UPDATE businesses b SET
    rating = COALESCE((SELECT AVG(rating) FROM reviews WHERE business_id = b.id), 0),
    review_count = (SELECT COUNT(*) FROM reviews WHERE business_id = b.id);
CREATE UNIQUE INDEX uq_business_review_user ON reviews (user_id, business_id) WHERE business_id IS NOT NULL;
DROP INDEX IF EXISTS idx_complaints_review;
ALTER TABLE complaints DROP COLUMN review_rating, DROP COLUMN review_comment,
    DROP COLUMN review_author_name, DROP COLUMN review_author_id, DROP COLUMN review_id;
