package studio.gnosticdeveloper.bonusbissen.tables;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.exception.ConflictException;
import studio.gnosticdeveloper.bonusbissen.exception.NotFoundException;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontRepository;

/** Tables of physical storefronts, managed by the organization's staff. */
@Service
public class TableService {

    private final StorefrontRepository storefrontRepository;
    private final StorefrontTableRepository tableRepository;
    private final Clock clock;

    public TableService(StorefrontRepository storefrontRepository, StorefrontTableRepository tableRepository, Clock clock) {
        this.storefrontRepository = storefrontRepository;
        this.tableRepository = tableRepository;
        this.clock = clock;
    }

    @Transactional
    public TableResponse create(UUID storefrontId, TableRequest request, UUID organizationId) {
        Storefront storefront = requireStorefront(storefrontId, organizationId);
        if (storefront.isOnline()) {
            throw new BadRequestException("Table for online storefront " + storefrontId, "Un local online no tiene mesas.");
        }
        int number = request.number();
        if (tableRepository.existsByStorefrontIdAndNumber(storefrontId, number)) {
            throw numberTaken(storefrontId, number);
        }
        StorefrontTable table = new StorefrontTable();
        table.setStorefrontId(storefrontId);
        table.setNumber(number);
        table.setName(request.name().trim());
        table.setStaffNote(request.staffNote() == null || request.staffNote().isBlank() ? null : request.staffNote().trim());
        table.setCreatedAt(OffsetDateTime.now(clock));
        try {
            return TableResponse.of(tableRepository.saveAndFlush(table));
        } catch (DataIntegrityViolationException e) {
            // Two requests for the same number raced past the check above.
            throw numberTaken(storefrontId, number);
        }
    }

    /** Changes only the fields that are present. The table must belong to that storefront, and the storefront to the caller's organization. */
    @Transactional
    public TableResponse update(UUID storefrontId, UUID tableId, TablePatchRequest request, UUID organizationId) {
        requireStorefront(storefrontId, organizationId);
        StorefrontTable table = tableRepository
            .findByIdAndStorefrontId(tableId, storefrontId)
            .orElseThrow(() -> new NotFoundException("Table " + tableId + " not found", "No encontramos esta mesa."));
        if (request.number() != null && request.number() != table.getNumber()) {
            if (tableRepository.existsByStorefrontIdAndNumberAndIdNot(table.getStorefrontId(), request.number(), tableId)) {
                throw numberTaken(table.getStorefrontId(), request.number());
            }
            table.setNumber(request.number());
        }
        if (request.name() != null) {
            table.setName(request.name().trim());
        }
        if (request.staffNote() != null) {
            table.setStaffNote(request.staffNote().isBlank() ? null : request.staffNote().trim());
        }
        try {
            return TableResponse.of(tableRepository.saveAndFlush(table));
        } catch (DataIntegrityViolationException e) {
            throw numberTaken(table.getStorefrontId(), table.getNumber());
        }
    }

    /** A cashier may only read the storefront their session is signed into. */
    @Transactional(readOnly = true)
    public List<TableResponse> list(UUID storefrontId, UUID organizationId, StaffRole role, UUID sessionStorefrontId) {
        if (role == StaffRole.CASHIER && !storefrontId.equals(sessionStorefrontId)) {
            throw new AccessDeniedException("Staff may only see tables of their own storefront");
        }
        requireStorefront(storefrontId, organizationId);
        return tableRepository.findByStorefrontIdOrderByNumberAsc(storefrontId).stream().map(TableResponse::of).toList();
    }

    private Storefront requireStorefront(UUID storefrontId, UUID organizationId) {
        return storefrontRepository
            .findByIdAndOrganizationId(storefrontId, organizationId)
            .orElseThrow(() -> new NotFoundException("Storefront " + storefrontId + " not found", "No se pudo encontrar la sucursal seleccionada."));
    }

    private static ConflictException numberTaken(UUID storefrontId, int number) {
        return new ConflictException("Table " + number + " already exists at storefront " + storefrontId, "Ya existe una mesa con el número " + number + ".");
    }
}
