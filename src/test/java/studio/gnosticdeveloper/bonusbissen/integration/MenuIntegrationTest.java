package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuAvailabilityRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuCategoryRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuCopyRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuItemRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOrderRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionGroupRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuSectionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.MenuResponse;
import studio.gnosticdeveloper.bonusbissen.entity.Organization;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;

class MenuIntegrationTest extends AbstractIntegrationTest {

    private Storefront newStorefront(Organization organization, String name) {
        Storefront storefront = new Storefront();
        storefront.setOrganization(organization);
        storefront.setName(name);
        storefront.setAddress("1 Menu St");
        return storefrontRepository.save(storefront);
    }

    private Organization newOrganization(String name) {
        Organization organization = new Organization();
        organization.setName(name);
        return organizationRepository.save(organization);
    }

    private static MenuOptionGroupRequest sizeGroup() {
        return new MenuOptionGroupRequest(
            "Tamaño",
            1,
            1,
            List.of(new MenuOptionRequest("Chica", BigDecimal.ZERO, null), new MenuOptionRequest("Grande", new BigDecimal("500.00"), null))
        );
    }

    private static MenuItemRequest dish(String name, String price, List<MenuOptionGroupRequest> groups) {
        return new MenuItemRequest(name, "Rica " + name, new BigDecimal(price), null, null, groups);
    }

    private <T> ResponseEntity<T> send(String token, HttpMethod method, String path, Object body, Class<T> type) {
        return restTemplate.exchange(baseUrl() + path, method, body == null ? authed(token) : authed(token, body), type);
    }

    private MenuResponse.Section addSection(String token, Storefront storefront, String name) {
        ResponseEntity<MenuResponse.Section> response = send(token, HttpMethod.POST, "/storefronts/" + storefront.getId() + "/menu/sections", new MenuSectionRequest(name, null), MenuResponse.Section.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private MenuResponse.Category addCategory(String token, UUID sectionId, String name) {
        ResponseEntity<MenuResponse.Category> response = send(token, HttpMethod.POST, "/menu/sections/" + sectionId + "/categories", new MenuCategoryRequest(name, null), MenuResponse.Category.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private MenuResponse.Item addItem(String token, UUID categoryId, MenuItemRequest request) {
        ResponseEntity<MenuResponse.Item> response = send(token, HttpMethod.POST, "/menu/categories/" + categoryId + "/items", request, MenuResponse.Item.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private MenuResponse adminMenu(String token, Storefront storefront) {
        return send(token, HttpMethod.GET, "/storefronts/" + storefront.getId() + "/menu", null, MenuResponse.class).getBody();
    }

    private MenuResponse publicMenu(Storefront storefront) {
        return restTemplate.getForEntity(baseUrl() + "/discover/" + storefront.getId() + "/menu", MenuResponse.class).getBody();
    }

    @Test
    void adminBuildsAMenuAndTheOrderIsKept() {
        createEmployee("menu-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Build");

        MenuResponse.Section food = addSection(admin, storefront, "Comidas");
        MenuResponse.Section drinks = addSection(admin, storefront, "Bebidas");
        MenuResponse.Category pizzas = addCategory(admin, food.id(), "Pizzas");
        MenuResponse.Item pizza = addItem(admin, pizzas.id(), dish("Muzzarella", "8500.50", List.of(sizeGroup())));

        assertThat(pizza.price()).isEqualByComparingTo("8500.50");
        assertThat(pizza.optionGroups()).hasSize(1);
        assertThat(pizza.optionGroups().get(0).options()).extracting(MenuResponse.Option::name).containsExactly("Chica", "Grande");
        assertThat(pizza.optionGroups().get(0).options().get(1).priceDelta()).isEqualByComparingTo("500.00");

        MenuResponse menu = adminMenu(admin, storefront);
        assertThat(menu.sections()).extracting(MenuResponse.Section::name).containsExactly("Comidas", "Bebidas");
        assertThat(drinks.position()).isEqualTo(1);
        assertThat(menu.sections().get(0).categories().get(0).items().get(0).name()).isEqualTo("Muzzarella");
    }

    @Test
    void publicMenuHidesSoldOutDishesAndOptionsAndEmptyBranches() {
        createEmployee("menu-pub-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-pub-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Public");

        MenuResponse.Section food = addSection(admin, storefront, "Comidas");
        MenuResponse.Section emptyAfterFilter = addSection(admin, storefront, "Postres");
        MenuResponse.Category mains = addCategory(admin, food.id(), "Platos");
        MenuResponse.Category sweets = addCategory(admin, emptyAfterFilter.id(), "Helados");
        addItem(admin, mains.id(), dish("Milanesa", "9000", List.of(new MenuOptionGroupRequest(
            "Guarnición", 0, 2, List.of(new MenuOptionRequest("Papas", null, null), new MenuOptionRequest("Puré", null, false))))));
        addItem(admin, mains.id(), new MenuItemRequest("Agotado", null, new BigDecimal("1"), false, null, null));
        addItem(admin, mains.id(), dish("Sin stock de salsa", "100", List.of(new MenuOptionGroupRequest(
            "Salsa", 1, 1, List.of(new MenuOptionRequest("Única", null, false))))));
        addItem(admin, sweets.id(), new MenuItemRequest("Helado agotado", null, new BigDecimal("1"), false, null, null));

        MenuResponse menu = publicMenu(storefront);

        assertThat(menu.sections()).extracting(MenuResponse.Section::name).containsExactly("Comidas");
        List<MenuResponse.Item> items = menu.sections().get(0).categories().get(0).items();
        assertThat(items).extracting(MenuResponse.Item::name).containsExactly("Milanesa");
        assertThat(items.get(0).optionGroups().get(0).options()).extracting(MenuResponse.Option::name).containsExactly("Papas");

        MenuResponse full = adminMenu(admin, storefront);
        assertThat(full.sections()).hasSize(2);
        assertThat(full.sections().get(0).categories().get(0).items()).hasSize(3);
    }

    @Test
    void publicMenuOfAnUnknownOrInactiveStorefrontIs404() {
        Storefront inactive = newStorefront(defaultOrganization(), "Menu Inactive");
        inactive.setActive(false);
        storefrontRepository.save(inactive);

        assertThat(restTemplate.getForEntity(baseUrl() + "/discover/" + inactive.getId() + "/menu", String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(restTemplate.getForEntity(baseUrl() + "/discover/" + UUID.randomUUID() + "/menu", String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void impossibleOptionGroupRangesAreRejected() {
        createEmployee("menu-valid-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-valid-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Validation");
        MenuResponse.Category category = addCategory(admin, addSection(admin, storefront, "S").id(), "C");
        List<MenuOptionRequest> two = List.of(new MenuOptionRequest("a", null, null), new MenuOptionRequest("b", null, null));

        List<MenuOptionGroupRequest> bad = List.of(
            new MenuOptionGroupRequest("min above max", 2, 1, two),
            new MenuOptionGroupRequest("max above options", 1, 3, two),
            new MenuOptionGroupRequest("max zero", 0, 0, two),
            new MenuOptionGroupRequest("no options", 0, 1, List.of())
        );
        for (MenuOptionGroupRequest group : bad) {
            ResponseEntity<String> response = send(admin, HttpMethod.POST, "/menu/categories/" + category.id() + "/items", dish("X", "1", List.of(group)), String.class);
            assertThat(response.getStatusCode()).as(group.name()).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        ResponseEntity<String> negativePrice = send(admin, HttpMethod.POST, "/menu/categories/" + category.id() + "/items", dish("X", "-1", null), String.class);
        assertThat(negativePrice.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(adminMenu(admin, storefront).sections().get(0).categories().get(0).items()).isEmpty();
    }

    @Test
    void updatingAnItemReplacesItsGroupsOnlyWhenTheyAreSent() {
        createEmployee("menu-upd-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-upd-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Update");
        MenuResponse.Category category = addCategory(admin, addSection(admin, storefront, "S").id(), "C");
        MenuResponse.Item item = addItem(admin, category.id(), dish("Empanada", "1000", List.of(sizeGroup())));

        MenuItemRequest renamedKeepingGroups = new MenuItemRequest("Empanada de carne", "Jugosa", new BigDecimal("1200"), false, null, null);
        MenuResponse.Item kept = send(admin, HttpMethod.PUT, "/menu/items/" + item.id(), renamedKeepingGroups, MenuResponse.Item.class).getBody();
        assertThat(kept.name()).isEqualTo("Empanada de carne");
        assertThat(kept.available()).isFalse();
        assertThat(kept.optionGroups()).hasSize(1);

        MenuOptionGroupRequest extras = new MenuOptionGroupRequest("Extras", 0, 1, List.of(new MenuOptionRequest("Queso", new BigDecimal("200"), null)));
        MenuResponse.Item replaced = send(admin, HttpMethod.PUT, "/menu/items/" + item.id(), dish("Empanada de carne", "1200", List.of(extras)), MenuResponse.Item.class).getBody();
        assertThat(replaced.optionGroups()).extracting(MenuResponse.OptionGroup::name).containsExactly("Extras");

        MenuResponse.Item cleared = send(admin, HttpMethod.PUT, "/menu/items/" + item.id(), dish("Empanada de carne", "1200", List.of()), MenuResponse.Item.class).getBody();
        assertThat(cleared.optionGroups()).isEmpty();
    }

    @Test
    void editingAnItemKeepsTheIdsOfTheGroupsAndOptionsItStillHas() {
        createEmployee("menu-ids-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-ids-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Ids");
        MenuResponse.Category category = addCategory(admin, addSection(admin, storefront, "S").id(), "C");
        MenuOptionGroupRequest extras = new MenuOptionGroupRequest(
            "Extras", 0, 2, List.of(new MenuOptionRequest("Queso", new BigDecimal("200"), null), new MenuOptionRequest("Panceta", new BigDecimal("300"), false))
        );
        MenuResponse.Item item = addItem(admin, category.id(), dish("Hamburguesa", "5000", List.of(sizeGroup(), extras)));
        String url = "/menu/items/" + item.id();
        MenuResponse.OptionGroup size = group(item, "Tamaño");
        MenuResponse.OptionGroup extrasBefore = group(item, "Extras");

        // The dashboard sends no ids: same names, a new price, a new option, groups swapped.
        MenuOptionGroupRequest sizeAgain = new MenuOptionGroupRequest(
            "tamaño", 1, 1, List.of(new MenuOptionRequest("Chica", BigDecimal.ZERO, null), new MenuOptionRequest("Grande", new BigDecimal("700"), null), new MenuOptionRequest("Familiar", new BigDecimal("1500"), null))
        );
        MenuOptionGroupRequest extrasAgain = new MenuOptionGroupRequest(
            "Extras", 0, 2, List.of(new MenuOptionRequest("Queso", new BigDecimal("250"), null), new MenuOptionRequest("Panceta", new BigDecimal("300"), null))
        );
        MenuResponse.Item edited = send(admin, HttpMethod.PUT, url, dish("Hamburguesa", "5500", List.of(extrasAgain, sizeAgain)), MenuResponse.Item.class).getBody();

        assertThat(edited.optionGroups()).extracting(MenuResponse.OptionGroup::id).containsExactly(extrasBefore.id(), size.id());
        MenuResponse.OptionGroup sizeEdited = group(edited, "Tamaño");
        assertThat(sizeEdited.options()).extracting(MenuResponse.Option::name).containsExactly("Chica", "Grande", "Familiar");
        assertThat(sizeEdited.options().subList(0, 2)).extracting(MenuResponse.Option::id).containsExactlyElementsOf(size.options().stream().map(MenuResponse.Option::id).toList());
        assertThat(sizeEdited.options().get(1).priceDelta()).isEqualByComparingTo("700");
        assertThat(size.options()).extracting(MenuResponse.Option::id).doesNotContain(sizeEdited.options().get(2).id());
        // "Panceta" was sold out and the edit did not mention availability, so it stays sold out.
        assertThat(group(edited, "Extras").options().get(1).available()).isFalse();
        assertThat(group(edited, "Extras").options().get(1).id()).isEqualTo(extrasBefore.options().get(1).id());

        // An explicit id survives a rename; dropping a group and an option removes only those.
        MenuOptionGroupRequest renamed = new MenuOptionGroupRequest(
            size.id(), "Porción", 1, 1, List.of(new MenuOptionRequest(size.options().get(1).id(), "Enorme", new BigDecimal("700"), null))
        );
        MenuResponse.Item trimmed = send(admin, HttpMethod.PUT, url, dish("Hamburguesa", "5500", List.of(renamed)), MenuResponse.Item.class).getBody();
        assertThat(trimmed.optionGroups()).hasSize(1);
        assertThat(trimmed.optionGroups().get(0).id()).isEqualTo(size.id());
        assertThat(trimmed.optionGroups().get(0).name()).isEqualTo("Porción");
        assertThat(trimmed.optionGroups().get(0).options()).extracting(MenuResponse.Option::id).containsExactly(size.options().get(1).id());

        // Ids that do not belong to this item, or repeat, are rejected and change nothing.
        MenuResponse.Item other = addItem(admin, category.id(), dish("Otra", "1", List.of(sizeGroup())));
        MenuOptionGroupRequest foreign = new MenuOptionGroupRequest(other.optionGroups().get(0).id(), "Porción", 1, 1, List.of(new MenuOptionRequest("Enorme", null, null)));
        assertThat(send(admin, HttpMethod.PUT, url, dish("Hamburguesa", "5500", List.of(foreign)), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        MenuOptionGroupRequest twice = new MenuOptionGroupRequest(size.id(), "Porción", 1, 1, List.of(new MenuOptionRequest("Enorme", null, null)));
        assertThat(send(admin, HttpMethod.PUT, url, dish("Hamburguesa", "5500", List.of(twice, twice)), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        MenuOptionGroupRequest badOption = new MenuOptionGroupRequest(size.id(), "Porción", 1, 1, List.of(new MenuOptionRequest(other.optionGroups().get(0).options().get(0).id(), "Enorme", null, null)));
        assertThat(send(admin, HttpMethod.PUT, url, dish("Hamburguesa", "5500", List.of(badOption)), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        MenuResponse.Item unchanged = adminMenu(admin, storefront).sections().get(0).categories().get(0).items().stream().filter(i -> i.id().equals(item.id())).findFirst().orElseThrow();
        assertThat(unchanged.optionGroups().get(0).options()).extracting(MenuResponse.Option::id).containsExactly(size.options().get(1).id());
    }

    private static MenuResponse.OptionGroup group(MenuResponse.Item item, String name) {
        return item.optionGroups().stream().filter(group -> group.name().equalsIgnoreCase(name)).findFirst().orElseThrow();
    }

    @Test
    void deletingASectionTakesItsWholeTreeWithIt() {
        createEmployee("menu-del-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-del-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Delete");
        MenuResponse.Section section = addSection(admin, storefront, "S");
        MenuResponse.Category category = addCategory(admin, section.id(), "C");
        MenuResponse.Item item = addItem(admin, category.id(), dish("D", "1", List.of(sizeGroup())));

        assertThat(send(admin, HttpMethod.DELETE, "/menu/sections/" + section.id(), null, Void.class).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(adminMenu(admin, storefront).sections()).isEmpty();
        assertThat(send(admin, HttpMethod.PUT, "/menu/items/" + item.id(), dish("D", "1", null), String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void cashiersCanReadTheMenuButNotChangeIt() {
        createEmployee("menu-role-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        createEmployee("menu-role-cashier", TEST_USER_PASSWORD, StaffRole.CASHIER);
        String admin = loginEmployee("menu-role-admin", TEST_USER_PASSWORD);
        String cashier = loginEmployee("menu-role-cashier", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Roles");
        MenuResponse.Section section = addSection(admin, storefront, "S");

        assertThat(send(cashier, HttpMethod.GET, "/storefronts/" + storefront.getId() + "/menu", null, String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(send(cashier, HttpMethod.POST, "/storefronts/" + storefront.getId() + "/menu/sections", new MenuSectionRequest("Nope", null), String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(send(cashier, HttpMethod.DELETE, "/menu/sections/" + section.id(), null, String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void anotherOrganizationsAdminCannotReadOrTouchTheMenu() {
        Organization other = newOrganization("Menu Other Org");
        Storefront otherStorefront = newStorefront(other, "Other Org Storefront");
        createEmployee("menu-other-admin", TEST_USER_PASSWORD, StaffRole.ADMIN, other, otherStorefront);
        String victim = loginEmployee("menu-other-admin", TEST_USER_PASSWORD, other.getId());
        MenuResponse.Section section = addSection(victim, otherStorefront, "Privada");
        MenuResponse.Category category = addCategory(victim, section.id(), "C");
        MenuResponse.Item item = addItem(victim, category.id(), dish("Secreto", "1", null));

        createEmployee("menu-attacker-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String attacker = loginEmployee("menu-attacker-admin", TEST_USER_PASSWORD);
        Storefront own = newStorefront(defaultOrganization(), "Menu Attacker Own");

        String foreign = otherStorefront.getId().toString();
        List<ResponseEntity<String>> attempts = List.of(
            send(attacker, HttpMethod.GET, "/storefronts/" + foreign + "/menu", null, String.class),
            send(attacker, HttpMethod.POST, "/storefronts/" + foreign + "/menu/sections", new MenuSectionRequest("Inyectada", null), String.class),
            send(attacker, HttpMethod.PUT, "/menu/sections/" + section.id(), new MenuSectionRequest("Pisada", null), String.class),
            send(attacker, HttpMethod.DELETE, "/menu/sections/" + section.id(), null, String.class),
            send(attacker, HttpMethod.POST, "/menu/sections/" + section.id() + "/categories", new MenuCategoryRequest("Inyectada", null), String.class),
            send(attacker, HttpMethod.PUT, "/menu/categories/" + category.id(), new MenuCategoryRequest("Pisada", null), String.class),
            send(attacker, HttpMethod.DELETE, "/menu/categories/" + category.id(), null, String.class),
            send(attacker, HttpMethod.POST, "/menu/categories/" + category.id() + "/items", dish("Inyectado", "1", null), String.class),
            send(attacker, HttpMethod.PUT, "/menu/items/" + item.id(), dish("Pisado", "1", null), String.class),
            send(attacker, HttpMethod.DELETE, "/menu/items/" + item.id(), null, String.class),
            send(attacker, HttpMethod.POST, "/storefronts/" + own.getId() + "/menu/copy", new MenuCopyRequest(otherStorefront.getId()), String.class),
            send(attacker, HttpMethod.POST, "/storefronts/" + foreign + "/menu/copy", new MenuCopyRequest(own.getId()), String.class)
        );

        assertThat(attempts).allSatisfy(response -> assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        MenuResponse untouched = adminMenu(victim, otherStorefront);
        assertThat(untouched.sections()).extracting(MenuResponse.Section::name).containsExactly("Privada");
        assertThat(untouched.sections().get(0).categories()).extracting(MenuResponse.Category::name).containsExactly("C");
        assertThat(untouched.sections().get(0).categories().get(0).items()).extracting(MenuResponse.Item::name).containsExactly("Secreto");
        assertThat(adminMenu(loginEmployee("menu-attacker-admin", TEST_USER_PASSWORD), own).sections()).isEmpty();
    }

    @Test
    void copyingDuplicatesTheMenuIndependentlyAndRefusesANonEmptyTarget() {
        createEmployee("menu-copy-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-copy-admin", TEST_USER_PASSWORD);
        Storefront source = newStorefront(defaultOrganization(), "Menu Copy Source");
        Storefront target = newStorefront(defaultOrganization(), "Menu Copy Target");
        MenuResponse.Category category = addCategory(admin, addSection(admin, source, "Comidas").id(), "Pizzas");
        addItem(admin, category.id(), dish("Muzzarella", "8500", List.of(sizeGroup())));

        ResponseEntity<MenuResponse> copied = send(admin, HttpMethod.POST, "/storefronts/" + target.getId() + "/menu/copy", new MenuCopyRequest(source.getId()), MenuResponse.class);

        assertThat(copied.getStatusCode()).isEqualTo(HttpStatus.OK);
        MenuResponse copy = adminMenu(admin, target);
        MenuResponse original = adminMenu(admin, source);
        MenuResponse.Item copiedItem = copy.sections().get(0).categories().get(0).items().get(0);
        MenuResponse.Item originalItem = original.sections().get(0).categories().get(0).items().get(0);
        assertThat(copiedItem.name()).isEqualTo("Muzzarella");
        assertThat(copiedItem.optionGroups().get(0).options()).extracting(MenuResponse.Option::name).containsExactly("Chica", "Grande");
        assertThat(copiedItem.id()).isNotEqualTo(originalItem.id());

        send(admin, HttpMethod.PUT, "/menu/items/" + copiedItem.id(), dish("Muzzarella de la sucursal", "9000", null), MenuResponse.Item.class);
        assertThat(adminMenu(admin, source).sections().get(0).categories().get(0).items().get(0).name()).isEqualTo("Muzzarella");

        assertThat(send(admin, HttpMethod.POST, "/storefronts/" + target.getId() + "/menu/copy", new MenuCopyRequest(source.getId()), String.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(send(admin, HttpMethod.POST, "/storefronts/" + source.getId() + "/menu/copy", new MenuCopyRequest(source.getId()), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    private static MenuOrderRequest order(UUID... ids) {
        return new MenuOrderRequest(List.of(ids));
    }

    @Test
    void dragAndDropReordersEachLevelAndPublicViewFollows() {
        createEmployee("menu-order-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-order-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Order");
        MenuResponse.Section a = addSection(admin, storefront, "A");
        MenuResponse.Section b = addSection(admin, storefront, "B");
        MenuResponse.Section c = addSection(admin, storefront, "C");
        MenuResponse.Category c1 = addCategory(admin, a.id(), "C1");
        MenuResponse.Category c2 = addCategory(admin, a.id(), "C2");
        MenuResponse.Item i1 = addItem(admin, c1.id(), dish("I1", "1", null));
        MenuResponse.Item i2 = addItem(admin, c1.id(), dish("I2", "1", null));
        MenuResponse.Item i3 = addItem(admin, c1.id(), dish("I3", "1", null));

        assertThat(send(admin, HttpMethod.PUT, "/storefronts/" + storefront.getId() + "/menu/sections/order", order(c.id(), a.id(), b.id()), Void.class).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(send(admin, HttpMethod.PUT, "/menu/sections/" + a.id() + "/categories/order", order(c2.id(), c1.id()), Void.class).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(send(admin, HttpMethod.PUT, "/menu/categories/" + c1.id() + "/items/order", order(i3.id(), i1.id(), i2.id()), Void.class).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        MenuResponse menu = adminMenu(admin, storefront);
        assertThat(menu.sections()).extracting(MenuResponse.Section::name).containsExactly("C", "A", "B");
        assertThat(menu.sections()).extracting(MenuResponse.Section::position).containsExactly(0, 1, 2);
        MenuResponse.Section reordered = menu.sections().get(1);
        assertThat(reordered.categories()).extracting(MenuResponse.Category::name).containsExactly("C2", "C1");
        assertThat(reordered.categories().get(1).items()).extracting(MenuResponse.Item::name).containsExactly("I3", "I1", "I2");
        // Public view: sections C and B and category C2 are empty, so only A > C1 remains, in the new dish order.
        MenuResponse.Section publicA = publicMenu(storefront).sections().get(0);
        assertThat(publicA.name()).isEqualTo("A");
        assertThat(publicA.categories()).extracting(MenuResponse.Category::name).containsExactly("C1");
        assertThat(publicA.categories().get(0).items()).extracting(MenuResponse.Item::name).containsExactly("I3", "I1", "I2");
    }

    @Test
    void aStaleOrDuplicatedOrForeignOrderIsRefusedAndChangesNothing() {
        createEmployee("menu-order2-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-order2-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Order Refused");
        Storefront other = newStorefront(defaultOrganization(), "Menu Order Other");
        MenuResponse.Section a = addSection(admin, storefront, "A");
        MenuResponse.Section b = addSection(admin, storefront, "B");
        MenuResponse.Section foreign = addSection(admin, other, "Foreign");
        String path = "/storefronts/" + storefront.getId() + "/menu/sections/order";

        assertThat(send(admin, HttpMethod.PUT, path, order(b.id()), String.class).getStatusCode()).as("missing a sibling").isEqualTo(HttpStatus.CONFLICT);
        assertThat(send(admin, HttpMethod.PUT, path, order(b.id(), a.id(), foreign.id()), String.class).getStatusCode()).as("extra id").isEqualTo(HttpStatus.CONFLICT);
        assertThat(send(admin, HttpMethod.PUT, path, order(b.id(), foreign.id()), String.class).getStatusCode()).as("swapped for a sibling of another storefront").isEqualTo(HttpStatus.CONFLICT);
        assertThat(send(admin, HttpMethod.PUT, path, order(a.id(), a.id()), String.class).getStatusCode()).as("duplicates").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(admin, HttpMethod.PUT, path, new MenuOrderRequest(List.of()), String.class).getStatusCode()).as("empty").isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(adminMenu(admin, storefront).sections()).extracting(MenuResponse.Section::name).containsExactly("A", "B");
        assertThat(adminMenu(admin, other).sections()).extracting(MenuResponse.Section::name).containsExactly("Foreign");
    }

    @Test
    void reorderingIsAdminOnlyAndScopedToTheOrganization() {
        Organization otherOrg = newOrganization("Menu Order Other Org");
        Storefront otherStorefront = newStorefront(otherOrg, "Order Other Org Storefront");
        createEmployee("menu-order3-owner", TEST_USER_PASSWORD, StaffRole.ADMIN, otherOrg, otherStorefront);
        String owner = loginEmployee("menu-order3-owner", TEST_USER_PASSWORD, otherOrg.getId());
        MenuResponse.Section s1 = addSection(owner, otherStorefront, "One");
        MenuResponse.Section s2 = addSection(owner, otherStorefront, "Two");
        MenuResponse.Category cat = addCategory(owner, s1.id(), "Cat");
        MenuResponse.Item item = addItem(owner, cat.id(), dish("Dish", "1", null));

        createEmployee("menu-order3-attacker", TEST_USER_PASSWORD, StaffRole.ADMIN);
        createEmployee("menu-order3-cashier", TEST_USER_PASSWORD, StaffRole.CASHIER);
        String attacker = loginEmployee("menu-order3-attacker", TEST_USER_PASSWORD);
        String cashier = loginEmployee("menu-order3-cashier", TEST_USER_PASSWORD);

        List<ResponseEntity<String>> crossOrg = List.of(
            send(attacker, HttpMethod.PUT, "/storefronts/" + otherStorefront.getId() + "/menu/sections/order", order(s2.id(), s1.id()), String.class),
            send(attacker, HttpMethod.PUT, "/menu/sections/" + s1.id() + "/categories/order", order(cat.id()), String.class),
            send(attacker, HttpMethod.PUT, "/menu/categories/" + cat.id() + "/items/order", order(item.id()), String.class)
        );
        assertThat(crossOrg).allSatisfy(response -> assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThat(send(cashier, HttpMethod.PUT, "/menu/categories/" + cat.id() + "/items/order", order(item.id()), String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(adminMenu(owner, otherStorefront).sections()).extracting(MenuResponse.Section::name).containsExactly("One", "Two");
    }

    @Test
    void availabilityPatchesFlipOnlyThatFlagAndKeepEveryIdStable() {
        createEmployee("menu-avail-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("menu-avail-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Menu Availability");
        MenuResponse.Category category = addCategory(admin, addSection(admin, storefront, "S").id(), "C");
        MenuResponse.Item item = addItem(admin, category.id(), dish("Bife", "100", List.of(new MenuOptionGroupRequest(
            "Guarnición", 0, 2, List.of(new MenuOptionRequest("Papas", null, null), new MenuOptionRequest("Provoleta", new BigDecimal("50"), null))))));
        MenuResponse.Option provoleta = item.optionGroups().get(0).options().get(1);

        MenuResponse.Option offOption = send(admin, HttpMethod.PATCH, "/menu/options/" + provoleta.id() + "/availability", new MenuAvailabilityRequest(false), MenuResponse.Option.class).getBody();
        assertThat(offOption.available()).isFalse();
        assertThat(offOption.id()).isEqualTo(provoleta.id());
        assertThat(publicMenu(storefront).sections().get(0).categories().get(0).items().get(0).optionGroups().get(0).options())
            .extracting(MenuResponse.Option::name).containsExactly("Papas");

        MenuResponse.Item offItem = send(admin, HttpMethod.PATCH, "/menu/items/" + item.id() + "/availability", new MenuAvailabilityRequest(false), MenuResponse.Item.class).getBody();
        assertThat(offItem.available()).isFalse();
        assertThat(offItem.name()).isEqualTo("Bife");
        assertThat(offItem.price()).isEqualByComparingTo("100");
        assertThat(offItem.optionGroups().get(0).options().get(1).id()).isEqualTo(provoleta.id());
        assertThat(publicMenu(storefront).sections()).isEmpty();

        MenuResponse.Item back = send(admin, HttpMethod.PATCH, "/menu/items/" + item.id() + "/availability", new MenuAvailabilityRequest(true), MenuResponse.Item.class).getBody();
        assertThat(back.available()).isTrue();
        assertThat(back.optionGroups().get(0).options().get(1).available()).isFalse();
    }

    @Test
    void availabilityPatchRequiresTheFlagAdminRoleAndOwnership() {
        Organization otherOrg = newOrganization("Menu Avail Other Org");
        Storefront otherStorefront = newStorefront(otherOrg, "Avail Other Storefront");
        createEmployee("menu-avail2-owner", TEST_USER_PASSWORD, StaffRole.ADMIN, otherOrg, otherStorefront);
        String owner = loginEmployee("menu-avail2-owner", TEST_USER_PASSWORD, otherOrg.getId());
        MenuResponse.Category category = addCategory(owner, addSection(owner, otherStorefront, "S").id(), "C");
        MenuResponse.Item item = addItem(owner, category.id(), dish("Dish", "1", List.of(new MenuOptionGroupRequest(
            "G", 0, 1, List.of(new MenuOptionRequest("Opt", null, null))))));
        UUID optionId = item.optionGroups().get(0).options().get(0).id();

        createEmployee("menu-avail2-attacker", TEST_USER_PASSWORD, StaffRole.ADMIN);
        createEmployee("menu-avail2-cashier", TEST_USER_PASSWORD, StaffRole.CASHIER);
        String attacker = loginEmployee("menu-avail2-attacker", TEST_USER_PASSWORD);
        String cashier = loginEmployee("menu-avail2-cashier", TEST_USER_PASSWORD);
        MenuAvailabilityRequest off = new MenuAvailabilityRequest(false);

        assertThat(send(attacker, HttpMethod.PATCH, "/menu/items/" + item.id() + "/availability", off, String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(attacker, HttpMethod.PATCH, "/menu/options/" + optionId + "/availability", off, String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(cashier, HttpMethod.PATCH, "/menu/items/" + item.id() + "/availability", off, String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(send(owner, HttpMethod.PATCH, "/menu/items/" + item.id() + "/availability", new MenuAvailabilityRequest(null), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        MenuResponse.Item untouched = adminMenu(owner, otherStorefront).sections().get(0).categories().get(0).items().get(0);
        assertThat(untouched.available()).isTrue();
        assertThat(untouched.optionGroups().get(0).options().get(0).available()).isTrue();
    }
}
