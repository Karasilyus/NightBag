ALTER TABLE complaints
    ADD COLUMN IF NOT EXISTS listing_id UUID REFERENCES bag_listings(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_complaints_listing ON complaints(listing_id);
