package com.rikkei.jobs.company.repository;

import com.rikkei.jobs.company.model.JobView;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** SQL GROUP BY aggregations on {@code job_views} for UT-05 recruitment reports. */
public interface JobViewRepository extends JpaRepository<JobView, Long> {

    @Query(
            value =
                    """
                    SELECT jv.job_id, COUNT(jv.id)
                    FROM job_views jv
                    WHERE jv.job_id IN :jobIds
                      AND jv.viewed_at >= :fromTs
                      AND jv.viewed_at <= :toTs
                    GROUP BY jv.job_id
                    """,
            nativeQuery = true)
    List<Object[]> countViewsByJobBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs);

    @Query(
            value =
                    """
                    SELECT CAST(jv.viewed_at AT TIME ZONE :zoneId AS DATE) AS report_day, COUNT(jv.id)
                    FROM job_views jv
                    WHERE jv.job_id IN :jobIds
                      AND jv.viewed_at >= :fromTs
                      AND jv.viewed_at <= :toTs
                    GROUP BY report_day
                    ORDER BY report_day ASC
                    """,
            nativeQuery = true)
    List<Object[]> countViewsByDayBetween(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs,
            @Param("zoneId") String zoneId);
}
