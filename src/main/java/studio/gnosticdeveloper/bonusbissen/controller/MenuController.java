package studio.gnosticdeveloper.bonusbissen.controller;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuAvailabilityRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuCategoryRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuCopyRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuItemRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOrderRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuSectionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.MenuResponse;
import studio.gnosticdeveloper.bonusbissen.security.AuthenticatedPrincipal;
import studio.gnosticdeveloper.bonusbissen.service.MenuService;

/**
 * A storefront's digital menu. Reads and edits for the dashboard are staff-only and scoped to the
 * caller's organization; {@code GET /discover/{storefrontId}/menu} is the public view (covered by the
 * public {@code /discover/**} rule).
 */
@RestController
public class MenuController {

    private final MenuService menuService;

    public MenuController(MenuService menuService) {
        this.menuService = menuService;
    }

    @GetMapping("/discover/{storefrontId}/menu")
    public MenuResponse publicMenu(@PathVariable UUID storefrontId) {
        return menuService.getPublic(storefrontId);
    }

    @GetMapping("/storefronts/{storefrontId}/menu")
    @PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")
    public MenuResponse menu(@PathVariable UUID storefrontId, @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        return menuService.getForAdmin(storefrontId, principal.organizationId());
    }

    @PostMapping("/storefronts/{storefrontId}/menu/copy")
    @PreAuthorize("hasRole('ADMIN')")
    public MenuResponse copy(
        @PathVariable UUID storefrontId,
        @Valid @RequestBody MenuCopyRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.copy(storefrontId, request.sourceStorefrontId(), principal.organizationId());
    }

    @PostMapping("/storefronts/{storefrontId}/menu/sections")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public MenuResponse.Section createSection(
        @PathVariable UUID storefrontId,
        @Valid @RequestBody MenuSectionRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.createSection(storefrontId, request, principal.organizationId());
    }

    @PutMapping("/menu/sections/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public MenuResponse.Section updateSection(
        @PathVariable UUID id,
        @Valid @RequestBody MenuSectionRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.updateSection(id, request, principal.organizationId());
    }

    @DeleteMapping("/menu/sections/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSection(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        menuService.deleteSection(id, principal.organizationId());
    }

    @PostMapping("/menu/sections/{sectionId}/categories")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public MenuResponse.Category createCategory(
        @PathVariable UUID sectionId,
        @Valid @RequestBody MenuCategoryRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.createCategory(sectionId, request, principal.organizationId());
    }

    @PutMapping("/menu/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public MenuResponse.Category updateCategory(
        @PathVariable UUID id,
        @Valid @RequestBody MenuCategoryRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.updateCategory(id, request, principal.organizationId());
    }

    @DeleteMapping("/menu/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCategory(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        menuService.deleteCategory(id, principal.organizationId());
    }

    @PostMapping("/menu/categories/{categoryId}/items")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public MenuResponse.Item createItem(
        @PathVariable UUID categoryId,
        @Valid @RequestBody MenuItemRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.createItem(categoryId, request, principal.organizationId());
    }

    @PutMapping("/menu/items/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public MenuResponse.Item updateItem(
        @PathVariable UUID id,
        @Valid @RequestBody MenuItemRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.updateItem(id, request, principal.organizationId());
    }

    /** The sold-out toggle: only {@code available} changes, nothing else needs resending. */
    @PatchMapping("/menu/items/{id}/availability")
    @PreAuthorize("hasRole('ADMIN')")
    public MenuResponse.Item setItemAvailability(
        @PathVariable UUID id,
        @Valid @RequestBody MenuAvailabilityRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.setItemAvailability(id, request.available(), principal.organizationId());
    }

    @PatchMapping("/menu/options/{id}/availability")
    @PreAuthorize("hasRole('ADMIN')")
    public MenuResponse.Option setOptionAvailability(
        @PathVariable UUID id,
        @Valid @RequestBody MenuAvailabilityRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        return menuService.setOptionAvailability(id, request.available(), principal.organizationId());
    }

    @DeleteMapping("/menu/items/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteItem(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        menuService.deleteItem(id, principal.organizationId());
    }

    /** Drag and drop: the body lists every section of the storefront in its new order. */
    @PutMapping("/storefronts/{storefrontId}/menu/sections/order")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reorderSections(
        @PathVariable UUID storefrontId,
        @Valid @RequestBody MenuOrderRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        menuService.reorderSections(storefrontId, request, principal.organizationId());
    }

    @PutMapping("/menu/sections/{sectionId}/categories/order")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reorderCategories(
        @PathVariable UUID sectionId,
        @Valid @RequestBody MenuOrderRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        menuService.reorderCategories(sectionId, request, principal.organizationId());
    }

    @PutMapping("/menu/categories/{categoryId}/items/order")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reorderItems(
        @PathVariable UUID categoryId,
        @Valid @RequestBody MenuOrderRequest request,
        @AuthenticationPrincipal AuthenticatedPrincipal principal
    ) {
        menuService.reorderItems(categoryId, request, principal.organizationId());
    }
}
