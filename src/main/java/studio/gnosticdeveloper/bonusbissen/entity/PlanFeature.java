package studio.gnosticdeveloper.bonusbissen.entity;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** One feature a plan itself grants. what a plan inherits is not stored here. */
@Entity
@Table(name = "plan_features")
@Getter
@Setter
@NoArgsConstructor
public class PlanFeature {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "plan_id", nullable = false)
    private BillingPlan plan;

    @Column(name = "feature_key", nullable = false, length = 64)
    private String featureKey;

    /** Null when the feature is simply on, with no number attached. */
    @Column(name = "limit_value")
    private Integer limitValue;
}
