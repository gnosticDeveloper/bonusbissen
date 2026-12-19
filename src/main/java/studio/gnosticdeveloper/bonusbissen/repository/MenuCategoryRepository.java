package studio.gnosticdeveloper.bonusbissen.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import studio.gnosticdeveloper.bonusbissen.entity.MenuCategory;

public interface MenuCategoryRepository extends JpaRepository<MenuCategory, UUID> {
    @Query("select c from MenuCategory c join fetch c.section s where s.storefront.id = :storefrontId order by c.position, c.id")
    List<MenuCategory> findAllOfStorefront(@Param("storefrontId") UUID storefrontId);

    Optional<MenuCategory> findByIdAndSectionStorefrontOrganizationId(UUID id, UUID organizationId);

    List<MenuCategory> findBySectionIdOrderByPositionAscIdAsc(UUID sectionId);

    int countBySectionId(UUID sectionId);
}
