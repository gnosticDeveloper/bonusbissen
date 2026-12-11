package studio.gnosticdeveloper.bonusbissen.controller;

import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import studio.gnosticdeveloper.bonusbissen.dto.request.HourExceptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.OpeningHoursRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.StorefrontCreateRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.StorefrontUpdateRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.HourExceptionResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.PagedResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.StorefrontResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.StorefrontUserResponse;
import studio.gnosticdeveloper.bonusbissen.security.AuthenticatedPrincipal;
import studio.gnosticdeveloper.bonusbissen.service.StorefrontHoursService;
import studio.gnosticdeveloper.bonusbissen.service.StorefrontService;

@RestController
@RequestMapping("/storefronts")
@PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")
public class StorefrontController {

    private final StorefrontService storefrontService;
    private final StorefrontHoursService storefrontHoursService;

    public StorefrontController(StorefrontService storefrontService, StorefrontHoursService storefrontHoursService) {
        this.storefrontService = storefrontService;
        this.storefrontHoursService = storefrontHoursService;
    }

    @GetMapping
    public List<StorefrontResponse> list(@AuthenticationPrincipal AuthenticatedPrincipal principal) {
        return storefrontService.listByOrganization(principal.organizationId()).stream().map(StorefrontResponse::from).toList();
    }

    /** Users affiliated with the storefront (joined through it), with balance and activity there. Sorted by {@code sort} (default newest joined first). */
    @GetMapping("/{id}/users")
    @PreAuthorize("hasRole('ADMIN')")
    public PagedResponse<StorefrontUserResponse> users(
        @PathVariable UUID id,
        @RequestParam(required = false) String search,
        @RequestParam(defaultValue = "joinedAt") String sort,
        @RequestParam(defaultValue = "desc") String dir,
        Pageable pageable,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return PagedResponse.from(storefrontService.listUsers(id, principal.organizationId(), search, sort, dir, pageable).map(StorefrontUserResponse::from));
    }

    /** Upcoming per-date overrides of the weekly hours (holidays kept open, special hours, extra closures). */
    @GetMapping("/{id}/hour-exceptions")
    public List<HourExceptionResponse> hourExceptions(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        return storefrontHoursService.listUpcoming(id, principal.organizationId()).stream().map(HourExceptionResponse::from).toList();
    }

    @PutMapping("/{id}/hour-exceptions/{date}")
    @PreAuthorize("hasRole('ADMIN')")
    public HourExceptionResponse putHourException(
        @PathVariable UUID id,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody HourExceptionRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return HourExceptionResponse.from(storefrontHoursService.put(id, date, request, principal.organizationId()));
    }

    @DeleteMapping("/{id}/hour-exceptions/{date}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteHourException(
        @PathVariable UUID id,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        storefrontHoursService.delete(id, date, principal.organizationId());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public StorefrontResponse create(
        @Valid @RequestBody StorefrontCreateRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return StorefrontResponse.from(storefrontService.create(request, principal.organizationId()));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public StorefrontResponse update(
        @PathVariable UUID id,
        @Valid @RequestBody StorefrontUpdateRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return StorefrontResponse.from(storefrontService.update(id, request, principal.organizationId()));
    }

    @PutMapping("/{id}/hours")
    @PreAuthorize("hasRole('ADMIN')")
    public StorefrontResponse replaceHours(
        @PathVariable UUID id,
        @Valid @RequestBody OpeningHoursRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return StorefrontResponse.from(storefrontService.replaceHours(id, request.hours(), principal.organizationId()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        storefrontService.deactivate(id, principal.organizationId());
    }
}
