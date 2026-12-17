package studio.gnosticdeveloper.bonusbissen.order;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * What the customer wants. Only ids, quantities and notes: every price and name is read from the
 * menu on the server. {@code storefrontId} is optional and, when present, must match the URL.
 * {@code tableNumber} is optional: it comes from the table QR and is only valid at physical storefronts.
 */
public record OrderRequest(
    UUID storefrontId,
    @Min(1) @Max(MAX_TABLE) Integer tableNumber,
    @NotEmpty @Size(max = MAX_LINES) List<@NotNull @Valid Line> lines
) {

    public static final int MAX_LINES = 50;
    public static final int MAX_OPTIONS = 1000;
    public static final int MAX_TABLE = 999;

    public record Line(
        @NotNull UUID itemId,
        @Size(max = MAX_OPTIONS) List<@NotNull UUID> optionIds,
        @NotNull @Min(1) @Max(99) Integer quantity,
        @Size(max = 200) String note
    ) {}
}
