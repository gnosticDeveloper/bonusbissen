package studio.gnosticdeveloper.bonusbissen.service;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.entity.BillingPlan;
import studio.gnosticdeveloper.bonusbissen.entity.Organization;
import studio.gnosticdeveloper.bonusbissen.entity.PlanFeature;
import studio.gnosticdeveloper.bonusbissen.repository.BillingPlanRepository;
import studio.gnosticdeveloper.bonusbissen.repository.OrganizationRepository;
import studio.gnosticdeveloper.bonusbissen.repository.PlanFeatureRepository;

/**
 * Resolves what an organization's plan grants. A plan stores only its own features and the plan it
 * includes, so the effective set is its own rows layered over the included chain, the nearer plan
 * winning. An organization with no plan has no features -- deciding what that means (today
 * orgs without a plan are unrestricted) is up to whoever gates on it.
 */
@Service
public class PlanFeatureService {

    /** A chain this long is a data mistake, not a plan structure; failing beats looping or silently truncating. */
    static final int MAX_CHAIN = 8;

    /** A feature that is on, with an optional number (quota, rate) attached. */
    public record Feature(Integer limit) {}

    private final OrganizationRepository organizationRepository;
    private final PlanFeatureRepository featureRepository;
    private final BillingPlanRepository planRepository;

    public PlanFeatureService(
        OrganizationRepository organizationRepository,
        PlanFeatureRepository featureRepository,
        BillingPlanRepository planRepository
    ) {
        this.organizationRepository = organizationRepository;
        this.planRepository = planRepository;
        this.featureRepository = featureRepository;
    }

    @Transactional(readOnly = true)
    public Map<String, Feature> effective(UUID organizationId) {
        Optional<BillingPlan> plan = organizationRepository.findById(organizationId).map(Organization::getBillingPlan);
        return plan.map(this::resolve).orElse(Map.of());
    }

    @Transactional(readOnly = true)
    public Map<String, Feature> effectiveForPlan(UUID planId) {
        return resolve(planRepository.findById(planId).orElseThrow());
    }

    /** Needs a plan attached to the current session: the chain is followed lazily. */
    private Map<String, Feature> resolve(BillingPlan plan) {
        Map<String, Feature> result = new HashMap<>();
        Set<UUID> seen = new HashSet<>();
        for (BillingPlan current = plan; current != null; current = current.getIncludesPlan()) {
            if (!seen.add(current.getId()) || seen.size() > MAX_CHAIN) {
                throw new IllegalStateException("Plan " + plan.getId() + " includes itself or a chain longer than " + MAX_CHAIN + " plans.");
            }
            for (PlanFeature feature : featureRepository.findAllByPlan_Id(current.getId())) {
                // Walking from the plan outwards, so the first row for a key is the nearest one.
                result.putIfAbsent(feature.getFeatureKey(), new Feature(feature.getLimitValue()));
            }
        }
        return result;
    }

    @Transactional(readOnly = true)
    public boolean has(UUID organizationId, String featureKey) {
        return effective(organizationId).containsKey(featureKey);
    }

    /** The feature's number, empty if the plan lacks the feature or it has no number. */
    @Transactional(readOnly = true)
    public OptionalInt limit(UUID organizationId, String featureKey) {
        Feature feature = effective(organizationId).get(featureKey);
        return feature == null || feature.limit() == null ? OptionalInt.empty() : OptionalInt.of(feature.limit());
    }
}
