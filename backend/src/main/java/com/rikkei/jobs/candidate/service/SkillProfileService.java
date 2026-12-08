package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.EvidenceDto;
import com.rikkei.jobs.candidate.dto.OverallCompetencyDto;
import com.rikkei.jobs.candidate.dto.SkillProfileItemDto;
import com.rikkei.jobs.candidate.dto.SkillSourceContributionDto;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads the Skill Profile of a candidate, enforcing profile visibility and D6 role ownership. */
@Service
public class SkillProfileService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy hồ sơ năng lực";

    private final SkillScoreRepository skillScoreRepository;
    private final SkillEvidenceRepository skillEvidenceRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final SkillCatalogService skillCatalogService;
    private final CompositeCompetencyService compositeCompetencyService;

    public SkillProfileService(
            SkillScoreRepository skillScoreRepository,
            SkillEvidenceRepository skillEvidenceRepository,
            CandidateProfileRepository candidateProfileRepository,
            SkillCatalogService skillCatalogService,
            CompositeCompetencyService compositeCompetencyService) {
        this.skillScoreRepository = skillScoreRepository;
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.candidateProfileRepository = candidateProfileRepository;
        this.skillCatalogService = skillCatalogService;
        this.compositeCompetencyService = compositeCompetencyService;
    }

    /** Returns the skills of targetUserId as seen by viewerUserId acting as a candidate. */
    @Transactional(readOnly = true)
    public List<SkillProfileItemDto> getSkills(Long viewerUserId, Long targetUserId) {
        return getSkills(viewerUserId, OwnershipGuard.ROLE_CANDIDATE, targetUserId);
    }

    /** CANDIDATE can only see their own profile. HR can only see public profiles. */
    @Transactional(readOnly = true)
    public List<SkillProfileItemDto> getSkills(
            Long viewerUserId, String viewerRole, Long targetUserId) {

        boolean isSelf =
                OwnershipGuard.requireSelfOrRoles(
                        viewerUserId,
                        viewerRole,
                        targetUserId,
                        Set.of(OwnershipGuard.ROLE_CANDIDATE),
                        Set.of(OwnershipGuard.ROLE_HR),
                        NOT_FOUND_MESSAGE);

        if (!isSelf
                && !candidateProfileRepository.existsByUserIdAndPublicProfileTrue(targetUserId)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        List<SkillScore> scores = skillScoreRepository.findByUserId(targetUserId);

        Map<Integer, List<SkillEvidence>> evidencesBySkill =
                skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(targetUserId).stream()
                        .collect(Collectors.groupingBy(SkillEvidence::getSkillId));

        Map<Integer, SkillDto> skills =
                skillCatalogService.findByIds(scores.stream().map(SkillScore::getSkillId).toList());

        // Lấy điểm đóng góp của từng nguồn cho từng kỹ năng.
        List<Integer> skillIds = scores.stream().map(SkillScore::getSkillId).toList();

        Map<Integer, List<SkillSourceContributionDto>> contributionsBySkill =
                compositeCompetencyService.getSourceContributions(targetUserId, skillIds);

        // Lấy những kỹ năng đang có điểm chỉnh thủ công từ admin.
        Set<Integer> manuallyAdjustedSkillIds =
                compositeCompetencyService.getActiveAdjustmentSkillIds(targetUserId);

        return scores.stream()
                .filter(score -> skills.containsKey(score.getSkillId()))
                .map(
                        score ->
                                toItem(
                                        score,
                                        skills.get(score.getSkillId()),
                                        evidencesBySkill,
                                        contributionsBySkill,
                                        manuallyAdjustedSkillIds))
                .sorted(
                        Comparator.comparing((SkillProfileItemDto item) -> item.skill().group())
                                .thenComparing(
                                        SkillProfileItemDto::verifiedScore,
                                        Comparator.nullsLast(Comparator.reverseOrder()))
                                .thenComparing(item -> item.skill().code()))
                .toList();
    }

    /** Returns the overall competency score of a candidate. */
    @Transactional(readOnly = true)
    public OverallCompetencyDto getOverallCompetency(
            Long viewerUserId, String viewerRole, Long targetUserId) {

        boolean isSelf =
                OwnershipGuard.requireSelfOrRoles(
                        viewerUserId,
                        viewerRole,
                        targetUserId,
                        Set.of(OwnershipGuard.ROLE_CANDIDATE),
                        Set.of(OwnershipGuard.ROLE_HR),
                        NOT_FOUND_MESSAGE);

        if (!isSelf
                && !candidateProfileRepository.existsByUserIdAndPublicProfileTrue(targetUserId)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        BigDecimal score =
                compositeCompetencyService.calculateOverallScore(targetUserId).orElse(null);

        return new OverallCompetencyDto(
                score, score == null ? null : SkillLevel.fromScore(score).name());
    }

    private static SkillProfileItemDto toItem(
            SkillScore score,
            SkillDto skill,
            Map<Integer, List<SkillEvidence>> evidencesBySkill,
            Map<Integer, List<SkillSourceContributionDto>> contributionsBySkill,
            Set<Integer> manuallyAdjustedSkillIds) {

        List<EvidenceDto> evidences =
                evidencesBySkill.getOrDefault(score.getSkillId(), List.of()).stream()
                        .map(SkillProfileService::toEvidence)
                        .toList();

        return new SkillProfileItemDto(
                skill,
                score.getVerifiedScore(),
                score.getSelfScore(),
                score.getLevel() == null ? null : score.getLevel().name(),
                evidences,
                contributionsBySkill.getOrDefault(score.getSkillId(), List.of()),
                manuallyAdjustedSkillIds.contains(score.getSkillId()));
    }

    private static EvidenceDto toEvidence(SkillEvidence evidence) {
        return new EvidenceDto(
                evidence.getSource().name(),
                evidence.getTitle(),
                evidence.getScore(),
                evidence.getRecordedAt(),
                evidence.isVerified());
    }
}
