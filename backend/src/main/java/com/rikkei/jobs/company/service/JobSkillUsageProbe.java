package com.rikkei.jobs.company.service;

import com.rikkei.jobs.assessment.service.SkillUsageProbe;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import org.springframework.stereotype.Component;

@Component
class JobSkillUsageProbe implements SkillUsageProbe {

    private final JobSkillRepository jobSkillRepository;

    JobSkillUsageProbe(JobSkillRepository jobSkillRepository) {
        this.jobSkillRepository = jobSkillRepository;
    }

    @Override
    public boolean isSkillInUse(Integer skillId) {
        return jobSkillRepository.existsBySkillId(skillId);
    }
}
