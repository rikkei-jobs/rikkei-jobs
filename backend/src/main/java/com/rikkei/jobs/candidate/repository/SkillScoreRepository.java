package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.SkillScoreId;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SkillScoreRepository extends JpaRepository<SkillScore, SkillScoreId> {

    List<SkillScore> findByUserId(Long userId);

    List<SkillScore> findByUserIdIn(Collection<Long> userIds);

    /** NT-12: a skill with scores must be deactivated instead of hard-deleted. */
    boolean existsBySkillId(Integer skillId);

    /** NT-12: distinct candidates whose composite score a weight change must recompute. */
    @Query("SELECT DISTINCT s.userId FROM SkillScore s WHERE s.skillId IN :skillIds")
    java.util.List<Long> findDistinctUserIdsBySkillIdIn(Collection<Integer> skillIds);
}
