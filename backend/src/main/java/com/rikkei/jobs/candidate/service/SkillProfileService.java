package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.EvidenceDto;
import com.rikkei.jobs.candidate.dto.OverallCompetencyDto;
import com.rikkei.jobs.candidate.dto.SkillProfileItemDto;
import com.rikkei.jobs.candidate.dto.SkillSourceContributionDto;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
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
@Transactional(readOnly = true)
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
    public List<SkillProfileItemDto> getSkills(Long viewerUserId, Long targetUserId) {
        return getSkills(viewerUserId, OwnershipGuard.ROLE_CANDIDATE, targetUserId);
    }

    /**
     * Returns the skills of {@code targetUserId} as seen by {@code viewerUserId} with {@code
     * viewerRole}. Under Team Lead D6: CANDIDATE sees only their own profile (other candidates ->
     * 404 even if published); HR sees only recruiter-visible profiles ({@code is_public = true} AND
     * {@code visibility = PUBLIC} -> 200, otherwise 404).
     */
    public List<SkillProfileItemDto> getSkills(
            Long viewerUserId, String viewerRole, Long targetUserId) {
        boolean isSelf = requireViewerAccess(viewerUserId, viewerRole, targetUserId);

        if (!isSelf
                && !candidateProfileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        targetUserId, ProfileVisibility.PUBLIC)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        return loadSkillItemsForUser(targetUserId);
    }

    /**
     * Loads and sorts the complete Skill Profile items (including source contributions and manual
     * adjustment flags) for {@code targetUserId}. Shared by {@link #getSkills} and {@link
     * StaffProfileReviewService#preview} so staff and recruiter views remain identical.
     */
    public List<SkillProfileItemDto> loadSkillItemsForUser(Long targetUserId) {
        List<SkillScore> scores = skillScoreRepository.findByUserId(targetUserId);

        Map<Integer, List<SkillEvidence>> evidencesBySkill =
                skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(targetUserId).stream()
                        .collect(Collectors.groupingBy(SkillEvidence::getSkillId));

        List<Integer> skillIds = scores.stream().map(SkillScore::getSkillId).toList();
        Map<Integer, SkillDto> skills = skillCatalogService.findByIds(skillIds);
        Map<Integer, List<SkillSourceContributionDto>> contributionsBySkill =
                compositeCompetencyService.getSourceContributions(targetUserId, skillIds);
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

    /** Returns the overall competency score of a candidate, enforcing HS-05 two-key visibility. */
    public OverallCompetencyDto getOverallCompetency(
            Long viewerUserId, String viewerRole, Long targetUserId) {
        boolean isSelf = requireViewerAccess(viewerUserId, viewerRole, targetUserId);

        if (!isSelf
                && !candidateProfileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        targetUserId, ProfileVisibility.PUBLIC)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        BigDecimal score =
                compositeCompetencyService.calculateOverallScore(targetUserId).orElse(null);

        return new OverallCompetencyDto(
                score, score == null ? null : SkillLevel.fromScore(score).name());
    }

    private static boolean requireViewerAccess(
            Long viewerUserId, String viewerRole, Long targetUserId) {
        return OwnershipGuard.requireSelfOrRoles(
                viewerUserId,
                viewerRole,
                targetUserId,
                Set.of(OwnershipGuard.ROLE_CANDIDATE),
                Set.of(OwnershipGuard.ROLE_HR),
                NOT_FOUND_MESSAGE);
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
                evidence.getId(),
                evidence.getSource().name(),
                evidence.getTitle(),
                evidence.getScore(),
                evidence.getRecordedAt(),
                evidence.isVerified());
    }
}
