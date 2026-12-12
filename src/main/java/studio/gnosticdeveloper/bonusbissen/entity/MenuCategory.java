package studio.gnosticdeveloper.bonusbissen.entity;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A grouping inside a section, such as "Pizzas" under "Comidas". */
@Entity
@Table(name = "menu_categories")
@Getter
@Setter
@NoArgsConstructor
public class MenuCategory {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "section_id", nullable = false)
    private MenuSection section;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false)
    private int position;
}
