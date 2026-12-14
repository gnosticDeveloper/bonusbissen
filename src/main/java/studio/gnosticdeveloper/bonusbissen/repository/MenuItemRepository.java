package studio.gnosticdeveloper.bonusbissen.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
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

    /** Same lookup, holding the row until the transaction ends so two edits of one dish run one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from MenuItem i where i.id = :id and i.category.section.storefront.organization.id = :organizationId")
    Optional<MenuItem> findByIdAndOrganizationIdForUpdate(@Param("id") UUID id, @Param("organizationId") UUID organizationId);

    List<MenuItem> findByCategoryIdOrderByPositionAscIdAsc(UUID categoryId);

    int countByCategoryId(UUID categoryId);

    /** The given dishes, only those that belong to the storefront's menu. */
    @Query(
        "select i from MenuItem i join fetch i.category c join fetch c.section s "
            + "where i.id in :ids and s.storefront.id = :storefrontId"
    )
    List<MenuItem> findOfStorefrontByIds(@Param("storefrontId") UUID storefrontId, @Param("ids") Collection<UUID> ids);
}
