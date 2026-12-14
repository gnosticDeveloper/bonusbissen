package studio.gnosticdeveloper.bonusbissen.controller;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import studio.gnosticdeveloper.bonusbissen.order.CheckoutResponse;
import studio.gnosticdeveloper.bonusbissen.order.OrderRequest;
import studio.gnosticdeveloper.bonusbissen.order.OrderResponse;
import studio.gnosticdeveloper.bonusbissen.order.OrderService;
import studio.gnosticdeveloper.bonusbissen.order.OrderStatusResponse;
import studio.gnosticdeveloper.bonusbissen.security.AuthenticatedPrincipal;

/**
 * Digital menu orders. Placing one is public (a customer token only attaches the order to them);
 * the merchant's list is ADMIN-only and scoped to the caller's organization.
 */
@RestController
public class OrderController {

    private static final int MAX_PAGE_SIZE = 100;

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @PostMapping("/discover/{storefrontId}/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public CheckoutResponse create(
        @PathVariable UUID storefrontId,
        @Valid @RequestBody OrderRequest request,
        @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        UUID userId = principal != null && "USER".equals(principal.role()) ? principal.id() : null;
        return orderService.create(storefrontId, request, userId, idempotencyKey);
    }

    @GetMapping("/discover/orders/{orderId}")
    public OrderStatusResponse status(@PathVariable UUID orderId) {
        return orderService.statusOf(orderId);
    }

    @GetMapping("/orders")
    @PreAuthorize("hasRole('ADMIN')")
    public Page<OrderResponse> list(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE), Sort.by(Sort.Direction.DESC, "paidAt", "createdAt"));
        return orderService.listForOrganization(principal.organizationId(), pageable);
    }
}
