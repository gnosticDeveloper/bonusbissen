package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public record StorefrontUpdateRequest(
    @NotBlank String name,
    boolean online,
    String address,
    String city,
    String province,
    String category,
    String color,
    @Valid @Size(max = 28) List<OpeningPeriodRequest> hours,
    String phone,
    String icon,
    String description,
    Boolean active
) {}
