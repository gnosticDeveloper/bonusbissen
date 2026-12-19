package studio.gnosticdeveloper.bonusbissen.order;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** An order as the merchant's dashboard lists it. */
public record OrderResponse(
    UUID id,
    UUID storefrontId,
    UUID userId,
    Integer tableNumber,
    OrderStatus status,
    BigDecimal total,
    String currency,
    OffsetDateTime createdAt,
    OffsetDateTime paidAt,
    List<Line> lines
) {

    public record Line(String name, BigDecimal unitPrice, int quantity, String note, BigDecimal lineTotal, List<Option> options) {}

    public record Option(String groupName, String name, BigDecimal priceDelta) {}

    static OrderResponse of(CustomerOrder o) {
        return new OrderResponse(
            o.getId(), o.getStorefrontId(), o.getUserId(), o.getTableNumber(), o.getStatus(), o.getTotal(), o.getCurrency(), o.getCreatedAt(), o.getPaidAt(),
            o.getLines().stream()
                .map(l -> new Line(
                    l.getName(), l.getUnitPrice(), l.getQuantity(), l.getNote(), l.getLineTotal(),
                    l.getOptions().stream().map(op -> new Option(op.getGroupName(), op.getName(), op.getPriceDelta())).toList()
                ))
                .toList()
        );
    }
}
