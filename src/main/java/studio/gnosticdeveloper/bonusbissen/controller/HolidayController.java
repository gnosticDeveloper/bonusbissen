package studio.gnosticdeveloper.bonusbissen.controller;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import studio.gnosticdeveloper.bonusbissen.dto.response.HolidayResponse;
import studio.gnosticdeveloper.bonusbissen.repository.HolidayRepository;

@RestController
@RequestMapping("/holidays")
@PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")
public class HolidayController {

    private final HolidayRepository holidayRepository;
    private final Clock clock;

    public HolidayController(HolidayRepository holidayRepository, Clock clock) {
        this.holidayRepository = holidayRepository;
        this.clock = clock;
    }

    /** National holidays and non-working days between {@code from} and {@code to}; defaults to the next 12 months. */
    @GetMapping
    public List<HolidayResponse> list(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        LocalDate start = from == null ? LocalDate.now(clock) : from;
        LocalDate end = to == null ? start.plusYears(1) : to;
        return holidayRepository.findByDateBetweenOrderByDate(start, end).stream().map(HolidayResponse::from).toList();
    }
}
