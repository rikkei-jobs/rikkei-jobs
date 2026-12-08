package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.ScoreAdjustment;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ScoreAdjustmentRepository
    extends JpaRepository<ScoreAdjustment, Long> {

    List<ScoreAdjustment> findByUserIdAndRemovedAtIsNull(Long userId);
}
