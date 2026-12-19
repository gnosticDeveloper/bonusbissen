package studio.gnosticdeveloper.bonusbissen.controller;

import java.net.URI;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoConnectionService;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoConnectionStatus;
import studio.gnosticdeveloper.bonusbissen.security.AuthenticatedPrincipal;

/**
 * Lets an organization's admin link their own Mercado Pago account. Everything is scoped to the
 * caller's organization. The callback is the one public route: Mercado Pago's redirect carries no
 * token, so its one-time {@code state} stands in for auth (see MercadoPagoConnectionService).
 */
@RestController
public class MercadoPagoConnectionController {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoConnectionController.class);

    private final MercadoPagoConnectionService connectionService;
    private final String dashboardUrl;

    public MercadoPagoConnectionController(
        MercadoPagoConnectionService connectionService,
        @Value("${app.mercadopago.oauth.dashboard-url}") String dashboardUrl
    ) {
        this.connectionService = connectionService;
        this.dashboardUrl = dashboardUrl;
    }

    @GetMapping("/mercadopago/connection")
    @PreAuthorize("hasRole('ADMIN')")
    public MercadoPagoConnectionStatus status(@AuthenticationPrincipal AuthenticatedPrincipal principal) {
        return connectionService.status(principal.organizationId());
    }

    /** The frontend sends the admin's browser to the returned {@code url}. */
    @PostMapping("/mercadopago/connection/authorize-url")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, String> authorizeUrl(@AuthenticationPrincipal AuthenticatedPrincipal principal) {
        return Map.of("url", connectionService.authorizeUrl(principal.organizationId()));
    }

    @DeleteMapping("/mercadopago/connection")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disconnect(@AuthenticationPrincipal AuthenticatedPrincipal principal) {
        connectionService.disconnect(principal.organizationId());
    }

    /** Where Mercado Pago sends the merchant's browser back; always ends in a redirect to the dashboard. */
    @GetMapping("/mercadopago/oauth/callback")
    public ResponseEntity<Void> callback(
        @RequestParam(required = false) String code,
        @RequestParam(required = false) String state,
        @RequestParam(required = false) String error
    ) {
        boolean connected = false;
        if (error == null) {
            try {
                connectionService.complete(code, state);
                connected = true;
            } catch (Exception e) {
                log.warn("Mercado Pago OAuth callback failed: {}", e.getMessage());
            }
        } else {
            log.info("Merchant declined or MP rejected the OAuth authorization: {}", error);
        }
        URI target = URI.create(dashboardUrl + (dashboardUrl.contains("?") ? "&" : "?") + "mercadopago=" + (connected ? "connected" : "error"));
        return ResponseEntity.status(HttpStatus.FOUND).header(HttpHeaders.LOCATION, target.toString()).build();
    }
}
