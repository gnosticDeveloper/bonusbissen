package studio.gnosticdeveloper.bonusbissen.merchant;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import studio.gnosticdeveloper.bonusbissen.entity.PointTransaction;

/** One refund notification applied to a purchase; unique per (purchase, refund id) when the sender gives one. */
@Entity
@Table(name = "online_purchase_refunds")
@Getter
@Setter
@NoArgsConstructor
public class OnlinePurchaseRefund {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "purchase_id", nullable = false)
    private OnlinePurchase purchase;

    @Column(name = "refund_id", length = 128)
    private String refundId;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false)
    private int points;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "transaction_id")
    private PointTransaction transaction;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = OffsetDateTime.now();
        }
    }
}
