package studio.gnosticdeveloper.bonusbissen.repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import studio.gnosticdeveloper.bonusbissen.entity.Holiday;

public interface HolidayRepository extends JpaRepository<Holiday, LocalDate> {
    List<Holiday> findByDateBetweenOrderByDate(LocalDate from, LocalDate to);

    /** Upcoming holidays the latest sync no longer lists (a date the government moved or cancelled). */
    @Modifying
    @Query("delete from Holiday h where h.date between :from and :to and h.syncedAt < :syncStart")
    int deleteStale(@Param("from") LocalDate from, @Param("to") LocalDate to, @Param("syncStart") OffsetDateTime syncStart);
}
