package studio.gnosticdeveloper.bonusbissen.service;

/** Feature keys a plan can grant. Nothing enforces them yet; plan gating builds on {@link PlanFeatureService}. */
public final class PlanFeatures {

    /** May create third-party (webhook) integrations. */
    public static final String INTEGRATIONS = "integrations";

    private PlanFeatures() {}
}
