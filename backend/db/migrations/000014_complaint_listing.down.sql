DROP INDEX IF EXISTS idx_complaints_listing;
ALTER TABLE complaints DROP COLUMN IF EXISTS listing_id;
