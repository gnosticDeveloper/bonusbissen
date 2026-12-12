package studio.gnosticdeveloper.bonusbissen.dto.response;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import studio.gnosticdeveloper.bonusbissen.entity.OpeningPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;

public record StorefrontResponse(
    UUID id,
    String name,
    boolean online,
    String address,
    String city,
    String province,
    String category,
    String color,
    List<OpeningPeriodResponse> hours,
    String phone,
    String iconUrl,
    String description,
    boolean active
) {
    public static StorefrontResponse from(Storefront s) {
        return new StorefrontResponse(
            s.getId(),
            s.getName(),
            s.isOnline(),
            s.getAddress(),
            s.getCity(),
            s.getProvince(),
            s.getCategory(),
            s.getColor(),
            s.getHours().stream()
                .sorted(Comparator.comparingInt(OpeningPeriod::getDayOfWeek).thenComparing(OpeningPeriod::getOpensAt))
                .map(OpeningPeriodResponse::from)
                .toList(),
            s.getPhone(),
            s.getIconPath(),
            s.getDescription(),
            s.isActive()
        );
    }
}
