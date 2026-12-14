package studio.gnosticdeveloper.bonusbissen.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import studio.gnosticdeveloper.bonusbissen.entity.MenuOption;

public interface MenuOptionRepository extends JpaRepository<MenuOption, UUID> {
    @Query(
        "select o from MenuOption o join fetch o.group g join fetch g.item i join fetch i.category c join fetch c.section s "
            + "where s.storefront.id = :storefrontId order by o.position, o.id"
    )
    List<MenuOption> findAllOfStorefront(@Param("storefrontId") UUID storefrontId);

    @Query("select o from MenuOption o join fetch o.group g where g.item.id = :itemId order by o.position, o.id")
    List<MenuOption> findOfItem(@Param("itemId") UUID itemId);

    Optional<MenuOption> findByIdAndGroupItemCategorySectionStorefrontOrganizationId(UUID id, UUID organizationId);

    @Query("select o from MenuOption o join fetch o.group g where g.item.id in :itemIds")
    List<MenuOption> findOfItems(@Param("itemIds") Collection<UUID> itemIds);
}
