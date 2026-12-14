package studio.gnosticdeveloper.bonusbissen.order;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** An option the customer picked on a line, as named and priced at order time. */
@Entity
@Table(name = "order_line_options")
@Getter
@Setter
@NoArgsConstructor
public class OrderLineOption {

    @Id
    private UUID id = UUID.randomUUID();

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "line_id", nullable = false)
    private OrderLine line;

    @Column(name = "option_id", nullable = false)
    private UUID optionId;

    @Column(name = "group_name", nullable = false, length = 120)
    private String groupName;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "price_delta", nullable = false, precision = 12, scale = 2)
    private BigDecimal priceDelta;

    @Column(nullable = false)
    private int position;
}
