package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, Long> {

    List<Application> findByUserIdOrderByCreatedAtDesc(Long userId);

    @Query(
            """
            SELECT a FROM Application a
            WHERE (:jobId IS NULL OR a.jobId = :jobId)
              AND (:status IS NULL OR a.status = :status)
            ORDER BY a.createdAt DESC, a.id DESC
            """)
    Page<Application> findFiltered(
            @Param("jobId") Long jobId,
            @Param("status") ApplicationStatus status,
            Pageable pageable);

    @Query(
            """
            SELECT a FROM Application a
            WHERE a.jobId IN :jobIds
              AND (:jobId IS NULL OR a.jobId = :jobId)
              AND (:status IS NULL OR a.status = :status)
            ORDER BY a.createdAt DESC, a.id DESC
            """)
    Page<Application> findFilteredByJobIds(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("jobId") Long jobId,
            @Param("status") ApplicationStatus status,
            Pageable pageable);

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
                                      AND sl.start_at > CURRENT_TIMESTAMP),
                                   (SELECT MIN(ir2.scheduled_at)
                                    FROM interview_rounds ir2
                                    WHERE ir2.application_id = a.id
                                      AND ir2.scheduled_at > CURRENT_TIMESTAMP
                                      AND ir2.result = 'PENDING')
                           ) AS nextInterviewAt
                    FROM applications a
                    WHERE a.job_id = :jobId
                      AND a.status IN ('SUBMITTED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED')
                    ORDER BY a.status ASC, a.created_at DESC, a.id DESC
                    """,
            nativeQuery = true)
    List<BoardApplicationProjection> findBoardRowsByJobId(@Param("jobId") Long jobId);
}
