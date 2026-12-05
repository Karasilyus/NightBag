CREATE TABLE reviews (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    business_id UUID REFERENCES businesses(id) ON DELETE CASCADE,
    listing_id UUID REFERENCES bag_listings(id) ON DELETE CASCADE,
    rating     SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment    TEXT NOT NULL CHECK (char_length(comment) BETWEEN 1 AND 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_review_target CHECK (
        (business_id IS NOT NULL AND listing_id IS NULL)
        OR (business_id IS NULL AND listing_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_business_review_user
    ON reviews (user_id, business_id) WHERE business_id IS NOT NULL;
CREATE UNIQUE INDEX uq_listing_review_user
    ON reviews (user_id, listing_id) WHERE listing_id IS NOT NULL;
CREATE INDEX idx_business_reviews_recent
    ON reviews (business_id, created_at DESC) WHERE business_id IS NOT NULL;
CREATE INDEX idx_listing_reviews_recent
    ON reviews (listing_id, created_at DESC) WHERE listing_id IS NOT NULL;
