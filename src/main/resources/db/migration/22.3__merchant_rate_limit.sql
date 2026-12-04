-- Per-integration rate limit, in orders per minute (a batch of N orders costs N). A column rather
-- than a constant so it can later be driven by the org's plan; every integration starts equal.
ALTER TABLE merchant_integrations
    ADD COLUMN rate_limit_per_minute INT NOT NULL DEFAULT 600 CHECK (rate_limit_per_minute > 0);
