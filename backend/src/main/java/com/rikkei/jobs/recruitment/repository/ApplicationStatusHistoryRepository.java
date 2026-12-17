package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.ApplicationStatusHistory;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA Repository for ApplicationStatusHistory entities. */
public interface ApplicationStatusHistoryRepository
        extends JpaRepository<ApplicationStatusHistory, Long> {

    /** Retrieves all history transitions for an application in ascending chronological order. */
    List<ApplicationStatusHistory> findByApplicationIdOrderByCreatedAtAscIdAsc(Long applicationId);

    /**
     * UT-05: SQL GROUP BY count of distinct applications reaching INTERVIEW / OFFER / HIRED per job
     * within [fromTs, toTs].
     */
    @Query(
            value =
                    """
                    SELECT a.job_id, ash.to_status, COUNT(DISTINCT ash.application_id)
                    FROM application_status_history ash
                    JOIN applications a ON a.id = ash.application_id
                    WHERE a.job_id IN :jobIds
                      AND ash.to_status IN ('INTERVIEW', 'OFFER', 'HIRED')
                      AND ash.created_at >= :fromTs
                      AND ash.created_at <= :toTs
                    GROUP BY a.job_id, ash.to_status
                    """,
            nativeQuery = true)
    List<Object[]> countDistinctStageByJobBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs);

    /**
     * UT-05: course-filtered SQL GROUP BY count of distinct applications reaching INTERVIEW / OFFER
     * / HIRED per job within [fromTs, toTs].
     */
    @Query(
            value =
                    """
                    SELECT a.job_id, ash.to_status, COUNT(DISTINCT ash.application_id)
                    FROM application_status_history ash
                    JOIN applications a ON a.id = ash.application_id
                    WHERE a.job_id IN :jobIds
                      AND a.user_id IN :userIds
                      AND ash.to_status IN ('INTERVIEW', 'OFFER', 'HIRED')
                      AND ash.created_at >= :fromTs
                      AND ash.created_at <= :toTs
                    GROUP BY a.job_id, ash.to_status
                    """,
            nativeQuery = true)
    List<Object[]> countDistinctStageByJobAndUsersBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("userIds") Collection<Long> userIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs);

    /**
     * UT-05: SQL GROUP BY count of distinct applications reaching INTERVIEW / OFFER / HIRED by
     * calendar day within [fromTs, toTs].
     */
    @Query(
            value =
                    """
                    SELECT CAST(ash.created_at AT TIME ZONE :zoneId AS DATE) AS report_day,
                           ash.to_status,
                           COUNT(DISTINCT ash.application_id)
                    FROM application_status_history ash
                    JOIN applications a ON a.id = ash.application_id
                    WHERE a.job_id IN :jobIds
                      AND ash.to_status IN ('INTERVIEW', 'OFFER', 'HIRED')
                      AND ash.created_at >= :fromTs
                      AND ash.created_at <= :toTs
                    GROUP BY report_day, ash.to_status
                    ORDER BY report_day ASC
                    """,
            nativeQuery = true)
    List<Object[]> countDistinctStageByDayBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs,
            @Param("zoneId") String zoneId);

    /**
     * UT-05: course-filtered SQL GROUP BY count of distinct applications reaching INTERVIEW / OFFER
     * / HIRED by calendar day within [fromTs, toTs].
     */
    @Query(
            value =
                    """
                    SELECT CAST(ash.created_at AT TIME ZONE :zoneId AS DATE) AS report_day,
                           ash.to_status,
                           COUNT(DISTINCT ash.application_id)
                    FROM application_status_history ash
                    JOIN applications a ON a.id = ash.application_id
                    WHERE a.job_id IN :jobIds
                      AND a.user_id IN :userIds
                      AND ash.to_status IN ('INTERVIEW', 'OFFER', 'HIRED')
                      AND ash.created_at >= :fromTs
                      AND ash.created_at <= :toTs
                    GROUP BY report_day, ash.to_status
                    ORDER BY report_day ASC
                    """,
            nativeQuery = true)
    List<Object[]> countDistinctStageByDayAndUsersBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("userIds") Collection<Long> userIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs,
            @Param("zoneId") String zoneId);
}
