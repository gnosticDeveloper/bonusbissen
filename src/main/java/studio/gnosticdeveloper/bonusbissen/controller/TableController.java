package studio.gnosticdeveloper.bonusbissen.controller;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.security.AuthenticatedPrincipal;
import studio.gnosticdeveloper.bonusbissen.tables.TablePatchRequest;
import studio.gnosticdeveloper.bonusbissen.tables.TableRequest;
import studio.gnosticdeveloper.bonusbissen.tables.TableResponse;
import studio.gnosticdeveloper.bonusbissen.tables.TableService;

/** Tables of a storefront. Admins create and edit them; cashiers read their own storefront's. Staff-only, no public view. */
@RequestMapping("/storefronts/{storefrontId}/tables")
@RestController
public class TableController {

    private final TableService tableService;

    public TableController(TableService tableService) {
        this.tableService = tableService;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public TableResponse create(
        @PathVariable UUID storefrontId,
        @Valid @RequestBody TableRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return tableService.create(storefrontId, request, principal.organizationId());
    }

    @PatchMapping("/{tableId}")
    @PreAuthorize("hasRole('ADMIN')")
    public TableResponse update(
        @PathVariable UUID storefrontId,
        @PathVariable UUID tableId,
        @Valid @RequestBody TablePatchRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return tableService.update(storefrontId, tableId, request, principal.organizationId());
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")
    public List<TableResponse> list(@PathVariable UUID storefrontId, @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        return tableService.list(storefrontId, principal.organizationId(), StaffRole.valueOf(principal.role()), principal.storefrontId());
    }
}
