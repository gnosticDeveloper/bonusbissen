-- Composable plans. A plan stores only what is its own: plan_features holds its feature rows, and
-- includes_plan_id points at the plan it builds on (e.g. an "integrations" plan includes the basic
-- one), so nothing is copied between plans. A plan's effective features are its own rows layered
-- over the chain it includes, the nearer plan winning. limit_value is optional, for features that
-- carry a number (a quota, a rate); null means the feature is simply on.
-- Rows are managed directly against the database for now, like the plans themselves (see 9__billing.sql).
ALTER TABLE billing_plans
    ADD COLUMN includes_plan_id UUID REFERENCES billing_plans(id),
    ADD CONSTRAINT billing_plans_not_self_including CHECK (includes_plan_id IS NULL OR includes_plan_id <> id);

CREATE TABLE IF NOT EXISTS plan_features (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id     UUID         NOT NULL REFERENCES billing_plans(id) ON DELETE CASCADE,
    feature_key VARCHAR(64)  NOT NULL,
    limit_value INT          CHECK (limit_value IS NULL OR limit_value >= 0),
    UNIQUE (plan_id, feature_key)
);
