package com.rikkei.jobs.assessment.repository;

import com.rikkei.jobs.assessment.model.Evaluation;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface EvaluationRepository extends JpaRepository<Evaluation, Long> {
    List<Evaluation> findAllByMentorIdAndContext(Long mentorId, EvaluationContext context);

    List<Evaluation> findAllByUserIdAndStatusOrderBySubmittedAtDesc(
            Long userId, EvaluationStatus evaluationStatus);

    boolean existsByMentorIdAndContextAndUserIdAndBatchId(
            Long mentorId, EvaluationContext context, Long userId, String batchId);

    boolean existsByMentorIdAndContextAndUserIdAndInterviewRoundId(
            Long mentorId, EvaluationContext context, Long userId, Long interviewRoundId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT e FROM Evaluation e WHERE e.id = :id")
    Optional<Evaluation> findByIdForUpdate(@Param("id") Long id);

    @Query(
            value =
                    "SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))) AS advisory_lock",
            nativeQuery = true)
    Integer acquireCreateLock(@Param("lockKey") String lockKey);

    @Query(
            """
            SELECT DISTINCT e
            FROM Evaluation e
            LEFT JOIN FETCH e.template t
            LEFT JOIN FETCH e.scores s
            LEFT JOIN FETCH s.criterion c
            LEFT JOIN FETCH c.skill sk
            WHERE e.userId = :userId AND e.status = :status
            ORDER BY e.submittedAt DESC
            """)
    List<Evaluation> findSubmittedWithDetails(
            @Param("userId") Long userId, @Param("status") EvaluationStatus status);

    @Query(
            """
            SELECT DISTINCT e
            FROM Evaluation e
            LEFT JOIN FETCH e.template
            LEFT JOIN FETCH e.scores s
            LEFT JOIN FETCH s.criterion c
            LEFT JOIN FETCH c.skill
            WHERE e.id = :evaluationId
            """)
    Optional<Evaluation> findByIdWithDetails(@Param("evaluationId") Long evaluationId);

    Optional<Evaluation> findFirstByUserIdAndBatchIdAndContextAndStatusOrderBySubmittedAtDesc(
            Long userId, String batchId, EvaluationContext context, EvaluationStatus status);
}
