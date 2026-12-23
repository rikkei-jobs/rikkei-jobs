package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.service.SkillUsageProbe;
import com.rikkei.jobs.candidate.repository.PositionSkillRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillMappingRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import org.springframework.stereotype.Component;

@Component
class CandidateSkillUsageProbe implements SkillUsageProbe {

    private final SkillEvidenceRepository skillEvidenceRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillMappingRepository skillMappingRepository;
    private final PositionSkillRepository positionSkillRepository;

    CandidateSkillUsageProbe(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillScoreRepository skillScoreRepository,
            SkillMappingRepository skillMappingRepository,
            PositionSkillRepository positionSkillRepository) {
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillMappingRepository = skillMappingRepository;
        this.positionSkillRepository = positionSkillRepository;
    }

    @Override
    public boolean isSkillInUse(Integer skillId) {
        return skillEvidenceRepository.existsBySkillId(skillId)
                || skillScoreRepository.existsBySkillId(skillId)
                || skillMappingRepository.existsBySkillId(skillId)
                || positionSkillRepository.existsBySkillId(skillId);
    }
}
