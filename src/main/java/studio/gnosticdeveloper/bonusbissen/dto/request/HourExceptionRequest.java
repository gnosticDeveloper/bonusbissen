package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * What a storefront does on one date. {@code closed}: closed all day. Not closed with {@code hours}:
 * those hours replace the weekly ones. Not closed and no hours: regular weekly hours apply.
 */
public record HourExceptionRequest(boolean closed, @Size(max = 8) List<@NotNull @Valid TimeRangeRequest> hours) {}
