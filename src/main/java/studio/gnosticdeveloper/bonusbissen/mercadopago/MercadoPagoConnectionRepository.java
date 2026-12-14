package studio.gnosticdeveloper.bonusbissen.mercadopago;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MercadoPagoConnectionRepository extends JpaRepository<MercadoPagoConnection, UUID> {

    /** The connection of a Mercado Pago account; notifications only say which account they are for. */
    Optional<MercadoPagoConnection> findFirstByMpUserId(String mpUserId);

    /** Holds the row until the transaction ends, so only one request refreshes the tokens. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from MercadoPagoConnection c where c.organizationId = :organizationId")
    Optional<MercadoPagoConnection> findForUpdate(@Param("organizationId") UUID organizationId);
}
