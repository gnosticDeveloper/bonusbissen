package studio.gnosticdeveloper.bonusbissen.merchant;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.entity.OperationType;
import studio.gnosticdeveloper.bonusbissen.entity.PointProgram;
import studio.gnosticdeveloper.bonusbissen.entity.PointTransaction;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.entity.TransactionState;
import studio.gnosticdeveloper.bonusbissen.entity.TransactionType;
import studio.gnosticdeveloper.bonusbissen.entity.User;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.repository.PointTransactionRepository;
import studio.gnosticdeveloper.bonusbissen.repository.UserRepository;
import studio.gnosticdeveloper.bonusbissen.service.BalanceLockService;
import studio.gnosticdeveloper.bonusbissen.service.EmailVerificationService;
import studio.gnosticdeveloper.bonusbissen.service.PointLedgerService;
import studio.gnosticdeveloper.bonusbissen.service.PointProgramService;
import studio.gnosticdeveloper.bonusbissen.service.SubscriptionGuard;
import studio.gnosticdeveloper.bonusbissen.service.TraceabilityService;

/**
 * Credits a paid order from an authenticated merchant. The shopper is identified only by the
 * username or email they typed in the merchant's checkout -- not a credential, since the worst
 * a wrong guess does is give someone else points. Unlike staff grants, this path joins the user
 * to the integration's program on the fly (the shopper opted in by typing their account name).
 */
@Service
public class OnlinePurchaseService {

    private final MerchantIntegrationRepository integrationRepository;
    private final UserRepository userRepository;
    private final OnlinePurchaseRepository onlinePurchaseRepository;
    private final PointTransactionRepository pointTransactionRepository;
    private final PointProgramService pointProgramService;
    private final BalanceLockService balanceLockService;
    private final SubscriptionGuard subscriptionGuard;
    private final TraceabilityService traceabilityService;
    private final PointLedgerService pointLedgerService;
    private final OnlinePurchaseRefundRepository refundRepository;

    public OnlinePurchaseService(
        MerchantIntegrationRepository integrationRepository,
        UserRepository userRepository,
        OnlinePurchaseRepository onlinePurchaseRepository,
        PointTransactionRepository pointTransactionRepository,
        PointProgramService pointProgramService,
        BalanceLockService balanceLockService,
        SubscriptionGuard subscriptionGuard,
        TraceabilityService traceabilityService,
        PointLedgerService pointLedgerService,
        OnlinePurchaseRefundRepository refundRepository
    ) {
        this.integrationRepository = integrationRepository;
        this.userRepository = userRepository;
        this.onlinePurchaseRepository = onlinePurchaseRepository;
        this.pointTransactionRepository = pointTransactionRepository;
        this.pointProgramService = pointProgramService;
        this.balanceLockService = balanceLockService;
        this.subscriptionGuard = subscriptionGuard;
        this.traceabilityService = traceabilityService;
        this.pointLedgerService = pointLedgerService;
        this.refundRepository = refundRepository;
    }

    @Transactional
    public PurchaseResponse credit(UUID integrationId, PaidOrder request) {
        // Reloaded here so its lazy program/organization are usable inside this transaction.
        MerchantIntegration integration = integrationRepository.findById(integrationId).orElseThrow();
        validate(integration, request);
        String orderId = request.externalOrderId().trim();

        Storefront storefront = integration.getStorefront();
        PointProgram program = storefront.getPointProgram();
        if (program == null) {
            throw new BadRequestException("Merchant purchase for storefront " + storefront.getId() + " without a program.", "La sucursal no tiene un programa de puntos.");
        }
        if (!program.isActive()) {
            throw new BadRequestException("Merchant purchase for inactive program " + program.getId() + ".", "El programa de puntos no está activo.");
        }
        subscriptionGuard.requireNotLapsed(integration.getOrganization().getId());

        Optional<User> found = resolveUser(request.identifier());
        if (found.isEmpty()) {
            return new PurchaseResponse(PurchaseResponse.UNMATCHED, 0);
        }
        User user = found.get();

        // Serializes retries of the same order (and any join) for this shopper.
        balanceLockService.lock(user.getId(), program.getId());
        Optional<OnlinePurchase> existing = onlinePurchaseRepository.findByIntegration_IdAndOrderId(integration.getId(), orderId);
        if (existing.isPresent()) {
            return new PurchaseResponse(PurchaseResponse.DUPLICATE, existing.get().getPoints());
        }

        int points;
        try {
            points = request.amount().multiply(integration.getPointsPerUnit()).setScale(0, RoundingMode.FLOOR).intValueExact();
        } catch (ArithmeticException e) {
            throw new BadRequestException("Merchant purchase points overflow for order " + orderId + ".", "El monto de la compra no es válido.");
        }

        PointTransaction tx = null;
        if (points > 0) {
            pointProgramService.joinIfMissing(user, program, storefront);
            tx = new PointTransaction();
            tx.setUser(user);
            tx.setPointProgram(program);
            tx.setPoints(points);
            tx.setTransactionType(TransactionType.EARN);
            tx.setState(TransactionState.DELIVERED);
            tx.setNote("Compra online " + integration.getName() + " #" + orderId);
            tx = pointTransactionRepository.save(tx);
        }

        OnlinePurchase purchase = new OnlinePurchase();
        purchase.setIntegration(integration);
        purchase.setOrderId(orderId);
        purchase.setUser(user);
        purchase.setAmount(request.amount());
        purchase.setCurrency(request.currency().toUpperCase(Locale.ROOT));
        purchase.setPoints(points);
        purchase.setTransaction(tx);
        onlinePurchaseRepository.save(purchase);

        if (tx != null) {
            Map<String, Object> payload = new HashMap<>();
            payload.put("integrationId", integration.getId());
            payload.put("orderId", orderId);
            payload.put("transactionId", tx.getId());
            payload.put("programId", program.getId());
            payload.put("points", points);
            payload.put("amount", request.amount().toPlainString());
            payload.put("currency", purchase.getCurrency());
            // No staff member acted, and the log requires an originating user: the shopper stands in for it.
            traceabilityService.record(OperationType.ONLINE_PURCHASE_GRANT, program.getOrganization().getId(), user.getId(), user.getId(), payload);
        }
        return new PurchaseResponse(PurchaseResponse.CREDITED, points);
    }

    /**
     * Takes back the points of a refunded order, fully or in part. The purchase says who earned
     * them, so the notification doesn't name the shopper. The points come off as a negative
     * correction of the original earn row (same mechanics as a staff correction), and the balance
     * may go negative if the shopper already spent them -- the merchant refunded real money, so
     * the shopper keeps no free points. Refunding is allowed on a lapsed subscription, like any
     * other taking-back of points.
     *
     * Partial refunds remove points cumulatively (floor of points x refunded / amount, minus what
     * earlier refunds took), so rounding never drifts and the last refund lands on the exact
     * total. Points the expiration job already took off the grant aren't taken a second time.
     */
    @Transactional
    public PurchaseResponse refund(UUID integrationId, RefundedOrder request) {
        MerchantIntegration integration = integrationRepository.findById(integrationId).orElseThrow();
        validateRefund(integration, request);
        String orderId = request.externalOrderId().trim();
        String refundId = isBlank(request.refundId()) ? null : request.refundId().trim();

        Optional<OnlinePurchase> found = onlinePurchaseRepository.findForRefund(integration.getId(), orderId);
        if (found.isEmpty()) {
            return new PurchaseResponse(PurchaseResponse.UNKNOWN_ORDER, 0);
        }
        OnlinePurchase purchase = found.get();

        if (refundId != null) {
            Optional<OnlinePurchaseRefund> repeated = refundRepository.findByPurchase_IdAndRefundId(purchase.getId(), refundId);
            if (repeated.isPresent()) {
                return new PurchaseResponse(PurchaseResponse.DUPLICATE, repeated.get().getPoints());
            }
        }
        BigDecimal remaining = purchase.getAmount().subtract(purchase.getRefundedAmount());
        if (remaining.signum() <= 0 && request.amount() == null) {
            return new PurchaseResponse(PurchaseResponse.DUPLICATE, 0); // "refund what's left", and nothing is
        }
        BigDecimal refundAmount = request.amount() == null ? remaining : request.amount().setScale(2, RoundingMode.HALF_UP);
        if (refundAmount.compareTo(remaining) > 0) {
            throw new BadRequestException(
                "Merchant refund of " + refundAmount + " for order " + orderId + " exceeds the " + remaining + " left to refund (integration " + integration.getId() + ").",
                "El reembolso supera el monto que queda por reembolsar de la compra."
            );
        }
        BigDecimal refundedAmount = purchase.getRefundedAmount().add(refundAmount);
        boolean fullyRefunded = refundedAmount.compareTo(purchase.getAmount()) >= 0;

        PointTransaction original = purchase.getTransaction();
        PointTransaction correction = null;
        int toRemove = 0;
        if (original != null) {
            UUID userId = original.getUser().getId();
            UUID programId = original.getPointProgram().getId();
            balanceLockService.lock(userId, programId);

            int target = fullyRefunded
                ? purchase.getPoints()
                : BigDecimal.valueOf(purchase.getPoints()).multiply(refundedAmount).divide(purchase.getAmount(), 0, RoundingMode.FLOOR).intValueExact();
            long alreadyGone = (long) purchase.getRefundedPoints() + pointTransactionRepository.sumExpiredFrom(original.getId());
            toRemove = (int) Math.max(0, target - alreadyGone);

            if (toRemove > 0) {
                correction = new PointTransaction();
                correction.setUser(original.getUser());
                correction.setPointProgram(original.getPointProgram());
                correction.setStorefront(original.getStorefront());
                correction.setCorrectedTransaction(original);
                correction.setTransactionType(TransactionType.ADJUST);
                correction.setPoints(-toRemove);
                correction.setNote("Reembolso compra online " + integration.getName() + " #" + orderId);
                correction.setState(TransactionState.DELIVERED);
                correction = pointTransactionRepository.save(correction);
                pointLedgerService.reduceLot(original, toRemove);
            }
            if (fullyRefunded) {
                // Inert from now on, and stays so if expiration is re-enabled later (as a full staff reversal does).
                original.setExpiresAt(null);
                original.setVoidedAt(OffsetDateTime.now());
                pointTransactionRepository.save(original);
            }
        }

        purchase.setRefundedAmount(refundedAmount);
        purchase.setRefundedPoints(purchase.getRefundedPoints() + toRemove);
        OnlinePurchaseRefund record = new OnlinePurchaseRefund();
        record.setPurchase(purchase);
        record.setRefundId(refundId);
        record.setAmount(refundAmount);
        record.setPoints(toRemove);
        record.setTransaction(correction);
        refundRepository.save(record);

        if (correction != null) {
            Map<String, Object> payload = new HashMap<>();
            payload.put("integrationId", integration.getId());
            payload.put("orderId", orderId);
            payload.put("transactionId", correction.getId());
            payload.put("correctedTransactionId", original.getId());
            payload.put("programId", original.getPointProgram().getId());
            payload.put("points", toRemove);
            payload.put("amount", refundAmount.toPlainString());
            payload.put("currency", purchase.getCurrency());
            // As for the grant: no staff member acted, and the log requires an originating user.
            UUID userId = purchase.getUser().getId();
            traceabilityService.record(OperationType.ONLINE_PURCHASE_REFUND, integration.getOrganization().getId(), userId, userId, payload);
        }
        return new PurchaseResponse(PurchaseResponse.REFUNDED, toRemove);
    }

    private void validateRefund(MerchantIntegration integration, RefundedOrder request) {
        if (request == null || isBlank(request.externalOrderId())) {
            throw new BadRequestException("Merchant refund missing orderId.", "Falta el número de la compra.");
        }
        if (request.externalOrderId().trim().length() > 128 || (request.refundId() != null && request.refundId().trim().length() > 128)) {
            throw new BadRequestException("Merchant refund field too long.", "Alguno de los datos del reembolso es demasiado largo.");
        }
        if (request.amount() != null) {
            // Without it a retry of a partial refund can't be told from a second refund, so a replayed
            // (or timed-out and resent) request would take back more points each time. A full refund
            // needs none: "whatever is left" is naturally idempotent.
            if (isBlank(request.refundId())) {
                throw new BadRequestException("Merchant partial refund of order " + request.externalOrderId() + " without a refundId.", "Un reembolso parcial requiere un refundId.");
            }
            if (request.amount().setScale(2, RoundingMode.HALF_UP).signum() <= 0 || request.amount().compareTo(new BigDecimal("1000000000")) >= 0) {
                throw new BadRequestException("Merchant refund with out-of-range amount " + request.amount() + ".", "El monto del reembolso no es válido.");
            }
            if (isBlank(request.currency()) || !integration.getCurrency().equalsIgnoreCase(request.currency().trim())) {
                throw new BadRequestException(
                    "Merchant refund in " + request.currency() + " but integration " + integration.getId() + " is " + integration.getCurrency() + ".",
                    "La moneda del reembolso no coincide con la de la integración."
                );
            }
        }
    }

    private void validate(MerchantIntegration integration, PaidOrder request) {
        if (request == null || isBlank(request.externalOrderId()) || isBlank(request.identifier()) || request.amount() == null || isBlank(request.currency())) {
            throw new BadRequestException("Merchant purchase missing orderId, identifier, amount or currency.", "Faltan datos de la compra.");
        }
        if (request.externalOrderId().trim().length() > 128 || request.identifier().length() > 320) {
            throw new BadRequestException("Merchant purchase field too long.", "Alguno de los datos de la compra es demasiado largo.");
        }
        if (request.amount().signum() <= 0 || request.amount().compareTo(new BigDecimal("1000000000")) >= 0) {
            throw new BadRequestException("Merchant purchase with out-of-range amount " + request.amount() + ".", "El monto de la compra no es válido.");
        }
        if (!integration.getCurrency().equalsIgnoreCase(request.currency().trim())) {
            throw new BadRequestException(
                "Merchant purchase in " + request.currency() + " but integration " + integration.getId() + " is " + integration.getCurrency() + ".",
                "La moneda de la compra no coincide con la de la integración."
            );
        }
    }

    /** An email only matches a verified account; otherwise anyone could register an address they don't own and collect its points. */
    private Optional<User> resolveUser(String rawIdentifier) {
        String identifier = rawIdentifier.trim();
        if (identifier.contains("@")) {
            return userRepository.findByEmail(EmailVerificationService.normalizeEmail(identifier)).filter(User::isEmailVerified).filter(User::isActive);
        }
        return userRepository.findByUsername(identifier.toLowerCase(Locale.ROOT)).filter(User::isActive);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
