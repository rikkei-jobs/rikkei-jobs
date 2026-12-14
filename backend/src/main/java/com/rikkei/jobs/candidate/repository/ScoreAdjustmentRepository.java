package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.ScoreAdjustment;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ScoreAdjustmentRepository extends JpaRepository<ScoreAdjustment, Long> {

    List<ScoreAdjustment> findByUserIdAndRemovedAtIsNull(Long userId);

    Optional<ScoreAdjustment> findByUserIdAndSkillIdAndRemovedAtIsNull(
            Long userId, Integer skillId);
}
