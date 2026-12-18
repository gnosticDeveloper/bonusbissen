package studio.gnosticdeveloper.bonusbissen.tables;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import studio.gnosticdeveloper.bonusbissen.order.OrderRequest;

/**
 * Every field is optional and a missing one is left as it is. An empty {@code staffNote} clears the note;
 * a {@code name} cannot be blank.
 */
public record TablePatchRequest(
    @Size(max = 80) @Pattern(regexp = ".*\\S.*") String name,
    @Min(1) @Max(OrderRequest.MAX_TABLE) Integer number,
    @Size(max = 500) String staffNote
) {}
