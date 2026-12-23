package com.rikkei.jobs.learning.service;

import com.rikkei.jobs.assessment.service.SkillUsageProbe;
import com.rikkei.jobs.learning.repository.EnrollmentRepository;
import com.rikkei.jobs.learning.repository.LearningPathStepRepository;
import com.rikkei.jobs.learning.repository.SkillCourseMappingRepository;
import org.springframework.stereotype.Component;

@Component
class LearningSkillUsageProbe implements SkillUsageProbe {

    private final SkillCourseMappingRepository skillCourseMappingRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final LearningPathStepRepository learningPathStepRepository;

    LearningSkillUsageProbe(
            SkillCourseMappingRepository skillCourseMappingRepository,
            EnrollmentRepository enrollmentRepository,
            LearningPathStepRepository learningPathStepRepository) {
        this.skillCourseMappingRepository = skillCourseMappingRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.learningPathStepRepository = learningPathStepRepository;
    }

    @Override
    public boolean isSkillInUse(Integer skillId) {
        return skillCourseMappingRepository.existsBySkillId(skillId)
                || enrollmentRepository.existsBySkillId(skillId)
                || learningPathStepRepository.existsBySkillId(skillId);
    }
}
