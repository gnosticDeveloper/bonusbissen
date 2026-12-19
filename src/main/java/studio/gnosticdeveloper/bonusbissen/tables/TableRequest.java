package studio.gnosticdeveloper.bonusbissen.tables;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import studio.gnosticdeveloper.bonusbissen.order.OrderRequest;

/** {@code staffNote} is optional and never shown to customers. */
public record TableRequest(
    @NotBlank @Size(max = 80) String name,
    @NotNull @Min(1) @Max(OrderRequest.MAX_TABLE) Integer number,
    @Size(max = 500) String staffNote
) {}
