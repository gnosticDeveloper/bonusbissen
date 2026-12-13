package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import studio.gnosticdeveloper.bonusbissen.dto.request.HourExceptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuCategoryRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuItemRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionGroupRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuSectionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.MenuResponse;
import studio.gnosticdeveloper.bonusbissen.entity.Organization;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;

/** Hostile and malformed input against opening hours, special dates and in-place menu edits. */
class HoursAndMenuAdversarialIntegrationTest extends AbstractIntegrationTest {

    private ResponseEntity<String> raw(String token, HttpMethod method, String path, String json) {
        return restTemplate.exchange(baseUrl() + path, method, new HttpEntity<>(json, authHeaders(token)), String.class);
    }

    private <T> ResponseEntity<T> send(String token, HttpMethod method, String path, Object body, Class<T> type) {
        return restTemplate.exchange(baseUrl() + path, method, body == null ? authed(token) : authed(token, body), type);
    }

    private Storefront newStorefront(Organization organization, String name) {
        Storefront storefront = new Storefront();
        storefront.setOrganization(organization);
        storefront.setName(name);
        storefront.setAddress("1 Hostile St");
        return storefrontRepository.save(storefront);
    }

    private MenuResponse.Item newItem(String token, Storefront storefront, MenuItemRequest request) {
        MenuResponse.Section section = send(token, HttpMethod.POST, "/storefronts/" + storefront.getId() + "/menu/sections", new MenuSectionRequest("S", null), MenuResponse.Section.class).getBody();
        MenuResponse.Category category = send(token, HttpMethod.POST, "/menu/sections/" + section.id() + "/categories", new MenuCategoryRequest("C", null), MenuResponse.Category.class).getBody();
        return send(token, HttpMethod.POST, "/menu/categories/" + category.id() + "/items", request, MenuResponse.Item.class).getBody();
    }

    private static MenuOptionGroupRequest group(String name, String... options) {
        List<MenuOptionRequest> list = new ArrayList<>();
        for (String option : options) {
            list.add(new MenuOptionRequest(option, BigDecimal.ONE, null));
        }
        return new MenuOptionGroupRequest(name, 0, 1, list);
    }

    private static MenuItemRequest item(String name, MenuOptionGroupRequest... groups) {
        return new MenuItemRequest(name, null, BigDecimal.TEN, null, null, List.of(groups));
    }

    @Test
    void nullElementsInListsAreRejectedNotCrashed() {
        createEmployee("adv-null-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("adv-null-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Nulls");
        MenuResponse.Item dish = newItem(admin, storefront, item("Plato", group("G", "a")));
        String date = LocalDate.now().plusDays(10).toString();

        assertThat(raw(admin, HttpMethod.PUT, "/storefronts/" + storefront.getId() + "/hours", "{\"hours\":[null]}").getStatusCode()).as("weekly hours").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(raw(admin, HttpMethod.PUT, "/storefronts/" + storefront.getId() + "/hour-exceptions/" + date, "{\"closed\":false,\"hours\":[null]}").getStatusCode()).as("exception hours").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(raw(admin, HttpMethod.PUT, "/menu/items/" + dish.id(), "{\"name\":\"x\",\"price\":1,\"optionGroups\":[null]}").getStatusCode()).as("null group").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(raw(admin, HttpMethod.PUT, "/menu/items/" + dish.id(), "{\"name\":\"x\",\"price\":1,\"optionGroups\":[{\"name\":\"g\",\"minSelect\":0,\"maxSelect\":1,\"options\":[null]}]}").getStatusCode()).as("null option").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(raw(admin, HttpMethod.POST, "/storefronts", "{\"name\":\"x\",\"online\":true,\"hours\":[null]}").getStatusCode()).as("create").isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void malformedDatesTimesAndIdsAreClientErrors() {
        createEmployee("adv-bad-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("adv-bad-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Malformed");
        MenuResponse.Item dish = newItem(admin, storefront, item("Plato", group("G", "a")));
        String base = "/storefronts/" + storefront.getId();

        for (String date : List.of("2030-13-45", "not-a-date", "2030-02-30", "1e9")) {
            assertThat(raw(admin, HttpMethod.PUT, base + "/hour-exceptions/" + date, "{\"closed\":true}").getStatusCode()).as(date).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        for (String time : List.of("9:00", "09:00:30", "25:00", "09-00", "")) {
            String body = "{\"hours\":[{\"dayOfWeek\":1,\"opensAt\":\"" + time + "\",\"closesAt\":\"18:00\"}]}";
            assertThat(raw(admin, HttpMethod.PUT, base + "/hours", body).getStatusCode()).as("time '" + time + "'").isEqualTo(HttpStatus.BAD_REQUEST);
        }
        for (String body : List.of("{\"hours\":[{\"dayOfWeek\":0,\"opensAt\":\"09:00\",\"closesAt\":\"18:00\"}]}", "{\"hours\":[{\"dayOfWeek\":1,\"opensAt\":\"09:00\"}]}", "{\"hours\":\"lunes\"}", "not json")) {
            assertThat(raw(admin, HttpMethod.PUT, base + "/hours", body).getStatusCode()).as(body).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        // "24:00" is how a closing at midnight is usually written: it is stored as 00:00, closing at the end of the day.
        ResponseEntity<String> midnight = raw(admin, HttpMethod.PUT, base + "/hours", "{\"hours\":[{\"dayOfWeek\":1,\"opensAt\":\"18:00\",\"closesAt\":\"24:00\"}]}");
        assertThat(midnight.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(midnight.getBody()).contains("\"opensAt\":\"18:00\"").contains("\"closesAt\":\"00:00\"");
        assertThat(raw(admin, HttpMethod.PUT, "/menu/items/" + dish.id(), "{\"name\":\"x\",\"price\":1,\"optionGroups\":[{\"id\":\"nope\",\"name\":\"g\",\"minSelect\":0,\"maxSelect\":1,\"options\":[{\"name\":\"a\"}]}]}").getStatusCode()).as("non-uuid id").isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void anotherOrganizationCannotReadEditOrBorrowIdsFromMyStorefrontOrMenu() {
        Organization other = new Organization();
        other.setName("Adv Other Org");
        other = organizationRepository.save(other);
        Storefront theirs = newStorefront(other, "Theirs");
        createEmployee("adv-mine-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String mine = loginEmployee("adv-mine-admin", TEST_USER_PASSWORD);
        createEmployee("adv-theirs-admin", TEST_USER_PASSWORD, StaffRole.ADMIN, other, theirs);
        String attacker = loginEmployee("adv-theirs-admin", TEST_USER_PASSWORD, other.getId());
        Storefront victim = newStorefront(defaultOrganization(), "Victim");
        String path = "/storefronts/" + victim.getId();
        String date = LocalDate.now().plusDays(10).toString();
        send(mine, HttpMethod.PUT, path + "/hour-exceptions/" + date, new HourExceptionRequest(true, null), String.class);

        assertThat(send(attacker, HttpMethod.GET, path + "/hour-exceptions", null, String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(attacker, HttpMethod.PUT, path + "/hour-exceptions/" + date, new HourExceptionRequest(false, null), String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(attacker, HttpMethod.DELETE, path + "/hour-exceptions/" + date, null, String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(raw(attacker, HttpMethod.PUT, path + "/hours", "{\"hours\":[]}").getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(mine, HttpMethod.GET, path + "/hour-exceptions", null, String.class).getBody()).contains(date).contains("\"closed\":true");

        // Borrowing a victim's group and option ids inside the attacker's own item must not touch the victim.
        MenuResponse.Item victimItem = newItem(mine, victim, item("Plato", group("Salsa", "Picante")));
        MenuResponse.Item attackerItem = newItem(attacker, theirs, item("Mío", group("Mía", "x")));
        MenuResponse.OptionGroup victimGroup = victimItem.optionGroups().get(0);
        MenuOptionGroupRequest steal = new MenuOptionGroupRequest(victimGroup.id(), "Robada", 0, 1, List.of(new MenuOptionRequest(victimGroup.options().get(0).id(), "Robada", BigDecimal.ZERO, null)));
        assertThat(send(attacker, HttpMethod.PUT, "/menu/items/" + attackerItem.id(), item("Mío", steal), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        MenuResponse.Item stillThere = send(mine, HttpMethod.GET, "/storefronts/" + victim.getId() + "/menu", null, MenuResponse.class).getBody().sections().get(0).categories().get(0).items().get(0);
        assertThat(stillThere.optionGroups().get(0).name()).isEqualTo("Salsa");
        assertThat(stillThere.optionGroups().get(0).options().get(0).name()).isEqualTo("Picante");
    }

    @Test
    void concurrentWritesToTheSameSpecialDateAllSucceed() throws Exception {
        createEmployee("adv-race-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("adv-race-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Race");
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            for (int day = 20; day < 25; day++) {
                String url = "/storefronts/" + storefront.getId() + "/hour-exceptions/" + LocalDate.now().plusDays(day);
                List<Callable<HttpStatus>> calls = new ArrayList<>();
                for (int i = 0; i < 8; i++) {
                    boolean closed = i % 2 == 0;
                    calls.add(() -> HttpStatus.valueOf(send(admin, HttpMethod.PUT, url, new HourExceptionRequest(closed, null), String.class).getStatusCode().value()));
                }
                List<HttpStatus> statuses = new ArrayList<>();
                for (Future<HttpStatus> future : pool.invokeAll(calls)) {
                    statuses.add(future.get());
                }
                assertThat(statuses).as("day +" + day + ": no write may fail because another one got there first").allMatch(status -> status == HttpStatus.OK);
            }
        } finally {
            pool.shutdownNow();
        }
        // One row per date, however many writers raced for it.
        assertThat(send(admin, HttpMethod.GET, "/storefronts/" + storefront.getId() + "/hour-exceptions", null, String.class).getBody().split("\"date\"")).hasSize(6);
    }

    @Test
    void aDoubleClickedSaveOnAnItemEditDoesNotDuplicateGroupsOrOptions() throws Exception {
        createEmployee("adv-double-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("adv-double-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Double Click");
        MenuItemRequest edit = item("Plato", group("Tamaño", "Chica", "Grande"), group("Extras", "Queso"));

        ExecutorService pool = Executors.newFixedThreadPool(6);
        try {
            // Repeated on fresh dishes: a race that fails one run in five still has to show up.
            for (int round = 0; round < 5; round++) {
                MenuResponse.Item dish = newItem(admin, storefront, item("Plato " + round, group("Tamaño", "Chica")));
                List<Callable<HttpStatus>> calls = new ArrayList<>();
                for (int i = 0; i < 6; i++) {
                    calls.add(() -> HttpStatus.valueOf(send(admin, HttpMethod.PUT, "/menu/items/" + dish.id(), new MenuItemRequest(dish.name(), null, BigDecimal.TEN, null, null, edit.optionGroups()), String.class).getStatusCode().value()));
                }
                for (Future<HttpStatus> future : pool.invokeAll(calls)) {
                    assertThat(future.get()).as("round " + round).isEqualTo(HttpStatus.OK);
                }
                MenuResponse.Item after = send(admin, HttpMethod.GET, "/storefronts/" + storefront.getId() + "/menu", null, MenuResponse.class).getBody().sections().stream()
                    .flatMap(section -> section.categories().stream()).flatMap(category -> category.items().stream()).filter(candidate -> candidate.id().equals(dish.id())).findFirst().orElseThrow();
                assertThat(after.optionGroups()).as("round " + round).extracting(MenuResponse.OptionGroup::name).containsExactly("Tamaño", "Extras");
                assertThat(after.optionGroups().get(0).options()).as("round " + round).extracting(MenuResponse.Option::name).containsExactly("Chica", "Grande");
                assertThat(after.optionGroups().get(1).options()).as("round " + round).extracting(MenuResponse.Option::name).containsExactly("Queso");
                assertThat(after.optionGroups().get(0).id()).as("round " + round).isEqualTo(dish.optionGroups().get(0).id());
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void aFailedItemEditChangesNothingNotEvenTheEarlierParts() {
        createEmployee("adv-atomic-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("adv-atomic-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Atomic");
        MenuResponse.Item dish = newItem(admin, storefront, item("Original", group("Tamaño", "Chica", "Grande"), group("Extras", "Queso")));
        MenuResponse.OptionGroup size = dish.optionGroups().get(0);
        MenuResponse.OptionGroup extras = dish.optionGroups().get(1);

        // Item renamed, first group renamed and repriced, second group's option id is bogus (from the first group).
        MenuOptionGroupRequest renamed = new MenuOptionGroupRequest(size.id(), "Cambiado", 0, 1, List.of(new MenuOptionRequest(size.options().get(0).id(), "Cambiada", new BigDecimal("999"), null)));
        MenuOptionGroupRequest bogus = new MenuOptionGroupRequest(extras.id(), "Extras", 0, 1, List.of(new MenuOptionRequest(size.options().get(1).id(), "Queso", null, null)));
        assertThat(send(admin, HttpMethod.PUT, "/menu/items/" + dish.id(), item("Cambiado", renamed, bogus), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        MenuResponse.Item after = send(admin, HttpMethod.GET, "/storefronts/" + storefront.getId() + "/menu", null, MenuResponse.class).getBody().sections().get(0).categories().get(0).items().get(0);
        assertThat(after.name()).isEqualTo("Original");
        assertThat(after.optionGroups()).extracting(MenuResponse.OptionGroup::name).containsExactly("Tamaño", "Extras");
        assertThat(after.optionGroups().get(0).options()).extracting(MenuResponse.Option::name).containsExactly("Chica", "Grande");
        assertThat(after.optionGroups().get(0).options().get(0).priceDelta()).isEqualByComparingTo("1");
    }

    @Test
    void duplicateAndLookalikeNamesNeverShareOrStealAnId() {
        createEmployee("adv-dup-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String admin = loginEmployee("adv-dup-admin", TEST_USER_PASSWORD);
        Storefront storefront = newStorefront(defaultOrganization(), "Dups");
        MenuResponse.Item dish = newItem(admin, storefront, item("Plato", group("Extras", "Queso", "Queso", "Panceta")));
        List<UUID> before = dish.optionGroups().get(0).options().stream().map(MenuResponse.Option::id).toList();

        // Two "Queso" again plus a lookalike group name differing by case and spaces: ids map in order, nothing is shared.
        MenuItemRequest same = item("Plato", new MenuOptionGroupRequest("  extras ", 0, 1, List.of(
            new MenuOptionRequest("queso", BigDecimal.ONE, null), new MenuOptionRequest("QUESO ", BigDecimal.TEN, null), new MenuOptionRequest("Panceta", BigDecimal.ONE, null))));
        MenuResponse.Item edited = send(admin, HttpMethod.PUT, "/menu/items/" + dish.id(), same, MenuResponse.Item.class).getBody();
        assertThat(edited.optionGroups()).hasSize(1);
        assertThat(edited.optionGroups().get(0).id()).isEqualTo(dish.optionGroups().get(0).id());
        assertThat(edited.optionGroups().get(0).options()).extracting(MenuResponse.Option::id).containsExactlyElementsOf(before);

        // Asking for three "Queso" where there were two: two keep ids, one is new, and ids are all distinct.
        MenuItemRequest more = item("Plato", group("Extras", "Queso", "Queso", "Queso", "Panceta"));
        MenuResponse.Item grown = send(admin, HttpMethod.PUT, "/menu/items/" + dish.id(), more, MenuResponse.Item.class).getBody();
        List<UUID> ids = grown.optionGroups().get(0).options().stream().map(MenuResponse.Option::id).toList();
        assertThat(ids).doesNotHaveDuplicates().hasSize(4);
        assertThat(ids.subList(0, 2)).containsExactly(before.get(0), before.get(1));
        assertThat(ids.get(3)).isEqualTo(before.get(2));
    }

    @Test
    void anonymousAndCustomerCallersAreKeptOut() {
        createUser("adv-customer");
        String customer = loginUser("adv-customer");
        Storefront storefront = newStorefront(defaultOrganization(), "Closed Door");
        String date = LocalDate.now().plusDays(10).toString();
        String path = "/storefronts/" + storefront.getId();

        assertThat(restTemplate.exchange(baseUrl() + "/holidays", HttpMethod.GET, HttpEntity.EMPTY, String.class).getStatusCode()).isIn(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN);
        assertThat(restTemplate.exchange(baseUrl() + path + "/hour-exceptions", HttpMethod.GET, HttpEntity.EMPTY, String.class).getStatusCode()).isIn(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN);
        assertThat(send(customer, HttpMethod.GET, "/holidays", null, String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(send(customer, HttpMethod.PUT, path + "/hour-exceptions/" + date, new HourExceptionRequest(true, null), String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(raw(customer, HttpMethod.PUT, path + "/hours", "{\"hours\":[]}").getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
