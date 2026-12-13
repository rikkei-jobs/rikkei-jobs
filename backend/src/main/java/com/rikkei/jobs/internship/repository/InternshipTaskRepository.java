package com.rikkei.jobs.internship.repository;

import com.rikkei.jobs.internship.model.InternshipTask;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface InternshipTaskRepository extends JpaRepository<InternshipTask, Long> {

    List<InternshipTask> findByInternshipId(Long internshipId);

    List<InternshipTask> findByInternshipIdOrderByIdAsc(Long internshipId);

    List<InternshipTask> findByInternshipIdAndAcceptedAtIsNotNullOrderByAcceptedAtAsc(
            Long internshipId);

    @Query(
            value =
                    """
                SELECT COUNT(*) AS "acceptedTaskCount",
                       AVG(accepted_score) AS "averageAcceptedScore"
                FROM internship_tasks
                WHERE internship_id = :internshipId
                  AND accepted_at IS NOT NULL
                """,
            nativeQuery = true)
    InternshipTaskProgressProjection getProgressSummary(@Param("internshipId") Long internshipId);

    @Query(
            value =
                    """
                SELECT CAST(date_trunc('week', accepted_at AT TIME ZONE 'Asia/Ho_Chi_Minh') AS date) AS "weekStart",
                       COUNT(*) AS "taskCount"
                FROM internship_tasks
                WHERE internship_id = :internshipId
                  AND accepted_at IS NOT NULL
                GROUP BY date_trunc('week', accepted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')
                ORDER BY date_trunc('week', accepted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')
                """,
            nativeQuery = true)
    List<WeeklyAcceptedTaskProjection> findWeeklyAcceptedTaskCounts(
            @Param("internshipId") Long internshipId);
}
