package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import studio.gnosticdeveloper.bonusbissen.entity.Organization;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;

class TableIntegrationTest extends AbstractIntegrationTest {

    private static final String PW = "Table-Test-123!";

    private record Shop(Organization org, Storefront storefront, String admin) {}

    private Organization newOrganization(String name) {
        Organization organization = new Organization();
        organization.setName(name);
        return organizationRepository.save(organization);
    }

    private Storefront newStorefront(Organization org, String name, boolean online) {
        Storefront storefront = new Storefront();
        storefront.setOrganization(org);
        storefront.setName(name);
        storefront.setOnline(online);
        if (!online) {
            storefront.setAddress("1 Table St");
        }
        return storefrontRepository.save(storefront);
    }

    private Shop shop(String tag) {
        Organization org = newOrganization("Org " + tag);
        Storefront storefront = newStorefront(org, "Shop " + tag, false);
        createEmployee("tbl-admin-" + tag, PW, StaffRole.ADMIN, org, storefront);
        return new Shop(org, storefront, loginEmployee("tbl-admin-" + tag, PW, org.getId()));
    }

    private ResponseEntity<String> send(String token, HttpMethod method, String path, Object body) {
        return restTemplate.exchange(baseUrl() + path, method, body == null ? authed(token) : authed(token, body), String.class);
    }

    private static Map<String, Object> table(String name, Object number, String staffNote) {
        Map<String, Object> body = new HashMap<>();
        body.put("name", name);
        body.put("number", number);
        body.put("staffNote", staffNote);
        return body;
    }

    private String path(Storefront storefront) {
        return "/storefronts/" + storefront.getId() + "/tables";
    }

    @Test
    void anAdminCreatesATableWithNameNumberAndStaffNote() {
        Shop shop = shop("create");

        ResponseEntity<String> created = send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("  Ventana  ", 5, "  junto a la ventana, silla alta  "));

        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody()).contains("\"number\":5", "\"name\":\"Ventana\"", "\"staffNote\":\"junto a la ventana, silla alta\"", shop.storefront().getId().toString());
        assertThat(send(shop.admin(), HttpMethod.GET, path(shop.storefront()), null).getBody()).contains("Ventana");
    }

    @Test
    void theStaffNoteIsOptional() {
        Shop shop = shop("nonote");

        assertThat(send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("Barra", 1, null)).getBody()).contains("\"staffNote\":null");
        assertThat(send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("Patio", 2, "   ")).getBody()).contains("\"staffNote\":null");
    }

    @Test
    void aNumberCanOnlyBeUsedOncePerStorefrontButTwoStorefrontsMayShareIt() {
        Shop shop = shop("dup");
        Storefront other = newStorefront(shop.org(), "Second", false);

        assertThat(send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("A", 3, null)).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("B", 3, null)).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(send(shop.admin(), HttpMethod.POST, path(other), table("A", 3, null)).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void invalidTablesAreRejected() {
        Shop shop = shop("invalid");
        String url = path(shop.storefront());

        assertThat(send(shop.admin(), HttpMethod.POST, url, table("", 1, null)).getStatusCode()).as("blank name").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.POST, url, table(null, 1, null)).getStatusCode()).as("no name").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.POST, url, table("x".repeat(81), 1, null)).getStatusCode()).as("long name").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.POST, url, table("A", null, null)).getStatusCode()).as("no number").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.POST, url, table("A", 0, null)).getStatusCode()).as("zero").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.POST, url, table("A", 1000, null)).getStatusCode()).as("too big").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.POST, url, table("A", 1, "n".repeat(501))).getStatusCode()).as("long note").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.POST, url, table("A", "abc", null)).getStatusCode()).as("not a number").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.GET, url, null).getBody()).isEqualTo("[]");
    }

    @Test
    void anOnlineStorefrontHasNoTables() {
        Shop shop = shop("online");
        Storefront online = newStorefront(shop.org(), "Web", true);

        assertThat(send(shop.admin(), HttpMethod.POST, path(online), table("A", 1, null)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void aCashierReadsTheirOwnStorefrontButCannotCreateOrReadOthers() {
        Shop shop = shop("cashier");
        Storefront second = newStorefront(shop.org(), "Second", false);
        createEmployee("tbl-cashier-cashier", PW, StaffRole.CASHIER, shop.org(), shop.storefront());
        String cashier = loginEmployee("tbl-cashier-cashier", PW, shop.org().getId());
        send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("Ventana", 5, "nota para el personal"));

        assertThat(send(cashier, HttpMethod.GET, path(shop.storefront()), null).getBody()).contains("Ventana", "nota para el personal");
        assertThat(send(cashier, HttpMethod.GET, path(second), null).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(send(cashier, HttpMethod.POST, path(shop.storefront()), table("Otra", 6, null)).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void tablesAreScopedToTheOrganizationAndNeedAStaffLogin() {
        Shop mine = shop("scope-a");
        Shop theirs = shop("scope-b");
        send(mine.admin(), HttpMethod.POST, path(mine.storefront()), table("Mia", 1, "privado"));

        assertThat(send(theirs.admin(), HttpMethod.GET, path(mine.storefront()), null).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(theirs.admin(), HttpMethod.POST, path(mine.storefront()), table("Intrusa", 2, null)).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(mine.admin(), HttpMethod.GET, "/storefronts/" + UUID.randomUUID() + "/tables", null).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(restTemplate.getForEntity(baseUrl() + path(mine.storefront()), String.class).getStatusCode().is4xxClientError()).isTrue();
        assertThat(restTemplate.getForEntity(baseUrl() + "/discover/" + mine.storefront().getId() + "/tables", String.class).getBody()).doesNotContain("privado");
    }

    @Test
    void tablesAreListedByNumber() {
        Shop shop = shop("order");
        send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("C", 30, null));
        send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("A", 2, null));
        send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table("B", 11, null));

        String body = send(shop.admin(), HttpMethod.GET, path(shop.storefront()), null).getBody();

        assertThat(body.indexOf("\"name\":\"A\"")).isLessThan(body.indexOf("\"name\":\"B\""));
        assertThat(body.indexOf("\"name\":\"B\"")).isLessThan(body.indexOf("\"name\":\"C\""));
    }

    private String createTable(Shop shop, String name, int number, String note) {
        String body = send(shop.admin(), HttpMethod.POST, path(shop.storefront()), table(name, number, note)).getBody();
        return body.replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");
    }

    private String tablePath(Shop shop, String tableId) {
        return path(shop.storefront()) + "/" + tableId;
    }

    @Test
    void aPatchChangesOnlyWhatIsSent() {
        Shop shop = shop("patch");
        String url = tablePath(shop, createTable(shop, "Ventana", 5, "nota"));

        String renamed = send(shop.admin(), HttpMethod.PATCH, url, Map.of("name", "  Ventanal ")).getBody();
        assertThat(renamed).contains("\"name\":\"Ventanal\"", "\"number\":5", "\"staffNote\":\"nota\"");

        String renumbered = send(shop.admin(), HttpMethod.PATCH, url, Map.of("number", 9)).getBody();
        assertThat(renumbered).contains("\"name\":\"Ventanal\"", "\"number\":9", "\"staffNote\":\"nota\"");

        String noted = send(shop.admin(), HttpMethod.PATCH, url, Map.of("staffNote", "silla alta")).getBody();
        assertThat(noted).contains("\"number\":9", "\"staffNote\":\"silla alta\"");

        assertThat(send(shop.admin(), HttpMethod.PATCH, url, Map.of("staffNote", "")).getBody()).contains("\"staffNote\":null");
        assertThat(send(shop.admin(), HttpMethod.PATCH, url, Map.of()).getBody()).contains("\"name\":\"Ventanal\"", "\"number\":9");
        assertThat(send(shop.admin(), HttpMethod.GET, path(shop.storefront()), null).getBody()).contains("Ventanal").doesNotContain("\"number\":5");
    }

    @Test
    void aPatchCannotTakeANumberAlreadyInUseButMayKeepItsOwn() {
        Shop shop = shop("patchdup");
        String first = tablePath(shop, createTable(shop, "A", 1, null));
        createTable(shop, "B", 2, null);

        assertThat(send(shop.admin(), HttpMethod.PATCH, first, Map.of("number", 2)).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(send(shop.admin(), HttpMethod.PATCH, first, Map.of("number", 1, "name", "A2")).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(send(shop.admin(), HttpMethod.GET, path(shop.storefront()), null).getBody()).contains("\"name\":\"A2\"", "\"number\":1");
    }

    @Test
    void invalidPatchesAreRejectedAndChangeNothing() {
        Shop shop = shop("patchbad");
        String url = tablePath(shop, createTable(shop, "A", 1, "nota"));

        assertThat(send(shop.admin(), HttpMethod.PATCH, url, Map.of("name", "   ")).getStatusCode()).as("blank name").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.PATCH, url, Map.of("name", "x".repeat(81))).getStatusCode()).as("long name").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.PATCH, url, Map.of("number", 0)).getStatusCode()).as("zero").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.PATCH, url, Map.of("number", 1000)).getStatusCode()).as("too big").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.PATCH, url, Map.of("staffNote", "n".repeat(501))).getStatusCode()).as("long note").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(send(shop.admin(), HttpMethod.GET, path(shop.storefront()), null).getBody()).contains("\"name\":\"A\"", "\"number\":1", "nota");
    }

    @Test
    void onlyAnAdminOfTheSameOrganizationAndStorefrontCanPatch() {
        Shop mine = shop("patchscope-a");
        Shop theirs = shop("patchscope-b");
        Storefront second = newStorefront(mine.org(), "Second", false);
        String id = createTable(mine, "Mia", 1, "privado");
        createEmployee("tbl-cashier-patch", PW, StaffRole.CASHIER, mine.org(), mine.storefront());
        String cashier = loginEmployee("tbl-cashier-patch", PW, mine.org().getId());

        assertThat(send(theirs.admin(), HttpMethod.PATCH, tablePath(mine, id), Map.of("name", "Robada")).getStatusCode()).as("other org").isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(mine.admin(), HttpMethod.PATCH, path(second) + "/" + id, Map.of("name", "Robada")).getStatusCode()).as("other storefront, same org").isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(mine.admin(), HttpMethod.PATCH, tablePath(mine, UUID.randomUUID().toString()), Map.of("name", "X")).getStatusCode()).as("unknown id").isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(send(cashier, HttpMethod.PATCH, tablePath(mine, id), Map.of("name", "Robada")).getStatusCode()).as("cashier").isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(restTemplate.exchange(baseUrl() + tablePath(mine, id), HttpMethod.PATCH, new HttpEntity<>(Map.of("name", "X")), String.class).getStatusCode().is4xxClientError()).as("anonymous").isTrue();
        assertThat(send(mine.admin(), HttpMethod.GET, path(mine.storefront()), null).getBody()).contains("\"name\":\"Mia\"").doesNotContain("Robada");
    }
}
