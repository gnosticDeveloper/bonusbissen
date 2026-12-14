package studio.gnosticdeveloper.bonusbissen.mercadopago;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * The OAuth grant an organization gave us over its own Mercado Pago account. Both tokens are
 * stored encrypted. {@code needsReconnect} is set once MP refuses the refresh token.
 */
@Entity
@Table(name = "mercado_pago_connections")
@Getter
@Setter
@NoArgsConstructor
public class MercadoPagoConnection {

    @Id
    @Column(name = "organization_id")
    private UUID organizationId;

    @Column(name = "mp_user_id", nullable = false, length = 40)
    private String mpUserId;

    @Column(name = "access_token", nullable = false, columnDefinition = "text")
    private String accessToken;

    @Column(name = "refresh_token", nullable = false, columnDefinition = "text")
    private String refreshToken;

    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiresAt;

    @Column(name = "needs_reconnect", nullable = false)
    private boolean needsReconnect;

    @Column(name = "connected_at", nullable = false)
    private OffsetDateTime connectedAt;
}
