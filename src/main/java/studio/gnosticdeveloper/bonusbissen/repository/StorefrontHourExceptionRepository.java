package studio.gnosticdeveloper.bonusbissen.repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import studio.gnosticdeveloper.bonusbissen.entity.StorefrontHourException;

public interface StorefrontHourExceptionRepository extends JpaRepository<StorefrontHourException, UUID> {
    List<StorefrontHourException> findByStorefrontIdAndDateGreaterThanEqualOrderByDate(UUID storefrontId, LocalDate from);

    Optional<StorefrontHourException> findByStorefrontIdAndDate(UUID storefrontId, LocalDate date);

    /** Every override of several storefronts within a date range, in one query (discover cards). */
    List<StorefrontHourException> findByStorefrontIdInAndDateBetween(Collection<UUID> storefrontIds, LocalDate from, LocalDate to);
}
