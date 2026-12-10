package studio.gnosticdeveloper.bonusbissen.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import studio.gnosticdeveloper.bonusbissen.entity.StorefrontHourException;

public interface StorefrontHourExceptionRepository extends JpaRepository<StorefrontHourException, UUID> {
    List<StorefrontHourException> findByStorefrontIdAndDateGreaterThanEqualOrderByDate(UUID storefrontId, LocalDate from);

    Optional<StorefrontHourException> findByStorefrontIdAndDate(UUID storefrontId, LocalDate date);
}
