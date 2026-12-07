package studio.gnosticdeveloper.bonusbissen.entity;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A top-level grouping of a storefront's menu, such as "Comidas" or "Bebidas". */
@Entity
@Table(name = "menu_sections")
@Getter
@Setter
@NoArgsConstructor
public class MenuSection {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "storefront_id", nullable = false)
    private Storefront storefront;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false)
    private int position;
}
