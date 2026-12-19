package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/** Copies another storefront's menu (same organization) into an empty one. */
public record MenuCopyRequest(@NotNull UUID sourceStorefrontId) {}
