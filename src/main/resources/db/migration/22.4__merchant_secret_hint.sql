-- The last 4 characters of an integration's secret, kept at creation so listings can show which
-- secret is which without ever decrypting one (the secret itself is only shown once, when created).
-- Null for integrations created before this column existed: their secrets can't be read back.
ALTER TABLE merchant_integrations ADD COLUMN secret_hint VARCHAR(8);
