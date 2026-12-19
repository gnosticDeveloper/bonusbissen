package studio.gnosticdeveloper.bonusbissen.entity;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * A choice the customer makes on a dish ("Tamaño", "Extras"). {@code minSelect}/{@code maxSelect}
 * bound how many of its options they pick: 1/1 is a required single choice, 0/N optional extras.
 */
@Entity
@Table(name = "menu_option_groups")
@Getter
@Setter
@NoArgsConstructor
public class MenuOptionGroup {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private MenuItem item;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "min_select", nullable = false)
    private int minSelect;

    @Column(name = "max_select", nullable = false)
    private int maxSelect = 1;

    @Column(nullable = false)
    private int position;
}
