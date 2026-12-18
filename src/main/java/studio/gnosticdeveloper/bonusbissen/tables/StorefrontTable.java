package studio.gnosticdeveloper.bonusbissen.tables;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A table of a physical storefront. The number is what its QR carries and what orders record. */
@Entity
@Table(name = "storefront_tables")
@Getter
@Setter
@NoArgsConstructor
public class StorefrontTable {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "storefront_id", nullable = false, updatable = false)
    private UUID storefrontId;

    @Column(nullable = false)
    private int number;

    @Column(nullable = false, length = 80)
    private String name;

    /** Only staff see this. */
    @Column(name = "staff_note", length = 500)
    private String staffNote;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;
}
