package com.rikkei.jobs.learning.repository;

import com.rikkei.jobs.learning.model.LearningPathStep;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/** Repository of the learning module {@code learning_path_steps} table (DT-03). */
public interface LearningPathStepRepository extends JpaRepository<LearningPathStep, Long> {

    List<LearningPathStep> findByPathIdOrderByStepOrderAsc(Long pathId);

    List<LearningPathStep> findByPathIdIn(Collection<Long> pathIds);

    /** Steps of the given paths completed in a DT-02 refresh run, used for the done_at sync. */
    List<LearningPathStep> findByPathIdInAndLmsCourseIdIn(
            Collection<Long> pathIds, Collection<String> lmsCourseIds);

    boolean existsBySkillId(Integer skillId);
}
