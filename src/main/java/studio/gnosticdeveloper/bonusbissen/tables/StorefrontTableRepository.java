package studio.gnosticdeveloper.bonusbissen.tables;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StorefrontTableRepository extends JpaRepository<StorefrontTable, UUID> {

    List<StorefrontTable> findByStorefrontIdOrderByNumberAsc(UUID storefrontId);

    Optional<StorefrontTable> findByIdAndStorefrontId(UUID id, UUID storefrontId);

    boolean existsByStorefrontIdAndNumber(UUID storefrontId, int number);

    boolean existsByStorefrontIdAndNumberAndIdNot(UUID storefrontId, int number, UUID id);
}
