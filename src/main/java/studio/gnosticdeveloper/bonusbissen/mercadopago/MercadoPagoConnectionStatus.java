package studio.gnosticdeveloper.bonusbissen.mercadopago;

import java.time.OffsetDateTime;

/** What the dashboard shows about an organization's Mercado Pago link; never any token. */
public record MercadoPagoConnectionStatus(boolean connected, boolean needsReconnect, OffsetDateTime connectedAt) {

    static MercadoPagoConnectionStatus none() {
        return new MercadoPagoConnectionStatus(false, false, null);
    }
}
