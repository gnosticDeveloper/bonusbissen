package studio.gnosticdeveloper.bonusbissen.merchant;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OnlinePurchaseRepository extends JpaRepository<OnlinePurchase, UUID> {
    Optional<OnlinePurchase> findByIntegration_IdAndOrderId(UUID integrationId, String orderId);

    /** Row-locked, so two refunds of the same order can't both read the same running totals. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from OnlinePurchase p where p.integration.id = :integrationId and p.orderId = :orderId")
    Optional<OnlinePurchase> findForRefund(@Param("integrationId") UUID integrationId, @Param("orderId") String orderId);
}
