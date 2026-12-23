package com.rikkei.jobs.ai.repository;

import com.rikkei.jobs.ai.model.PracticeQuestion;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for AI-03 generated questions and their evaluation results. */
public interface PracticeQuestionRepository extends JpaRepository<PracticeQuestion, Long> {

    record AnsweredCount(Long practiceId, long answeredCount) {}

    @Query(
            "SELECT q FROM PracticeQuestion q WHERE q.practiceId = :practiceId ORDER BY q.qOrder ASC")
    List<PracticeQuestion> findByPracticeIdOrderByQOrderAsc(@Param("practiceId") Long practiceId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT q FROM PracticeQuestion q WHERE q.id = :id AND q.practiceId = :practiceId")
    Optional<PracticeQuestion> findByIdAndPracticeIdForUpdate(
            @Param("id") Long id, @Param("practiceId") Long practiceId);

    @Query(
            "SELECT new com.rikkei.jobs.ai.repository.PracticeQuestionRepository$AnsweredCount("
                    + "q.practiceId, COUNT(q)) "
                    + "FROM PracticeQuestion q "
                    + "WHERE q.practiceId IN :practiceIds AND q.score IS NOT NULL "
                    + "GROUP BY q.practiceId")
    List<AnsweredCount> countAnsweredByPracticeIdIn(
            @Param("practiceIds") Collection<Long> practiceIds);
}
