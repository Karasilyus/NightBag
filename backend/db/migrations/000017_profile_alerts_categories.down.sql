DROP TRIGGER IF EXISTS trg_record_reservation_incident ON reservations;
DROP FUNCTION IF EXISTS record_reservation_incident();
DROP TABLE IF EXISTS reservation_admin_alerts;
DROP TABLE IF EXISTS reservation_incidents;
ALTER TABLE users DROP COLUMN IF EXISTS photo_url;

ALTER TABLE bag_listings ALTER COLUMN category TYPE TEXT USING category::text;
UPDATE bag_listings
SET category = CASE
    WHEN category IN ('pastane', 'tatli') THEN 'tatli'
    WHEN category IN ('kafe', 'cay_evi') THEN 'kafe'
    WHEN category = 'firin' THEN 'firin'
    ELSE 'yemek'
END;

ALTER TABLE businesses ALTER COLUMN category TYPE TEXT USING category::text;
UPDATE businesses
SET category = CASE
    WHEN category = 'tatli' THEN 'tatli'
    WHEN category = 'firin' THEN 'firin'
    WHEN category = 'kafe' THEN 'kafe'
    ELSE 'yemek'
END;

DROP TYPE bag_category;
CREATE TYPE bag_category AS ENUM ('firin', 'kafe', 'yemek', 'tatli');
ALTER TABLE bag_listings ALTER COLUMN category TYPE bag_category USING category::bag_category;
ALTER TABLE businesses ALTER COLUMN category TYPE bag_category USING category::bag_category;
