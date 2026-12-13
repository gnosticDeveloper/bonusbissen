package studio.gnosticdeveloper.bonusbissen.repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;

public interface StorefrontRepository extends JpaRepository<Storefront, UUID> {
    List<Storefront> findByOrganizationIdOrderByCreatedAt(UUID organizationId);

    Optional<Storefront> findByIdAndOrganizationId(UUID id, UUID organizationId);

    /** Same lookup, holding the row until the transaction ends so writes that must not interleave run one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Storefront s where s.id = :id and s.organization.id = :organizationId")
    Optional<Storefront> findByIdAndOrganizationIdForUpdate(@Param("id") UUID id, @Param("organizationId") UUID organizationId);

    /** The point program a storefront runs: what the dashboard home ("Inicio") reports on. */
    interface ProgramScope {
        UUID getId();
        String getName();
    }

    @Query("""
        select p.id as id, p.name as name
        from Storefront s join s.pointProgram p
        where s.id = :storefrontId and s.organization.id = :organizationId
        """)
    Optional<ProgramScope> findProgramOfStorefront(@Param("storefrontId") UUID storefrontId, @Param("organizationId") UUID organizationId);

    /**
     * The program of the staff member's selected storefront, read server-side from the verified
     * session's storefront and checked against their organization. Empty when no storefront is
     * selected, or the storefront has no program.
     */
    default Optional<ProgramScope> findSelectedProgram(UUID storefrontId, UUID organizationId) {
        return storefrontId == null ? Optional.empty() : findProgramOfStorefront(storefrontId, organizationId);
    }

    @Modifying
    @Query("update Storefront s set s.active = false where s.organization.id = :organizationId")
    void deactivateAllByOrganizationId(@Param("organizationId") UUID organizationId);

    /**
     * Active storefronts running an active program (and whose org isn't lapsed,
     * see LapseSql: overdue invoice or ended subscription), newest first, optionally by
     * city. {@code city} is matched against the same "Localidad, Provincia"
     * display string the /discover/cities picker returns -- city and province
     * are stored as separate columns, so it's rebuilt here at query time.
     */
    @Query(
        value = """
        select s.* from storefronts s
        join point_programs pp on pp.id = s.point_program_id
        where s.active and pp.active
          and (cast(:city as text) is null or (s.city || ', ' || s.province) = cast(:city as text))
          """ + LapseSql.STOREFRONT_NOT_LAPSED + """
        order by s.created_at desc
        """,
        countQuery = """
        select count(*) from storefronts s
        join point_programs pp on pp.id = s.point_program_id
        where s.active and pp.active
          and (cast(:city as text) is null or (s.city || ', ' || s.province) = cast(:city as text))
          """ + LapseSql.STOREFRONT_NOT_LAPSED + """
        """,
        nativeQuery = true
    )
    Page<Storefront> findDiscoverable(@Param("city") String city, Pageable pageable);

    /** Distinct "Localidad, Provincia" combos with at least one active storefront, for the city picker. */
    @Query(
        value = """
        select distinct s.city || ', ' || s.province from storefronts s
        where s.active and s.city is not null and s.province is not null
          """ + LapseSql.STOREFRONT_NOT_LAPSED + """
        order by 1
        """,
        nativeQuery = true
    )
    List<String> findDistinctActiveCities();

    /** Storefronts whose point program the user has joined -- for the "/me" self profile. */
    @Query(
        "select s.id from Storefront s where s.pointProgram.id in "
            + "(select upp.pointProgram.id from UserPointProgram upp where upp.user.id = :userId)"
    )
    List<UUID> findIdsByMemberUserId(@Param("userId") UUID userId);

    @Query(
        value = """
            SELECT
                s.id AS id,
                s.name AS name,
                o.id AS "orgId",
                o.name AS "orgName",
                s.color AS color,
                s.icon_path AS "iconUrl",
                pp.unit_label AS "pointLabel",
                o.logo_path AS "orgLogoPath",
                o.banner_path AS "orgBannerPath"
            FROM storefronts s
            JOIN organizations o ON o.id = s.organization_id
            LEFT JOIN point_programs pp ON pp.id = s.point_program_id AND pp.active = true
            WHERE s.id = :id AND s.active = true
            """,
        nativeQuery = true
    )
    Optional<BasicInfo> getBasicInfoById(@Param("id") UUID id);

    interface BasicInfo {
        UUID getId();
        String getName();
        UUID getOrgId();
        String getOrgName();
        String getColor();
        String getIconUrl();
        String getPointLabel();
        String getOrgLogoPath();
        String getOrgBannerPath();
    }
}
