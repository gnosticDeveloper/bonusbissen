package studio.gnosticdeveloper.bonusbissen.merchant;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OnlinePurchaseRefundRepository extends JpaRepository<OnlinePurchaseRefund, UUID> {
    Optional<OnlinePurchaseRefund> findByPurchase_IdAndRefundId(UUID purchaseId, String refundId);
}
