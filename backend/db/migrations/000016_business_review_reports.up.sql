DROP INDEX IF EXISTS uq_business_review_user;

ALTER TABLE complaints
    ADD COLUMN review_id UUID REFERENCES reviews(id) ON DELETE SET NULL,
    ADD COLUMN review_author_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN review_author_name TEXT,
    ADD COLUMN review_comment TEXT,
    ADD COLUMN review_rating SMALLINT;

CREATE INDEX idx_complaints_review ON complaints(review_id) WHERE review_id IS NOT NULL;
