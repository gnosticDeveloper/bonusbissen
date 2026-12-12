package studio.gnosticdeveloper.bonusbissen.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import studio.gnosticdeveloper.bonusbissen.entity.MenuItem;

public interface MenuItemRepository extends JpaRepository<MenuItem, UUID> {
    @Query(
        "select i from MenuItem i join fetch i.category c join fetch c.section s "
            + "where s.storefront.id = :storefrontId order by i.position, i.id"
    )
    List<MenuItem> findAllOfStorefront(@Param("storefrontId") UUID storefrontId);

    Optional<MenuItem> findByIdAndCategorySectionStorefrontOrganizationId(UUID id, UUID organizationId);

    List<MenuItem> findByCategoryIdOrderByPositionAscIdAsc(UUID categoryId);

    int countByCategoryId(UUID categoryId);
}
