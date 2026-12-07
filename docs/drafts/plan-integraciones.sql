-- DRAFT, not applied anywhere. A plan that builds on Básico and adds third-party integrations.
-- Features live in plan_features (migration 22.2); the plan only stores what it adds, everything
-- else comes from the plan in includes_plan_id. Nothing gates on it yet (PlanFeatureService is the
-- foundation; gating is a later step). Adjust the name and price before running, then assign it to
-- an org with: UPDATE organizations SET billing_plan_id = <id> WHERE id = <org id>;
BEGIN;

WITH basico AS (
    SELECT id FROM billing_plans WHERE name = 'Básico'
), nuevo AS (
    INSERT INTO billing_plans (name, price, currency, includes_plan_id)
    SELECT 'Integraciones', 35000.00, 'ARS', basico.id FROM basico
    RETURNING id
)
INSERT INTO plan_features (plan_id, feature_key, limit_value)
SELECT nuevo.id, 'integrations', NULL FROM nuevo;

-- Later, when rate limits come from the plan instead of merchant_integrations.rate_limit_per_minute:
-- INSERT INTO plan_features (plan_id, feature_key, limit_value)
-- SELECT id, 'integration_rate_limit_per_minute', 600 FROM billing_plans WHERE name = 'Integraciones';

COMMIT;
