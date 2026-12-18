package studio.gnosticdeveloper.bonusbissen.tables;

import java.util.UUID;

public record TableResponse(UUID id, UUID storefrontId, int number, String name, String staffNote) {

    static TableResponse of(StorefrontTable table) {
        return new TableResponse(table.getId(), table.getStorefrontId(), table.getNumber(), table.getName(), table.getStaffNote());
    }
}
