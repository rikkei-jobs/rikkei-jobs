package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA Repository for Application entities. */
public interface ApplicationRepository
        extends JpaRepository<Application, Long>, JpaSpecificationExecutor<Application> {

    /**
     * Acquires a pessimistic write lock on the parent application row for monotonic round_no and
     * canonical AB-BA lock ordering across UT-02 and UT-07.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Application a WHERE a.id = :id")
    Optional<Application> findByIdForUpdate(@Param("id") Long id);

    /** Checks whether the candidate has an open/active application for this job. */
    boolean existsByJobIdAndUserIdAndStatusIn(
            Long jobId, Long userId, Collection<ApplicationStatus> statuses);

    /** Checks whether the candidate has ever applied to this job. */
    boolean existsByJobIdAndUserId(Long jobId, Long userId);

    /**
     * Retrieves all applications for a candidate ordered newest-first (used by UT-07 offer list).
     */
    List<Application> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    /** Retrieves paginated applications belonging to a candidate. */
    Page<Application> findByUserId(Long userId, Pageable pageable);

    /** Retrieves paginated applications belonging to a candidate filtered by status. */
    Page<Application> findByUserIdAndStatus(
            Long userId, ApplicationStatus status, Pageable pageable);

    /**
     * Verifies ownership and retrieves application, preventing horizontal privilege escalation
     * (IDOR).
     */
    Optional<Application> findByIdAndUserId(Long id, Long userId);

    /** Retrieves paginated applications for a job (HR read-only view). */
    Page<Application> findByJobId(Long jobId, Pageable pageable);

    /** Retrieves paginated applications for a job filtered by status (HR read-only view). */
    Page<Application> findByJobIdAndStatus(Long jobId, ApplicationStatus status, Pageable pageable);

    Optional<Application> findByIdAndJobId(Long id, Long jobId);

    boolean existsByIdAndUserId(Long id, Long userId);

    Optional<Application> findByJobIdAndUserIdAndStatus(
            Long jobId, Long userId, ApplicationStatus status);

    List<Application> findByJobIdInAndStatus(Collection<Long> jobIds, ApplicationStatus status);

    @Query(
            "SELECT a.jobId, a.status, COUNT(a) FROM Application a "
                    + "WHERE a.jobId IN :jobIds "
                    + "AND a.status IN :statuses "
                    + "GROUP BY a.jobId, a.status")
    List<Object[]> countByJobIdInAndStatusInGrouped(
            @Param("jobIds") Set<Long> jobIds,
            @Param("statuses") Collection<ApplicationStatus> statuses);

    /**
     * Loads all active Kanban applications for a job along with the earliest upcoming interview
     * timestamp in a single intra-module SQL query using {@code idx_applications_job_status}.
     */
    @Query(
            value =
                    """
                    SELECT a.id AS applicationId,
                           a.user_id AS candidateUserId,
                           a.status AS status,
                           a.created_at AS appliedAt,
                           COALESCE(
                                   (SELECT MIN(sl.start_at)
                                    FROM interview_rounds ir
                                    JOIN interview_schedules isch ON isch.round_id = ir.id
                                        AND isch.status = 'SCHEDULED'
                                    JOIN interview_slots sl ON sl.id = isch.slot_id
                                    WHERE ir.application_id = a.id
                                      AND sl.start_at > :now),
                                   (SELECT MIN(ir2.scheduled_at)
                                    FROM interview_rounds ir2
                                    WHERE ir2.application_id = a.id
                                      AND ir2.scheduled_at > :now
                                      AND ir2.result = 'PENDING')
                           ) AS nextInterviewAt
                    FROM applications a
                    WHERE a.job_id = :jobId
                      AND a.status IN ('SUBMITTED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED')
                    ORDER BY a.status ASC, a.created_at DESC, a.id DESC
                    """,
            nativeQuery = true)
    List<BoardApplicationProjection> findBoardRowsByJobId(
            @Param("jobId") Long jobId, @Param("now") OffsetDateTime now);

    /** UT-03: checks whether candidate has applied to any JD owned by HR's company. */
    boolean existsByUserIdAndJobIdIn(Long userId, Collection<Long> jobIds);

    /** UT-03: batch lookup of candidates who applied to at least one JD in {@code jobIds}. */
    @Query(
            "SELECT DISTINCT a.userId FROM Application a"
                    + " WHERE a.userId IN :userIds AND a.jobId IN :jobIds")
    List<Long> findDistinctUserIdsByUserIdInAndJobIdIn(
            @Param("userIds") Collection<Long> userIds, @Param("jobIds") Collection<Long> jobIds);

    /** UT-05: SQL GROUP BY count of submitted applications by job_id within [fromTs, toTs]. */
    @Query(
            value =
                    """
                    SELECT a.job_id, COUNT(a.id)
                    FROM applications a
                    WHERE a.job_id IN :jobIds
                      AND a.created_at >= :fromTs
                      AND a.created_at <= :toTs
                    GROUP BY a.job_id
                    """,
            nativeQuery = true)
    List<Object[]> countCreatedByJobBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs);

    /**
     * UT-05: course-filtered SQL GROUP BY count of applications by job_id within [fromTs, toTs].
     */
    @Query(
            value =
                    """
                    SELECT a.job_id, COUNT(a.id)
                    FROM applications a
                    WHERE a.job_id IN :jobIds
                      AND a.user_id IN :userIds
                      AND a.created_at >= :fromTs
                      AND a.created_at <= :toTs
                    GROUP BY a.job_id
                    """,
            nativeQuery = true)
    List<Object[]> countCreatedByJobAndUsersBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("userIds") Collection<Long> userIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs);

    /** UT-05: SQL GROUP BY count of applications by calendar day within [fromTs, toTs]. */
    @Query(
            value =
                    """
                    SELECT CAST(a.created_at AT TIME ZONE :zoneId AS DATE) AS report_day, COUNT(a.id)
                    FROM applications a
                    WHERE a.job_id IN :jobIds
                      AND a.created_at >= :fromTs
                      AND a.created_at <= :toTs
                    GROUP BY report_day
                    ORDER BY report_day ASC
                    """,
            nativeQuery = true)
    List<Object[]> countCreatedByDayBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs,
            @Param("zoneId") String zoneId);

    /**
     * UT-05: course-filtered SQL GROUP BY count of applications by calendar day within [fromTs,
     * toTs].
     */
    @Query(
            value =
                    """
                    SELECT CAST(a.created_at AT TIME ZONE :zoneId AS DATE) AS report_day, COUNT(a.id)
                    FROM applications a
                    WHERE a.job_id IN :jobIds
                      AND a.user_id IN :userIds
                      AND a.created_at >= :fromTs
                      AND a.created_at <= :toTs
                    GROUP BY report_day
                    ORDER BY report_day ASC
                    """,
            nativeQuery = true)
    List<Object[]> countCreatedByDayAndUsersBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("userIds") Collection<Long> userIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs,
            @Param("zoneId") String zoneId);
}
