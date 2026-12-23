package com.rikkei.jobs.assessment.repository;

import com.rikkei.jobs.assessment.model.SelfAssessmentScore;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SelfAssessmentScoreRepository extends JpaRepository<SelfAssessmentScore, Long> {

    boolean existsBySkillId(Integer skillId);
}
