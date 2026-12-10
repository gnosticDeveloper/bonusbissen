-- Storefront opening hours become structured, like Google Maps: one row per open interval, per
-- weekday (ISO: 1 = Monday .. 7 = Sunday). A day with no rows is closed; a day with several rows
-- is a split shift (e.g. 09:00-13:00 and 17:00-21:00). closes_at earlier than opens_at means the
-- interval runs past midnight into the next day (e.g. 20:00-02:00); equal times mean open 24 hours.
-- Overlaps are validated in the service (they can span days, which a CHECK cannot express).
-- The old free-text storefronts.hours column cannot be parsed reliably, so the existing values are
-- transcribed by hand below before the column is dropped.
CREATE TABLE IF NOT EXISTS storefront_hours (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storefront_id UUID     NOT NULL REFERENCES storefronts(id) ON DELETE CASCADE,
    day_of_week   INT      NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    opens_at      TIME     NOT NULL,
    closes_at     TIME     NOT NULL,
    UNIQUE (storefront_id, day_of_week, opens_at)
);
CREATE INDEX IF NOT EXISTS idx_storefront_hours_storefront_id ON storefront_hours(storefront_id);

-- National holidays and non-working days, synced from a public API (see HolidaySyncService).
-- Every type counts as closed by default for every storefront; a storefront changes a date through
-- storefront_hour_exceptions. One row per date: when the API lists two holidays on the same
-- date, the last one wins.
CREATE TABLE IF NOT EXISTS holidays (
    date      DATE PRIMARY KEY,
    name      VARCHAR(200) NOT NULL,
    type      VARCHAR(20)  NOT NULL CHECK (type IN ('FIXED', 'MOVABLE', 'BRIDGE')),
    synced_at TIMESTAMPTZ  NOT NULL
);

-- A storefront's own decision about one date. With closed = TRUE the day is closed (holiday or not).
-- With closed = FALSE and periods, those periods replace the weekly ones for that date. With closed =
-- FALSE and no periods, the storefront keeps its regular weekly hours (i.e. stays open on a holiday).
-- A date with no row follows the default: closed on a holiday, weekly hours otherwise.
CREATE TABLE IF NOT EXISTS storefront_hour_exceptions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storefront_id UUID    NOT NULL REFERENCES storefronts(id) ON DELETE CASCADE,
    date          DATE    NOT NULL,
    closed        BOOLEAN NOT NULL,
    UNIQUE (storefront_id, date)
);

CREATE TABLE IF NOT EXISTS storefront_hour_exception_periods (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exception_id UUID NOT NULL REFERENCES storefront_hour_exceptions(id) ON DELETE CASCADE,
    opens_at     TIME NOT NULL,
    closes_at    TIME NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_storefront_hour_exception_periods_exception_id ON storefront_hour_exception_periods(exception_id);

-- Backfill by hand from the old free text, which named no weekdays: every schedule below applies to
-- all seven days. Rows are matched by storefront id, so a storefront not present here is simply skipped.
INSERT INTO storefront_hours (storefront_id, day_of_week, opens_at, closes_at)
SELECT h.storefront_id, d.day_of_week, h.opens_at, h.closes_at
FROM (VALUES
    -- Sucursal Belgrano Geek Nation: "9:00 a 12:00 - 16:00 a 20:30"
    ('34565826-8758-4432-85cc-f5c5fa1ff1f0'::uuid, TIME '09:00', TIME '12:00'),
    ('34565826-8758-4432-85cc-f5c5fa1ff1f0'::uuid, TIME '16:00', TIME '20:30'),
    -- La Vieja Estación: "17:00 a 06:00" (runs past midnight)
    ('0778f6b1-5cb8-4fcb-beeb-377b73dcab6c'::uuid, TIME '17:00', TIME '06:00'),
    -- DonArii GamerStore: "9 a 13 y de 16 a 20.30"
    ('03e80724-9204-47b9-9335-633af6c1b06c'::uuid, TIME '09:00', TIME '13:00'),
    ('03e80724-9204-47b9-9335-633af6c1b06c'::uuid, TIME '16:00', TIME '20:30')
) AS h(storefront_id, opens_at, closes_at)
CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6), (7)) AS d(day_of_week)
WHERE EXISTS (SELECT 1 FROM storefronts s WHERE s.id = h.storefront_id);

ALTER TABLE storefronts DROP COLUMN IF EXISTS hours;
