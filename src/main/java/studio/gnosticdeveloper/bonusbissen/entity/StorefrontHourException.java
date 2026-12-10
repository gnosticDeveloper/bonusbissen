package studio.gnosticdeveloper.bonusbissen.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;

/**
 * A storefront's decision about one date, overriding the default (closed on a holiday, weekly hours
 * otherwise). {@code closed}: closed all day. Not closed with periods: those replace the weekly hours.
 * Not closed and no periods: the regular weekly hours apply, even on a holiday.
 */
@Entity
@Table(name = "storefront_hour_exceptions")
@Getter
@Setter
@NoArgsConstructor
public class StorefrontHourException {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "storefront_id", nullable = false)
    private Storefront storefront;

    @Column(nullable = false)
    private LocalDate date;

    @Column(nullable = false)
    private boolean closed;

    @BatchSize(size = 100)
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "storefront_hour_exception_periods", joinColumns = @JoinColumn(name = "exception_id"))
    private List<ExceptionPeriod> periods = new ArrayList<>();
}
