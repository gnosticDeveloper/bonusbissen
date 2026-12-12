package studio.gnosticdeveloper.bonusbissen.dto.response;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** A storefront's whole menu as a tree. The public view leaves out whatever is unavailable. */
public record MenuResponse(UUID storefrontId, List<Section> sections) {
    public record Section(UUID id, String name, int position, List<Category> categories) {}

    public record Category(UUID id, String name, int position, List<Item> items) {}

    public record Item(UUID id, String name, String description, BigDecimal price, boolean available, int position, List<OptionGroup> optionGroups) {}

    public record OptionGroup(UUID id, String name, int minSelect, int maxSelect, int position, List<Option> options) {}

    public record Option(UUID id, String name, BigDecimal priceDelta, boolean available, int position) {}
}
