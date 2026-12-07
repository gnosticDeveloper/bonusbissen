package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/** The new order of one level of the menu: every sibling's id, first to last. Their positions become 0..n-1. */
public record MenuOrderRequest(@NotEmpty @Size(max = 500) List<@NotNull UUID> ids) {}
