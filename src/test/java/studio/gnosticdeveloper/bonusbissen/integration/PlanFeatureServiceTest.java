package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import studio.gnosticdeveloper.bonusbissen.entity.BillingPlan;
import studio.gnosticdeveloper.bonusbissen.entity.Organization;
import studio.gnosticdeveloper.bonusbissen.entity.PlanFeature;
import studio.gnosticdeveloper.bonusbissen.repository.BillingPlanRepository;
import studio.gnosticdeveloper.bonusbissen.repository.PlanFeatureRepository;
import studio.gnosticdeveloper.bonusbissen.service.PlanFeatureService;

class PlanFeatureServiceTest extends AbstractIntegrationTest {

    @Autowired
    private BillingPlanRepository planRepository;

    @Autowired
    private PlanFeatureRepository featureRepository;

    @Autowired
    private PlanFeatureService service;

    @Autowired
    private JdbcTemplate jdbc;

    private BillingPlan plan(String name, BillingPlan includes) {
        BillingPlan plan = new BillingPlan();
        plan.setName(name + " " + UUID.randomUUID());
        plan.setPrice(new BigDecimal("1000"));
        plan.setCurrency("ARS");
        plan.setIncludesPlan(includes);
        return planRepository.save(plan);
    }

    private void feature(BillingPlan plan, String key, Integer limit) {
        PlanFeature feature = new PlanFeature();
        feature.setPlan(plan);
        feature.setFeatureKey(key);
        feature.setLimitValue(limit);
        featureRepository.save(feature);
    }

    @Test
    void aPlanInheritsFromTheOneItIncludesAndOverridesByKey() {
        BillingPlan basic = plan("basic", null);
        feature(basic, "storefronts", 3);
        feature(basic, "rewards", 10);
        BillingPlan extended = plan("extended", basic);
        feature(extended, "integrations", null);
        feature(extended, "rewards", 50);

        var effective = service.effectiveForPlan(extended.getId());

        assertThat(effective).containsOnlyKeys("storefronts", "rewards", "integrations");
        assertThat(effective.get("storefronts").limit()).isEqualTo(3);
        assertThat(effective.get("rewards").limit()).isEqualTo(50);
        assertThat(effective.get("integrations").limit()).isNull();
        assertThat(service.effectiveForPlan(basic.getId())).containsOnlyKeys("storefronts", "rewards");
    }

    @Test
    void chainsOfMoreThanTwoPlansResolve() {
        BillingPlan a = plan("a", null);
        feature(a, "x", 1);
        BillingPlan b = plan("b", a);
        feature(b, "y", 2);
        BillingPlan c = plan("c", b);

        assertThat(service.effectiveForPlan(c.getId())).containsOnlyKeys("x", "y");
    }

    @Test
    void organizationFeaturesFollowItsPlanAndNoPlanMeansNone() {
        BillingPlan basic = plan("basic", null);
        BillingPlan extended = plan("extended", basic);
        feature(extended, "integrations", 7);
        Organization org = defaultOrganization();
        UUID orgId = org.getId();
        BillingPlan before = org.getBillingPlan();
        try {
            org.setBillingPlan(null);
            organizationRepository.save(org);
            assertThat(service.effective(orgId)).isEmpty();
            assertThat(service.has(orgId, "integrations")).isFalse();

            org.setBillingPlan(extended);
            organizationRepository.save(org);
            assertThat(service.has(orgId, "integrations")).isTrue();
            assertThat(service.limit(orgId, "integrations")).hasValue(7);
            assertThat(service.limit(orgId, "missing")).isEmpty();
        } finally {
            org.setBillingPlan(before);
            organizationRepository.save(org);
        }
    }

    @Test
    void anIncludeCycleFailsInsteadOfLooping() {
        BillingPlan a = plan("a", null);
        BillingPlan b = plan("b", a);
        jdbc.update("update billing_plans set includes_plan_id = ? where id = ?", b.getId(), a.getId());

        assertThatThrownBy(() -> service.effectiveForPlan(a.getId())).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void aPlanCannotIncludeItself() {
        BillingPlan a = plan("a", null);

        assertThatThrownBy(() -> jdbc.update("update billing_plans set includes_plan_id = id where id = ?", a.getId()))
            .hasMessageContaining("billing_plans_not_self_including");
    }
}
