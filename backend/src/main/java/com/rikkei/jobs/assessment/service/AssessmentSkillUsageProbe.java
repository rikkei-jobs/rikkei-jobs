package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.repository.EvaluationCriteriaRepository;
import com.rikkei.jobs.assessment.repository.SelfAssessmentScoreRepository;
import org.springframework.stereotype.Component;

@Component
class AssessmentSkillUsageProbe implements SkillUsageProbe {

    private final EvaluationCriteriaRepository evaluationCriteriaRepository;
    private final SelfAssessmentScoreRepository selfAssessmentScoreRepository;

    AssessmentSkillUsageProbe(
            EvaluationCriteriaRepository evaluationCriteriaRepository,
            SelfAssessmentScoreRepository selfAssessmentScoreRepository) {
        this.evaluationCriteriaRepository = evaluationCriteriaRepository;
        this.selfAssessmentScoreRepository = selfAssessmentScoreRepository;
    }

    @Override
    public boolean isSkillInUse(Integer skillId) {
        return evaluationCriteriaRepository.existsBySkillId(skillId)
                || selfAssessmentScoreRepository.existsBySkillId(skillId);
    }
}
