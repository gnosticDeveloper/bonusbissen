package studio.gnosticdeveloper.bonusbissen.controller;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoApiException;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoSignatureVerifier;
import studio.gnosticdeveloper.bonusbissen.order.OrderPaymentService;

/**
 * Notifications for digital menu orders, sent by Mercado Pago to the one URL configured on the OAuth
 * application. Unauthenticated by nature: the {@code x-signature} of that application is what
 * authenticates it, and the order or payment is then re-read from MP with the merchant's own token
 * before anything is trusted. Permitted in SecurityConfig (POST /webhooks/*).
 */
@RestController
@RequestMapping("/webhooks/mercadopago-orders")
public class OrderWebhookController {

    private static final Logger log = LoggerFactory.getLogger(OrderWebhookController.class);

    private final MercadoPagoSignatureVerifier signatureVerifier;
    private final OrderPaymentService paymentService;
    private final String webhookSecret;

    public OrderWebhookController(
        MercadoPagoSignatureVerifier signatureVerifier,
        OrderPaymentService paymentService,
        @Value("${app.mercadopago.orders.webhook-secret}") String webhookSecret
    ) {
        this.signatureVerifier = signatureVerifier;
        this.paymentService = paymentService;
        this.webhookSecret = webhookSecret;
    }

    @PostMapping
    public ResponseEntity<Void> receive(
        @RequestBody(required = false) Map<String, Object> body,
        @RequestParam(required = false, name = "data.id") String dataIdParam,
        @RequestParam(required = false) String type,
        @RequestHeader(value = "x-signature", required = false) String xSignature,
        @RequestHeader(value = "x-request-id", required = false) String xRequestId
    ) {
        String resolvedType = type;
        String dataId = dataIdParam;
        String sellerUserId = null;
        if (body != null) {
            if (resolvedType == null && body.get("type") != null) {
                resolvedType = body.get("type").toString();
            }
            if (dataId == null && body.get("data") instanceof Map<?, ?> dataMap && dataMap.get("id") != null) {
                dataId = dataMap.get("id").toString();
            }
            if (body.get("user_id") != null) {
                sellerUserId = body.get("user_id").toString();
            }
        }

        log.info("Received order webhook (type={}, dataId={}, seller={})", resolvedType, dataId, sellerUserId);
        if (!signatureVerifier.verify(webhookSecret, dataId, xRequestId, xSignature)) {
            log.warn("Rejected order webhook with invalid signature (type={}, dataId={})", resolvedType, dataId);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        try {
            paymentService.handleNotification(resolvedType, dataId, sellerUserId);
        } catch (MercadoPagoApiException e) {
            if (!e.isNotFound()) {
                return processingFailed(dataId, e);
            }
            log.warn("Mercado Pago has no resource {}, ignoring", dataId);
        } catch (Exception e) {
            return processingFailed(dataId, e);
        }
        return ResponseEntity.ok().build();
    }

    /** 500 on purpose: MP retries non-2xx, and the handling is idempotent. */
    private ResponseEntity<Void> processingFailed(String dataId, Exception e) {
        log.error("Failed to process order webhook (dataId={})", dataId, e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
    }
}
