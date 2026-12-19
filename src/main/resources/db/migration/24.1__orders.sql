-- Digital menu orders paid through the merchant's own Mercado Pago account.
--
-- mercado_pago_connections: the OAuth grant a merchant gives us so checkouts are created on, and
-- the money lands in, their account. One per organization. Both tokens are encrypted at rest
-- (MerchantSecretCipher). needs_reconnect is set when MP refuses the refresh token (the merchant
-- revoked access or it lapsed), which blocks new orders until they connect again.
CREATE TABLE IF NOT EXISTS mercado_pago_connections (
    organization_id   UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    mp_user_id        VARCHAR(40) NOT NULL,
    access_token      TEXT        NOT NULL,
    refresh_token     TEXT        NOT NULL,
    expires_at        TIMESTAMPTZ NOT NULL,
    needs_reconnect   BOOLEAN     NOT NULL DEFAULT FALSE,
    connected_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- orders: id is random (guests hold it as their only handle). total and lines are snapshots taken
-- from the menu at order time. user_id is set when a signed-in customer ordered. A retried request
-- with the same idempotency_key returns the existing row; the unique index ignores NULL keys.
-- mp_order_id is the Mercado Pago order (Orders API) behind the checkout; mp_payment_id is the id of
-- the Mercado Pago resource that confirmed the payment, kept unique so one payment pays one order.
CREATE TABLE IF NOT EXISTS orders (
    id               UUID PRIMARY KEY,
    storefront_id    UUID          NOT NULL REFERENCES storefronts(id),
    organization_id  UUID          NOT NULL REFERENCES organizations(id),
    user_id          UUID          REFERENCES users(id) ON DELETE SET NULL,
    status           VARCHAR(20)   NOT NULL,
    total            DECIMAL(12,2) NOT NULL CHECK (total > 0),
    currency         VARCHAR(3)    NOT NULL,
    idempotency_key  VARCHAR(80),
    mp_order_id      VARCHAR(80),
    checkout_url     TEXT,
    mp_payment_id    VARCHAR(40),
    created_at       TIMESTAMPTZ   NOT NULL,
    updated_at       TIMESTAMPTZ   NOT NULL,
    expires_at       TIMESTAMPTZ   NOT NULL,
    paid_at          TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_storefront_idempotency ON orders(storefront_id, idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_mp_payment_id ON orders(mp_payment_id);
CREATE INDEX IF NOT EXISTS idx_orders_organization_created ON orders(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_pending_expiry ON orders(expires_at) WHERE status = 'PENDING_PAYMENT';

-- Snapshots: item_id and option_id are kept for reference but are not foreign keys, since the menu
-- can be edited or deleted after the order exists.
CREATE TABLE IF NOT EXISTS order_lines (
    id         UUID PRIMARY KEY,
    order_id   UUID          NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    item_id    UUID          NOT NULL,
    name       VARCHAR(160)  NOT NULL,
    unit_price DECIMAL(12,2) NOT NULL,
    quantity   INT           NOT NULL CHECK (quantity > 0),
    note       VARCHAR(200),
    line_total DECIMAL(12,2) NOT NULL,
    position   INT           NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_lines_order_id ON order_lines(order_id);

CREATE TABLE IF NOT EXISTS order_line_options (
    id          UUID PRIMARY KEY,
    line_id     UUID          NOT NULL REFERENCES order_lines(id) ON DELETE CASCADE,
    option_id   UUID          NOT NULL,
    group_name  VARCHAR(120)  NOT NULL,
    name        VARCHAR(120)  NOT NULL,
    price_delta DECIMAL(12,2) NOT NULL,
    position    INT           NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_line_options_line_id ON order_line_options(line_id);
