package com.rikkei.jobs.learning.repository;

import com.rikkei.jobs.learning.model.LearningPath;
import com.rikkei.jobs.learning.model.LearningPathStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Repository of the learning module {@code learning_paths} table (DT-03). */
public interface LearningPathRepository extends JpaRepository<LearningPath, Long> {

    Optional<LearningPath> findByUserIdAndStatus(Long userId, LearningPathStatus status);

    List<LearningPath> findByUserIdAndStatusOrderByCreatedAtDescIdDesc(
            Long userId, LearningPathStatus status);

    /**
     * Loads the candidate ACTIVE path with its ordered steps in one join fetch, so reads never
     * issue an N+1 query and never depend on an open entity manager outside the transaction.
     */
    @Query(
            "select p from LearningPath p left join fetch p.steps"
                    + " where p.userId = :userId and p.status = :status")
    Optional<LearningPath> findActiveWithStepsByUserId(
            @Param("userId") Long userId, @Param("status") LearningPathStatus status);
}
