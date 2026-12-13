package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

/** {@code hours} left out (null) keeps the current weekly schedule; see also PUT /storefronts/{id}/hours. */
public record StorefrontUpdateRequest(
    @NotBlank String name,
    boolean online,
    String address,
    String city,
    String province,
    String category,
    String color,
    @Size(max = 28) List<@NotNull @Valid OpeningPeriodRequest> hours,
    String phone,
    String icon,
    String description,
    Boolean active
) {}
