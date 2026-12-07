package studio.gnosticdeveloper.bonusbissen.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import studio.gnosticdeveloper.bonusbissen.entity.MenuSection;

public interface MenuSectionRepository extends JpaRepository<MenuSection, UUID> {
    List<MenuSection> findByStorefrontIdOrderByPositionAscIdAsc(UUID storefrontId);

    Optional<MenuSection> findByIdAndStorefrontOrganizationId(UUID id, UUID organizationId);

    int countByStorefrontId(UUID storefrontId);
}
