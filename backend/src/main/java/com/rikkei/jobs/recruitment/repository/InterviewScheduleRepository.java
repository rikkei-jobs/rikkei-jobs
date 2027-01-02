package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for {@link InterviewSchedule} entities (UT-06). */
public interface InterviewScheduleRepository extends JpaRepository<InterviewSchedule, Long> {

    record CalendarScheduleRow(
            Long scheduleId,
            Long roundId,
            Long applicationId,
            int roundNo,
            String roundName,
            String interviewerEmail,
            Long candidateUserId,
            Long jobId,
            OffsetDateTime startAt,
            OffsetDateTime endAt,
            String meetUrl,
            InterviewScheduleStatus status,
            OffsetDateTime reminded24hAt,
            OffsetDateTime reminded1hAt) {}

    record ReminderCandidateRow(
            Long scheduleId,
            Long roundId,
            Long applicationId,
            Long jobId,
            Long candidateUserId,
            String roundName,
            String interviewerEmail,
            OffsetDateTime startAt,
            OffsetDateTime endAt,
            String meetUrl,
            OffsetDateTime reminded24hAt,
            OffsetDateTime reminded1hAt) {}

    List<InterviewSchedule> findByRoundIdOrderByCreatedAtDescIdDesc(Long roundId);

    List<InterviewSchedule> findByRoundIdInOrderByCreatedAtDescIdDesc(Collection<Long> roundIds);

    Optional<InterviewSchedule> findByRoundIdAndStatus(
            Long roundId, InterviewScheduleStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM InterviewSchedule s WHERE s.id = :id")
    Optional<InterviewSchedule> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM InterviewSchedule s WHERE s.roundId = :roundId AND s.status = :status")
    Optional<InterviewSchedule> findByRoundIdAndStatusForUpdate(
            @Param("roundId") Long roundId, @Param("status") InterviewScheduleStatus status);

    OffsetDateTime MIN_CALENDAR_BOUND = OffsetDateTime.of(1970, 1, 1, 0, 0, 0, 0, ZoneOffset.UTC);
    OffsetDateTime MAX_CALENDAR_BOUND =
            OffsetDateTime.of(2999, 12, 31, 23, 59, 59, 0, ZoneOffset.UTC);

    @Query(
            "SELECT new com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository$CalendarScheduleRow("
                    + "sch.id, round.id, app.id, round.roundNo, round.name, round.interviewerEmail, "
                    + "app.userId, app.jobId, slot.startAt, slot.endAt, sch.meetUrl, sch.status, "
                    + "sch.reminded24hAt, sch.reminded1hAt) "
                    + "FROM InterviewSchedule sch "
                    + "JOIN InterviewSlot slot ON slot.id = sch.slotId "
                    + "JOIN InterviewRound round ON round.id = sch.roundId "
                    + "JOIN Application app ON app.id = round.applicationId "
                    + "WHERE app.jobId IN :companyJobIds "
                    + "AND slot.startAt >= :from "
                    + "AND slot.startAt <= :to "
                    + "ORDER BY slot.startAt ASC, sch.id ASC")
    List<CalendarScheduleRow> findCalendarSchedulesBetween(
            @Param("companyJobIds") Collection<Long> companyJobIds,
            @Param("from") OffsetDateTime from,
            @Param("to") OffsetDateTime to);

    default List<CalendarScheduleRow> findCalendarSchedules(
            Collection<Long> companyJobIds, OffsetDateTime from, OffsetDateTime to) {
        return findCalendarSchedulesBetween(
                companyJobIds,
                from != null ? from : MIN_CALENDAR_BOUND,
                to != null ? to : MAX_CALENDAR_BOUND);
    }

    /** Rounds holding an open slot that has ended, or a confirmed meeting past its grace period. */
    @Query(
            "SELECT DISTINCT slot.roundId FROM InterviewSlot slot "
                    + "WHERE (slot.status = com.rikkei.jobs.recruitment.model.InterviewSlotStatus.OPEN "
                    + "AND slot.endAt <= :now) "
                    + "OR EXISTS (SELECT 1 FROM InterviewSchedule sch, InterviewRound round, "
                    + "Application app WHERE sch.slotId = slot.id AND round.id = sch.roundId "
                    + "AND app.id = round.applicationId "
                    + "AND sch.status = com.rikkei.jobs.recruitment.model.InterviewScheduleStatus.SCHEDULED "
                    + "AND round.result = com.rikkei.jobs.recruitment.model.InterviewResult.PENDING "
                    + "AND app.status NOT IN :terminalStatuses "
                    + "AND slot.endAt <= :noShowCutoff)")
    List<Long> findRoundIdsDueForExpiry(
            @Param("now") OffsetDateTime now,
            @Param("noShowCutoff") OffsetDateTime noShowCutoff,
            @Param("terminalStatuses") Collection<ApplicationStatus> terminalStatuses);

    @Query(
            "SELECT new com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository$ReminderCandidateRow("
                    + "sch.id, round.id, app.id, app.jobId, app.userId, round.name, round.interviewerEmail, "
                    + "slot.startAt, slot.endAt, sch.meetUrl, sch.reminded24hAt, sch.reminded1hAt) "
                    + "FROM InterviewSchedule sch "
                    + "JOIN InterviewSlot slot ON slot.id = sch.slotId "
                    + "JOIN InterviewRound round ON round.id = sch.roundId "
                    + "JOIN Application app ON app.id = round.applicationId "
                    + "WHERE sch.status = com.rikkei.jobs.recruitment.model.InterviewScheduleStatus.SCHEDULED "
                    + "AND slot.startAt > :now "
                    + "AND slot.startAt <= :cutoff24h "
                    + "AND (sch.reminded24hAt IS NULL OR sch.reminded1hAt IS NULL) "
                    + "AND app.status NOT IN :terminalStatuses "
                    + "AND round.result = com.rikkei.jobs.recruitment.model.InterviewResult.PENDING "
                    + "ORDER BY slot.startAt ASC, sch.id ASC")
    List<ReminderCandidateRow> findDueReminderCandidates(
            @Param("now") OffsetDateTime now,
            @Param("cutoff24h") OffsetDateTime cutoff24h,
            @Param("terminalStatuses") Collection<ApplicationStatus> terminalStatuses);
}
