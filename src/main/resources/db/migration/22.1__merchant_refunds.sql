-- Refunds for online purchases (same POST /webhooks/{provider} door as the purchase itself).
-- A refund takes points back with a negative correction of the purchase's earn row, so the ledger
-- stays append-only; the purchase keeps running totals so partial refunds can't take back more
-- than was granted (cumulative, floor-rounded: the last refund always lands on the exact total).
ALTER TABLE online_purchases
    ADD COLUMN refunded_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
    ADD COLUMN refunded_points INT           NOT NULL DEFAULT 0 CHECK (refunded_points >= 0);

-- One row per refund notification applied. refund_id is the sender's optional id for the refund:
-- when present, UNIQUE (purchase_id, refund_id) makes a retried notification a no-op even for a
-- partial refund, where the amount alone can't tell a retry from a second refund. transaction_id
-- is null when the refund took no points back (the purchase earned none, or they already expired).
CREATE TABLE IF NOT EXISTS online_purchase_refunds (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id    UUID          NOT NULL REFERENCES online_purchases(id),
    refund_id      VARCHAR(128),
    amount         NUMERIC(14,2) NOT NULL,
    points         INT           NOT NULL,
    transaction_id UUID REFERENCES point_transactions(id),
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
    UNIQUE (purchase_id, refund_id)
);

-- A refund is a correction nobody on staff made: allow a negative, noted correction without an
-- employee. Everything else is exactly as migration 7 left it.
ALTER TABLE point_transactions DROP CONSTRAINT point_transactions_check;
ALTER TABLE point_transactions ADD CONSTRAINT point_transactions_check CHECK (
    (transaction_type = 'earn' AND points > 0 AND reward_id IS NULL AND state = 'delivered' AND corrected_transaction_id IS NULL)
    OR (transaction_type = 'redeem' AND points < 0 AND reward_id IS NOT NULL AND corrected_transaction_id IS NULL)
    OR (transaction_type = 'adjust' AND points <> 0 AND reward_id IS NULL AND state = 'delivered'
        AND (employee_id IS NOT NULL OR (corrected_transaction_id IS NOT NULL AND points < 0))
        AND refunded_transaction_id IS NULL
        AND (corrected_transaction_id IS NULL OR nullif(btrim(note), '') IS NOT NULL))
    OR (transaction_type = 'expire' AND points < 0 AND reward_id IS NULL AND state = 'delivered'
        AND employee_id IS NULL AND refunded_transaction_id IS NULL AND corrected_transaction_id IS NULL
        AND expired_transaction_id IS NOT NULL)
);
