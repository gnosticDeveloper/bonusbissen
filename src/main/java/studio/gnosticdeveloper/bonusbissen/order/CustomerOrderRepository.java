package studio.gnosticdeveloper.bonusbissen.order;

import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerOrderRepository extends JpaRepository<CustomerOrder, UUID> {

    Optional<CustomerOrder> findByStorefrontIdAndIdempotencyKey(UUID storefrontId, String idempotencyKey);

    /** Holds the row until the transaction ends, so concurrent payment notifications apply one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from CustomerOrder o where o.id = :id")
    Optional<CustomerOrder> findByIdForUpdate(@Param("id") UUID id);

    long countByStorefrontIdAndStatus(UUID storefrontId, OrderStatus status);

    long countByUserIdAndStatus(UUID userId, OrderStatus status);

    Page<CustomerOrder> findByOrganizationIdAndStatusIn(UUID organizationId, Collection<OrderStatus> statuses, Pageable pageable);

    Page<CustomerOrder> findByOrganizationIdAndStorefrontIdAndStatusIn(
        UUID organizationId, UUID storefrontId, Collection<OrderStatus> statuses, Pageable pageable
    );

    @Modifying
    @Query("update CustomerOrder o set o.status = :expired, o.updatedAt = :now where o.status = :pending and o.expiresAt < :now")
    int expire(@Param("pending") OrderStatus pending, @Param("expired") OrderStatus expired, @Param("now") OffsetDateTime now);
}
