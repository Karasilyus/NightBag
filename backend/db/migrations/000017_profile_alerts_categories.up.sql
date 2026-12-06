ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'pastane';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'cay_evi';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'restoran';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'hizli_yemek';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'market';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'manav';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'sarkuteri';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'kasap';
ALTER TYPE bag_category ADD VALUE IF NOT EXISTS 'diger';

ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT;

CREATE TABLE reservation_incidents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reservation_id UUID NOT NULL UNIQUE REFERENCES reservations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    incident_type TEXT NOT NULL CHECK (incident_type IN ('missed_pickup', 'cancellation')),
    bag_count INTEGER NOT NULL CHECK (bag_count > 0),
    incident_date DATE NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_reservation_incidents_user_type_date
    ON reservation_incidents (user_id, incident_type, incident_date DESC);

CREATE TABLE reservation_admin_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    incident_type TEXT NOT NULL CHECK (incident_type IN ('missed_pickup', 'cancellation')),
    incident_date DATE,
    incident_count INTEGER NOT NULL CHECK (incident_count >= 3),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    acknowledged_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_missed_pickup_admin_alert
    ON reservation_admin_alerts (user_id, incident_type)
    WHERE incident_type = 'missed_pickup';
CREATE UNIQUE INDEX uq_daily_cancellation_admin_alert
    ON reservation_admin_alerts (user_id, incident_type, incident_date)
    WHERE incident_type = 'cancellation';

CREATE FUNCTION record_reservation_incident() RETURNS TRIGGER AS $$
DECLARE
    next_type TEXT;
    local_date DATE;
    incident_total INTEGER;
BEGIN
    IF OLD.status IS NOT DISTINCT FROM NEW.status THEN
        RETURN NEW;
    END IF;

    IF NEW.status = 'expired' THEN
        next_type := 'missed_pickup';
    ELSIF NEW.status = 'cancelled' THEN
        next_type := 'cancellation';
    ELSE
        RETURN NEW;
    END IF;

    PERFORM 1 FROM users WHERE id = NEW.user_id FOR UPDATE;
    local_date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
    INSERT INTO reservation_incidents (reservation_id, user_id, incident_type, bag_count, incident_date)
    VALUES (NEW.id, NEW.user_id, next_type, NEW.quantity, local_date)
    ON CONFLICT (reservation_id) DO NOTHING;

    IF next_type = 'missed_pickup' THEN
        SELECT COALESCE(SUM(bag_count), 0)::int INTO incident_total
        FROM reservation_incidents
        WHERE user_id = NEW.user_id AND incident_type = next_type;
    ELSE
        SELECT COALESCE(SUM(bag_count), 0)::int INTO incident_total
        FROM reservation_incidents
        WHERE user_id = NEW.user_id
          AND incident_type = next_type
          AND incident_date = local_date;
    END IF;

    IF incident_total >= 3 THEN
        INSERT INTO reservation_admin_alerts (user_id, incident_type, incident_date, incident_count)
        VALUES (
            NEW.user_id,
            next_type,
            CASE WHEN next_type = 'cancellation' THEN local_date ELSE NULL END,
            incident_total
        )
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_record_reservation_incident
AFTER UPDATE OF status ON reservations
FOR EACH ROW
EXECUTE FUNCTION record_reservation_incident();
