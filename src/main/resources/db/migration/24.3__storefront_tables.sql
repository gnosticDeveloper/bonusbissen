-- Tables of a physical storefront. number is what the table QR carries (?table=N) and what an order
-- records, so it is unique per storefront. staff_note is for staff only (e.g. "next to the window").
-- Orders keep only the number as a label; they do not reference this table.
CREATE TABLE IF NOT EXISTS storefront_tables (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storefront_id UUID         NOT NULL REFERENCES storefronts(id) ON DELETE CASCADE,
    number        INT          NOT NULL CHECK (number BETWEEN 1 AND 999),
    name          VARCHAR(80)  NOT NULL,
    staff_note    VARCHAR(500),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_storefront_tables_number UNIQUE (storefront_id, number)
);
