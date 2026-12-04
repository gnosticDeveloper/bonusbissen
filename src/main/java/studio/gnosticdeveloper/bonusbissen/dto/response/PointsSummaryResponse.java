package studio.gnosticdeveloper.bonusbissen.dto.response;

import java.util.List;

/** Mirrors {@code PointsResponse} / {@code Membership} in client/lib/types/customer.ts. */
public record PointsSummaryResponse(List<Membership> memberships) {

    public record Membership(
        String id,
        Org org,
        long points,
        String pointLabel,
        long totalRedemptions,
        String memberSince
    ) {}

    public record Org(String id, String name, String category, String color, String logoUrl) {}
}
