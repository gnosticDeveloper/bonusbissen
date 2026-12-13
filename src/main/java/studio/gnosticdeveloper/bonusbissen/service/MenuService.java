package studio.gnosticdeveloper.bonusbissen.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.HashSet;
import java.util.IdentityHashMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuCategoryRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuItemRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOrderRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionGroupRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuSectionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.MenuResponse;
import studio.gnosticdeveloper.bonusbissen.entity.MenuCategory;
import studio.gnosticdeveloper.bonusbissen.entity.MenuItem;
import studio.gnosticdeveloper.bonusbissen.entity.MenuOption;
import studio.gnosticdeveloper.bonusbissen.entity.MenuOptionGroup;
import studio.gnosticdeveloper.bonusbissen.entity.MenuSection;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.exception.ConflictException;
import studio.gnosticdeveloper.bonusbissen.exception.NotFoundException;
import studio.gnosticdeveloper.bonusbissen.repository.MenuCategoryRepository;
import studio.gnosticdeveloper.bonusbissen.repository.MenuItemRepository;
import studio.gnosticdeveloper.bonusbissen.repository.MenuOptionGroupRepository;
import studio.gnosticdeveloper.bonusbissen.repository.MenuOptionRepository;
import studio.gnosticdeveloper.bonusbissen.repository.MenuSectionRepository;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontRepository;

/**
 * A storefront's digital menu: sections > categories > items > option groups > options. Every admin
 * operation is scoped to the caller's organization through the storefront, and a row that is not
 * the caller's answers 404 exactly like one that does not exist.
 */
@Service
public class MenuService {

    private final StorefrontRepository storefrontRepository;
    private final MenuSectionRepository sectionRepository;
    private final MenuCategoryRepository categoryRepository;
    private final MenuItemRepository itemRepository;
    private final MenuOptionGroupRepository groupRepository;
    private final MenuOptionRepository optionRepository;
    private final SubscriptionGuard subscriptionGuard;

    public MenuService(
        StorefrontRepository storefrontRepository,
        MenuSectionRepository sectionRepository,
        MenuCategoryRepository categoryRepository,
        MenuItemRepository itemRepository,
        MenuOptionGroupRepository groupRepository,
        MenuOptionRepository optionRepository,
        SubscriptionGuard subscriptionGuard
    ) {
        this.storefrontRepository = storefrontRepository;
        this.sectionRepository = sectionRepository;
        this.categoryRepository = categoryRepository;
        this.itemRepository = itemRepository;
        this.groupRepository = groupRepository;
        this.optionRepository = optionRepository;
        this.subscriptionGuard = subscriptionGuard;
    }

    // ---- reads ----

    /** The whole menu for the dashboard: everything, sold-out dishes included. */
    @Transactional(readOnly = true)
    public MenuResponse getForAdmin(UUID storefrontId, UUID organizationId) {
        requireStorefront(storefrontId, organizationId);
        return buildTree(storefrontId, false);
    }

    /** What customers see: only available dishes and options, no empty sections. Same gate as the business page. */
    @Transactional(readOnly = true)
    public MenuResponse getPublic(UUID storefrontId) {
        Storefront storefront = storefrontRepository
            .findById(storefrontId)
            .filter(Storefront::isActive)
            .orElseThrow(() -> storefrontNotFound(storefrontId));
        subscriptionGuard.requireAvailableToCustomers(storefront.getOrganization().getId());
        return buildTree(storefrontId, true);
    }

    // ---- sections ----

    @Transactional
    public MenuResponse.Section createSection(UUID storefrontId, MenuSectionRequest request, UUID organizationId) {
        Storefront storefront = requireStorefront(storefrontId, organizationId);
        MenuSection section = new MenuSection();
        section.setStorefront(storefront);
        section.setName(request.name().trim());
        section.setPosition(request.position() != null ? request.position() : sectionRepository.countByStorefrontId(storefrontId));
        MenuSection saved = sectionRepository.save(section);
        return new MenuResponse.Section(saved.getId(), saved.getName(), saved.getPosition(), List.of());
    }

    @Transactional
    public MenuResponse.Section updateSection(UUID id, MenuSectionRequest request, UUID organizationId) {
        MenuSection section = sectionRepository
            .findByIdAndStorefrontOrganizationId(id, organizationId)
            .orElseThrow(() -> notFound("la sección", id));
        section.setName(request.name().trim());
        if (request.position() != null) {
            section.setPosition(request.position());
        }
        MenuSection saved = sectionRepository.save(section);
        return new MenuResponse.Section(saved.getId(), saved.getName(), saved.getPosition(), null);
    }

    @Transactional
    public void deleteSection(UUID id, UUID organizationId) {
        MenuSection section = sectionRepository
            .findByIdAndStorefrontOrganizationId(id, organizationId)
            .orElseThrow(() -> notFound("la sección", id));
        sectionRepository.delete(section);
    }

    // ---- categories ----

    @Transactional
    public MenuResponse.Category createCategory(UUID sectionId, MenuCategoryRequest request, UUID organizationId) {
        MenuSection section = sectionRepository
            .findByIdAndStorefrontOrganizationId(sectionId, organizationId)
            .orElseThrow(() -> notFound("la sección", sectionId));
        MenuCategory category = new MenuCategory();
        category.setSection(section);
        category.setName(request.name().trim());
        category.setPosition(request.position() != null ? request.position() : categoryRepository.countBySectionId(sectionId));
        MenuCategory saved = categoryRepository.save(category);
        return new MenuResponse.Category(saved.getId(), saved.getName(), saved.getPosition(), List.of());
    }

    @Transactional
    public MenuResponse.Category updateCategory(UUID id, MenuCategoryRequest request, UUID organizationId) {
        MenuCategory category = categoryRepository
            .findByIdAndSectionStorefrontOrganizationId(id, organizationId)
            .orElseThrow(() -> notFound("la categoría", id));
        category.setName(request.name().trim());
        if (request.position() != null) {
            category.setPosition(request.position());
        }
        MenuCategory saved = categoryRepository.save(category);
        return new MenuResponse.Category(saved.getId(), saved.getName(), saved.getPosition(), null);
    }

    @Transactional
    public void deleteCategory(UUID id, UUID organizationId) {
        MenuCategory category = categoryRepository
            .findByIdAndSectionStorefrontOrganizationId(id, organizationId)
            .orElseThrow(() -> notFound("la categoría", id));
        categoryRepository.delete(category);
    }

    // ---- items ----

    @Transactional
    public MenuResponse.Item createItem(UUID categoryId, MenuItemRequest request, UUID organizationId) {
        MenuCategory category = categoryRepository
            .findByIdAndSectionStorefrontOrganizationId(categoryId, organizationId)
            .orElseThrow(() -> notFound("la categoría", categoryId));
        List<MenuOptionGroupRequest> groups = request.optionGroups() == null ? List.of() : request.optionGroups();
        validateGroups(groups);

        MenuItem item = new MenuItem();
        item.setCategory(category);
        item.setName(request.name().trim());
        item.setDescription(blankToNull(request.description()));
        item.setPrice(request.price());
        item.setAvailable(request.available() == null || request.available());
        item.setPosition(request.position() != null ? request.position() : itemRepository.countByCategoryId(categoryId));
        MenuItem saved = itemRepository.save(item);
        saveGroups(saved, groups);
        return itemResponse(saved);
    }

    @Transactional
    public MenuResponse.Item updateItem(UUID id, MenuItemRequest request, UUID organizationId) {
        // Locked: a double-clicked Save must not make two edits both create the same new group or option.
        MenuItem item = itemRepository
            .findByIdAndOrganizationIdForUpdate(id, organizationId)
            .orElseThrow(() -> notFound("el plato", id));
        if (request.optionGroups() != null) {
            validateGroups(request.optionGroups());
        }

        item.setName(request.name().trim());
        item.setDescription(blankToNull(request.description()));
        item.setPrice(request.price());
        if (request.available() != null) {
            item.setAvailable(request.available());
        }
        if (request.position() != null) {
            item.setPosition(request.position());
        }
        MenuItem saved = itemRepository.save(item);
        if (request.optionGroups() != null) {
            syncGroups(saved, request.optionGroups());
        }
        return itemResponse(saved);
    }

    /** Sells a dish out or puts it back, touching nothing else about it. */
    @Transactional
    public MenuResponse.Item setItemAvailability(UUID id, boolean available, UUID organizationId) {
        MenuItem item = itemRepository
            .findByIdAndCategorySectionStorefrontOrganizationId(id, organizationId)
            .orElseThrow(() -> notFound("el plato", id));
        item.setAvailable(available);
        return itemResponse(itemRepository.save(item));
    }

    /** Same for a single option ("Provoleta" ran out), which keeps every id of the dish's groups stable. */
    @Transactional
    public MenuResponse.Option setOptionAvailability(UUID id, boolean available, UUID organizationId) {
        MenuOption option = optionRepository
            .findByIdAndGroupItemCategorySectionStorefrontOrganizationId(id, organizationId)
            .orElseThrow(() -> notFound("la opción", id));
        option.setAvailable(available);
        MenuOption saved = optionRepository.save(option);
        return new MenuResponse.Option(saved.getId(), saved.getName(), saved.getPriceDelta(), saved.isAvailable(), saved.getPosition());
    }

    @Transactional
    public void deleteItem(UUID id, UUID organizationId) {
        MenuItem item = itemRepository
            .findByIdAndCategorySectionStorefrontOrganizationId(id, organizationId)
            .orElseThrow(() -> notFound("el plato", id));
        itemRepository.delete(item);
    }

    // ---- reordering ----

    /** Sets the order of a storefront's sections to the given ids; see {@link #applyOrder}. */
    @Transactional
    public void reorderSections(UUID storefrontId, MenuOrderRequest request, UUID organizationId) {
        requireStorefront(storefrontId, organizationId);
        applyOrder(sectionRepository.findByStorefrontIdOrderByPositionAscIdAsc(storefrontId), request.ids(), MenuSection::getId, MenuSection::setPosition);
    }

    @Transactional
    public void reorderCategories(UUID sectionId, MenuOrderRequest request, UUID organizationId) {
        sectionRepository.findByIdAndStorefrontOrganizationId(sectionId, organizationId).orElseThrow(() -> notFound("la sección", sectionId));
        applyOrder(categoryRepository.findBySectionIdOrderByPositionAscIdAsc(sectionId), request.ids(), MenuCategory::getId, MenuCategory::setPosition);
    }

    @Transactional
    public void reorderItems(UUID categoryId, MenuOrderRequest request, UUID organizationId) {
        categoryRepository.findByIdAndSectionStorefrontOrganizationId(categoryId, organizationId).orElseThrow(() -> notFound("la categoría", categoryId));
        applyOrder(itemRepository.findByCategoryIdOrderByPositionAscIdAsc(categoryId), request.ids(), MenuItem::getId, MenuItem::setPosition);
    }

    /**
     * The ids must be exactly the current siblings, each once. A partial or foreign list is refused
     * rather than half-applied: a stale screen (someone added or removed an entry meanwhile) gets a
     * 409 and reloads instead of silently scrambling the order.
     */
    private static <T> void applyOrder(List<T> siblings, List<UUID> ids, Function<T, UUID> idOf, BiConsumer<T, Integer> setPosition) {
        Set<UUID> requested = new HashSet<>(ids);
        if (requested.size() != ids.size()) {
            throw new BadRequestException("Duplicate ids in the requested order.", "El orden tiene elementos repetidos.");
        }
        Map<UUID, T> byId = siblings.stream().collect(Collectors.toMap(idOf, Function.identity()));
        if (!byId.keySet().equals(requested)) {
            throw new ConflictException(
                "The requested order does not list exactly the current entries.",
                "El menú cambió mientras lo ordenabas. Recargalo e intentá de nuevo."
            );
        }
        for (int position = 0; position < ids.size(); position++) {
            setPosition.accept(byId.get(ids.get(position)), position);
        }
    }

    // ---- copy ----

    /**
     * Deep-copies the source storefront's menu into the target, which must still be empty so a copy
     * never silently merges with or overwrites work already done. Both must belong to the caller's
     * organization. The copy shares nothing with the original: edit either freely.
     */
    @Transactional
    public MenuResponse copy(UUID targetStorefrontId, UUID sourceStorefrontId, UUID organizationId) {
        if (targetStorefrontId.equals(sourceStorefrontId)) {
            throw new BadRequestException("Cannot copy a menu onto itself.", "Elegí otra sucursal como origen de la copia.");
        }
        Storefront target = requireStorefront(targetStorefrontId, organizationId);
        requireStorefront(sourceStorefrontId, organizationId);
        if (sectionRepository.countByStorefrontId(targetStorefrontId) > 0) {
            throw new ConflictException(
                "Storefront " + targetStorefrontId + " already has a menu.",
                "Esta sucursal ya tiene un menú. Eliminá sus secciones antes de copiar otro."
            );
        }

        Tree source = loadTree(sourceStorefrontId);
        for (MenuSection section : source.sections) {
            MenuSection sectionCopy = new MenuSection();
            sectionCopy.setStorefront(target);
            sectionCopy.setName(section.getName());
            sectionCopy.setPosition(section.getPosition());
            sectionRepository.save(sectionCopy);
            for (MenuCategory category : source.categoriesBySection.getOrDefault(section.getId(), List.of())) {
                MenuCategory categoryCopy = new MenuCategory();
                categoryCopy.setSection(sectionCopy);
                categoryCopy.setName(category.getName());
                categoryCopy.setPosition(category.getPosition());
                categoryRepository.save(categoryCopy);
                for (MenuItem item : source.itemsByCategory.getOrDefault(category.getId(), List.of())) {
                    MenuItem itemCopy = new MenuItem();
                    itemCopy.setCategory(categoryCopy);
                    itemCopy.setName(item.getName());
                    itemCopy.setDescription(item.getDescription());
                    itemCopy.setPrice(item.getPrice());
                    itemCopy.setAvailable(item.isAvailable());
                    itemCopy.setPosition(item.getPosition());
                    itemRepository.save(itemCopy);
                    for (MenuOptionGroup group : source.groupsByItem.getOrDefault(item.getId(), List.of())) {
                        MenuOptionGroup groupCopy = new MenuOptionGroup();
                        groupCopy.setItem(itemCopy);
                        groupCopy.setName(group.getName());
                        groupCopy.setMinSelect(group.getMinSelect());
                        groupCopy.setMaxSelect(group.getMaxSelect());
                        groupCopy.setPosition(group.getPosition());
                        groupRepository.save(groupCopy);
                        for (MenuOption option : source.optionsByGroup.getOrDefault(group.getId(), List.of())) {
                            MenuOption optionCopy = new MenuOption();
                            optionCopy.setGroup(groupCopy);
                            optionCopy.setName(option.getName());
                            optionCopy.setPriceDelta(option.getPriceDelta());
                            optionCopy.setAvailable(option.isAvailable());
                            optionCopy.setPosition(option.getPosition());
                            optionRepository.save(optionCopy);
                        }
                    }
                }
            }
        }
        return buildTree(targetStorefrontId, false);
    }

    // ---- helpers ----

    private Storefront requireStorefront(UUID storefrontId, UUID organizationId) {
        return storefrontRepository.findByIdAndOrganizationId(storefrontId, organizationId).orElseThrow(() -> storefrontNotFound(storefrontId));
    }

    private static NotFoundException storefrontNotFound(UUID id) {
        return new NotFoundException("No se pudo encontrar el local con ID " + id + ".", "No se pudo encontrar la sucursal seleccionada.");
    }

    private static NotFoundException notFound(String what, UUID id) {
        return new NotFoundException("Menu entry not found: " + id, "No pudimos encontrar " + what + " seleccionado/a.");
    }

    /** Each group needs at least one option and a pick range the options can actually satisfy. */
    private static void validateGroups(List<MenuOptionGroupRequest> groups) {
        for (MenuOptionGroupRequest group : groups) {
            int size = group.options().size();
            if (group.maxSelect() < 1 || group.minSelect() > group.maxSelect() || group.maxSelect() > size) {
                throw new BadRequestException(
                    "Option group '" + group.name() + "' has an impossible selection range " + group.minSelect() + ".." + group.maxSelect() + " for " + size + " options.",
                    "El grupo \"" + group.name() + "\" tiene un rango de selección inválido: el mínimo no puede superar al máximo, y el máximo no puede superar la cantidad de opciones."
                );
            }
        }
    }

    /**
     * Brings an item's groups and options in line with the request without recreating the ones that
     * stay: ids are what carts and orders refer to, so an edit must not change them. Explicit ids are
     * claimed first, then the remaining requests are matched to unclaimed rows by name.
     */
    private void syncGroups(MenuItem item, List<MenuOptionGroupRequest> requested) {
        List<MenuOptionGroup> existing = groupRepository.findOfItem(item.getId());
        Map<UUID, List<MenuOption>> optionsByGroup = optionRepository.findOfItem(item.getId()).stream().collect(Collectors.groupingBy(o -> o.getGroup().getId()));
        Map<MenuOptionGroupRequest, MenuOptionGroup> matched = match(requested, existing, MenuOptionGroupRequest::id, MenuOptionGroup::getId, MenuOptionGroupRequest::name, MenuOptionGroup::getName, "el grupo de opciones");

        Set<UUID> kept = new HashSet<>();
        for (int g = 0; g < requested.size(); g++) {
            MenuOptionGroupRequest groupRequest = requested.get(g);
            MenuOptionGroup group = matched.get(groupRequest);
            if (group == null) {
                group = new MenuOptionGroup();
                group.setItem(item);
            }
            group.setName(groupRequest.name().trim());
            group.setMinSelect(groupRequest.minSelect());
            group.setMaxSelect(groupRequest.maxSelect());
            group.setPosition(g);
            group = groupRepository.save(group);
            kept.add(group.getId());
            syncOptions(group, groupRequest.options(), optionsByGroup.getOrDefault(group.getId(), List.of()));
        }
        for (MenuOptionGroup group : existing) {
            if (!kept.contains(group.getId())) {
                optionRepository.deleteAll(optionsByGroup.getOrDefault(group.getId(), List.of()));
                groupRepository.delete(group);
            }
        }
    }

    private void syncOptions(MenuOptionGroup group, List<MenuOptionRequest> requested, List<MenuOption> existing) {
        Map<MenuOptionRequest, MenuOption> matched = match(requested, existing, MenuOptionRequest::id, MenuOption::getId, MenuOptionRequest::name, MenuOption::getName, "la opción");
        Set<UUID> kept = new HashSet<>();
        for (int o = 0; o < requested.size(); o++) {
            MenuOptionRequest optionRequest = requested.get(o);
            MenuOption option = matched.get(optionRequest);
            if (option == null) {
                option = new MenuOption();
                option.setGroup(group);
            }
            option.setName(optionRequest.name().trim());
            option.setPriceDelta(optionRequest.priceDelta() != null ? optionRequest.priceDelta() : BigDecimal.ZERO);
            // An edit that does not mention availability leaves a sold-out option sold out.
            if (optionRequest.available() != null) {
                option.setAvailable(optionRequest.available());
            }
            option.setPosition(o);
            kept.add(optionRepository.save(option).getId());
        }
        optionRepository.deleteAll(existing.stream().filter(option -> !kept.contains(option.getId())).toList());
    }

    /**
     * Pairs each request with an existing row. A request carrying an id must name a row of this parent
     * (and each row can be named once); the rest take the first unclaimed row with the same name,
     * ignoring case and surrounding spaces. Requests are compared by identity, since two equal
     * requests are still two entries.
     */
    private static <R, E> Map<R, E> match(
        List<R> requests,
        List<E> existing,
        Function<R, UUID> requestId,
        Function<E, UUID> rowId,
        Function<R, String> requestName,
        Function<E, String> rowName,
        String what
    ) {
        Map<R, E> result = new IdentityHashMap<>();
        Map<UUID, E> byId = existing.stream().collect(Collectors.toMap(rowId, Function.identity()));
        Set<UUID> claimed = new HashSet<>();
        for (R request : requests) {
            UUID id = requestId.apply(request);
            if (id == null) {
                continue;
            }
            E row = byId.get(id);
            if (row == null || !claimed.add(id)) {
                throw new BadRequestException(
                    "Unknown or repeated id " + id + " for " + what + ".",
                    "No pudimos identificar " + what + " que querés editar. Actualizá el menú y probá de nuevo."
                );
            }
            result.put(request, row);
        }
        for (R request : requests) {
            if (requestId.apply(request) != null) {
                continue;
            }
            String name = requestName.apply(request).trim();
            for (E row : existing) {
                if (!claimed.contains(rowId.apply(row)) && rowName.apply(row).trim().equalsIgnoreCase(name)) {
                    claimed.add(rowId.apply(row));
                    result.put(request, row);
                    break;
                }
            }
        }
        return result;
    }

    private void saveGroups(MenuItem item, List<MenuOptionGroupRequest> groups) {
        for (int g = 0; g < groups.size(); g++) {
            MenuOptionGroupRequest groupRequest = groups.get(g);
            MenuOptionGroup group = new MenuOptionGroup();
            group.setItem(item);
            group.setName(groupRequest.name().trim());
            group.setMinSelect(groupRequest.minSelect());
            group.setMaxSelect(groupRequest.maxSelect());
            group.setPosition(g);
            groupRepository.save(group);
            List<MenuOptionRequest> options = groupRequest.options();
            for (int o = 0; o < options.size(); o++) {
                MenuOptionRequest optionRequest = options.get(o);
                MenuOption option = new MenuOption();
                option.setGroup(group);
                option.setName(optionRequest.name().trim());
                option.setPriceDelta(optionRequest.priceDelta() != null ? optionRequest.priceDelta() : BigDecimal.ZERO);
                option.setAvailable(optionRequest.available() == null || optionRequest.available());
                option.setPosition(o);
                optionRepository.save(option);
            }
        }
    }

    /** One item with its groups, for the create/update responses. */
    private MenuResponse.Item itemResponse(MenuItem item) {
        Map<UUID, List<MenuOption>> optionsByGroup = optionRepository.findOfItem(item.getId()).stream().collect(Collectors.groupingBy(o -> o.getGroup().getId()));
        List<MenuResponse.OptionGroup> groups = groupRepository
            .findOfItem(item.getId())
            .stream()
            .map(group -> groupResponse(group, optionsByGroup.getOrDefault(group.getId(), List.of()), false))
            .toList();
        return itemResponse(item, groups);
    }

    private static MenuResponse.Item itemResponse(MenuItem item, List<MenuResponse.OptionGroup> groups) {
        return new MenuResponse.Item(item.getId(), item.getName(), item.getDescription(), item.getPrice(), item.isAvailable(), item.getPosition(), groups);
    }

    private static MenuResponse.OptionGroup groupResponse(MenuOptionGroup group, List<MenuOption> options, boolean publicView) {
        List<MenuResponse.Option> mapped = options
            .stream()
            .filter(option -> !publicView || option.isAvailable())
            .map(option -> new MenuResponse.Option(option.getId(), option.getName(), option.getPriceDelta(), option.isAvailable(), option.getPosition()))
            .toList();
        return new MenuResponse.OptionGroup(group.getId(), group.getName(), group.getMinSelect(), group.getMaxSelect(), group.getPosition(), mapped);
    }

    /** A storefront's menu rows, loaded level by level (five queries) and indexed by parent id. */
    private record Tree(
        List<MenuSection> sections,
        Map<UUID, List<MenuCategory>> categoriesBySection,
        Map<UUID, List<MenuItem>> itemsByCategory,
        Map<UUID, List<MenuOptionGroup>> groupsByItem,
        Map<UUID, List<MenuOption>> optionsByGroup
    ) {}

    private Tree loadTree(UUID storefrontId) {
        return new Tree(
            sectionRepository.findByStorefrontIdOrderByPositionAscIdAsc(storefrontId),
            categoryRepository.findAllOfStorefront(storefrontId).stream().collect(Collectors.groupingBy(c -> c.getSection().getId())),
            itemRepository.findAllOfStorefront(storefrontId).stream().collect(Collectors.groupingBy(i -> i.getCategory().getId())),
            groupRepository.findAllOfStorefront(storefrontId).stream().collect(Collectors.groupingBy(g -> g.getItem().getId())),
            optionRepository.findAllOfStorefront(storefrontId).stream().collect(Collectors.groupingBy(o -> o.getGroup().getId()))
        );
    }

    private MenuResponse buildTree(UUID storefrontId, boolean publicView) {
        Tree tree = loadTree(storefrontId);
        List<MenuResponse.Section> sections = tree.sections
            .stream()
            .map(section -> toSection(section, tree, publicView))
            .filter(section -> !publicView || !section.categories().isEmpty())
            .toList();
        return new MenuResponse(storefrontId, sections);
    }

    private static MenuResponse.Section toSection(MenuSection section, Tree tree, boolean publicView) {
        List<MenuResponse.Category> categories = tree.categoriesBySection
            .getOrDefault(section.getId(), List.of())
            .stream()
            .map(category -> toCategory(category, tree, publicView))
            .filter(category -> !publicView || !category.items().isEmpty())
            .toList();
        return new MenuResponse.Section(section.getId(), section.getName(), section.getPosition(), categories);
    }

    private static MenuResponse.Category toCategory(MenuCategory category, Tree tree, boolean publicView) {
        List<MenuResponse.Item> items = tree.itemsByCategory
            .getOrDefault(category.getId(), List.of())
            .stream()
            .filter(item -> !publicView || item.isAvailable())
            .map(item -> mapItem(item, tree, publicView))
            .filter(Objects::nonNull)
            .toList();
        return new MenuResponse.Category(category.getId(), category.getName(), category.getPosition(), items);
    }

    /**
     * In the public view a group with no available option is dropped, unless it is required
     * ({@code minSelect > 0}): then the dish cannot be ordered as configured, so it is hidden whole (null).
     */
    private static MenuResponse.Item mapItem(MenuItem item, Tree tree, boolean publicView) {
        List<MenuResponse.OptionGroup> groups = new ArrayList<>();
        for (MenuOptionGroup group : tree.groupsByItem.getOrDefault(item.getId(), List.of())) {
            MenuResponse.OptionGroup mapped = groupResponse(group, tree.optionsByGroup.getOrDefault(group.getId(), List.of()), publicView);
            if (publicView && mapped.options().isEmpty()) {
                if (group.getMinSelect() > 0) {
                    return null;
                }
                continue;
            }
            groups.add(mapped);
        }
        return itemResponse(item, groups);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
