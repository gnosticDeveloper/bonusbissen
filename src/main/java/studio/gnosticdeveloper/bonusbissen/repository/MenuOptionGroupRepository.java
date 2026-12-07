package studio.gnosticdeveloper.bonusbissen.repository;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import studio.gnosticdeveloper.bonusbissen.entity.MenuOptionGroup;

public interface MenuOptionGroupRepository extends JpaRepository<MenuOptionGroup, UUID> {
    @Query(
        "select g from MenuOptionGroup g join fetch g.item i join fetch i.category c join fetch c.section s "
            + "where s.storefront.id = :storefrontId order by g.position, g.id"
    )
    List<MenuOptionGroup> findAllOfStorefront(@Param("storefrontId") UUID storefrontId);

    @Query("select g from MenuOptionGroup g where g.item.id = :itemId order by g.position, g.id")
    List<MenuOptionGroup> findOfItem(@Param("itemId") UUID itemId);

    /** The options go with them through the foreign key's ON DELETE CASCADE. */
    @Modifying(flushAutomatically = true)
    @Query("delete from MenuOptionGroup g where g.item.id = :itemId")
    void deleteOfItem(@Param("itemId") UUID itemId);
}
