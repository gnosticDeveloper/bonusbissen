-- Orders placed from a table QR carry the table number. NULL for takeaway and online orders.
-- The number is a plain label: storefronts do not model tables yet.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS table_number INT CHECK (table_number BETWEEN 1 AND 999);
