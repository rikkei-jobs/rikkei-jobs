package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.ProfileEditResponse;
import com.rikkei.jobs.candidate.dto.SkillProfileItemDto;
import com.rikkei.jobs.candidate.dto.StaffProfilePreviewResponse;
import com.rikkei.jobs.candidate.dto.StaffSelfDeclaredEditRequest;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.ProfileEdit;
import com.rikkei.jobs.candidate.model.ProfileEditField;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.SkillScoreId;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileEditRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * HS-06 staff review screen backing service: recruiter-identical preview (contacts masked) and
 * corrections limited to candidate-written self-declared fields. Verified scores are never touched
 * here; every correction writes one {@code profile_edits} audit row.
 */
@Service
public class StaffProfileReviewService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy hồ sơ ứng viên";
    private static final String SELF_TITLE = "Tự khai";
    private static final int MAX_HEADLINE_LENGTH = 200;
    private static final int MAX_SUMMARY_LENGTH = 2000;
    private static final int MAX_REASON_LENGTH = 500;
    private static final BigDecimal MAX_SELF_SCORE = new BigDecimal("100");

    private final CandidateProfileRepository profileRepository;
    private final ProfileReviewRepository reviewRepository;
    private final ProfileEditRepository editRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillEvidenceRepository skillEvidenceRepository;
    private final SkillCatalogService skillCatalogService;
    private final EducationService educationService;
    private final CertificateService certificateService;
    private final SkillRecomputeService skillRecomputeService;
    private final CandidateSkillLockService candidateSkillLockService;
    private final Clock clock;

    public StaffProfileReviewService(
            CandidateProfileRepository profileRepository,
            ProfileReviewRepository reviewRepository,
            ProfileEditRepository editRepository,
            SkillScoreRepository skillScoreRepository,
            SkillEvidenceRepository skillEvidenceRepository,
            SkillCatalogService skillCatalogService,
            EducationService educationService,
            CertificateService certificateService,
            SkillRecomputeService skillRecomputeService,
            CandidateSkillLockService candidateSkillLockService,
            Clock clock) {
        this.profileRepository = profileRepository;
        this.reviewRepository = reviewRepository;
        this.editRepository = editRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.skillCatalogService = skillCatalogService;
        this.educationService = educationService;
        this.certificateService = certificateService;
        this.skillRecomputeService = skillRecomputeService;
        this.candidateSkillLockService = candidateSkillLockService;
        this.clock = clock;
    }

    /** Builds the recruiter-identical preview; email/phone/address never leave the server. */
    @Transactional(readOnly = true)
    public StaffProfilePreviewResponse preview(Long userId) {
        CandidateProfile profile = requireProfile(userId);
        List<SkillScore> scores = skillScoreRepository.findByUserId(userId);
        Map<Integer, List<SkillEvidence>> evidencesBySkill =
                skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(userId).stream()
                        .collect(Collectors.groupingBy(SkillEvidence::getSkillId));
        Map<Integer, SkillDto> skills =
                skillCatalogService.findByIds(scores.stream().map(SkillScore::getSkillId).toList());
        List<SkillProfileItemDto> items =
                scores.stream()
                        .filter(score -> skills.containsKey(score.getSkillId()))
                        .map(
                                score ->
                                        SkillProfileService.toItem(
                                                score,
                                                skills.get(score.getSkillId()),
                                                evidencesBySkill))
                        .sorted(
                                Comparator.comparing((SkillProfileItemDto i) -> i.skill().group())
                                        .thenComparing(
                                                SkillProfileItemDto::verifiedScore,
                                                Comparator.nullsLast(Comparator.reverseOrder()))
                                        .thenComparing(i -> i.skill().code()))
                        .toList();
        long rejectedTimes =
                reviewRepository
                        .countByUserIdsAndAction(List.of(userId), ProfileReviewAction.REJECT)
                        .stream()
                        .mapToLong(ProfileReviewRepository.RejectionCount::getCnt)
                        .sum();
        List<ProfileEditResponse> edits =
                editRepository.findByUserIdOrderByCreatedAtDescIdDesc(userId).stream()
                        .map(
                                edit ->
                                        new ProfileEditResponse(
                                                edit.getId(),
                                                edit.getField().name(),
                                                edit.getOldValue(),
                                                edit.getNewValue(),
                                                edit.getReason(),
                                                edit.getStaffId(),
                                                edit.getCreatedAt()))
                        .toList();
        return new StaffProfilePreviewResponse(
                profile.getUserId(),
                ProfileReviewQueueService.displayName(profile),
                profile.getDob(),
                profile.getGender(),
                profile.getHeadline(),
                profile.getSummary(),
                profile.getProgram(),
                profile.getClassCode(),
                profile.getCourseName(),
                profile.getAvatarUrl(),
                profile.getVisibility().name(),
                profile.isVisibleToRecruiters(),
                profile.getConsentAt(),
                rejectedTimes,
                items,
                educationService.list(userId),
                certificateService.list(userId),
                edits);
    }

    /**
     * Applies one staff correction. Only HEADLINE/SUMMARY/SELF_SKILL are writable; any other field
     * (including verified-score attempts) is rejected with 400.
     */
    @Transactional(rollbackFor = Exception.class)
    public StaffProfilePreviewResponse editSelfDeclared(
            Long staffId, Long userId, StaffSelfDeclaredEditRequest request) {
        String reason = request == null || request.reason() == null ? "" : request.reason().trim();
        if (reason.isBlank()) {
            throw new ValidationException("Lý do sửa hồ sơ không được để trống");
        }
        if (reason.length() > MAX_REASON_LENGTH) {
            throw new ValidationException("Lý do sửa hồ sơ tối đa 500 ký tự");
        }
        ProfileEditField field = parseField(request.field());
        OffsetDateTime now = OffsetDateTime.now(clock);
        switch (field) {
            case HEADLINE -> {
                String newValue = trimToNull(request.value());
                if (newValue != null && newValue.length() > MAX_HEADLINE_LENGTH) {
                    throw new ValidationException("Tiêu đề nghề nghiệp tối đa 200 ký tự");
                }
                CandidateProfile profile = requireProfile(userId);
                String oldValue = profile.getHeadline();
                profile.updateHeadlineByStaff(newValue, now);
                // Flush versioned update before writing audit history so optimistic lock conflicts
                // fail fast with 409 and roll back profile_edits.
                profileRepository.saveAndFlush(profile);
                saveEdit(userId, field, oldValue, newValue, reason, staffId, now);
            }
            case SUMMARY -> {
                String newValue = trimToNull(request.value());
                if (newValue != null && newValue.length() > MAX_SUMMARY_LENGTH) {
                    throw new ValidationException("Giới thiệu bản thân tối đa 2000 ký tự");
                }
                CandidateProfile profile = requireProfile(userId);
                String oldValue = profile.getSummary();
                profile.updateSummaryByStaff(newValue, now);
                profileRepository.saveAndFlush(profile);
                saveEdit(userId, field, oldValue, newValue, reason, staffId, now);
            }
            case SELF_SKILL -> editSelfSkill(userId, request, reason, staffId, now);
        }
        return preview(userId);
    }

    private void editSelfSkill(
            Long userId,
            StaffSelfDeclaredEditRequest request,
            String reason,
            Long staffId,
            OffsetDateTime now) {
        if (request.skillId() == null) {
            throw new ValidationException("Kỹ năng tự khai cần mã kỹ năng");
        }
        BigDecimal newScore = parseSelfScore(request.value());
        Map<Integer, SkillDto> catalogue =
                skillCatalogService.findByIds(List.of(request.skillId()));
        if (!catalogue.containsKey(request.skillId())) {
            throw new ValidationException("Kỹ năng không tồn tại: " + request.skillId());
        }
        requireProfile(userId);
        // Serialize skill evidence writes per candidate with SkillRecomputeService /
        // SelfAssessmentService.
        candidateSkillLockService.acquireUserLock(userId);
        SkillScore score =
                skillScoreRepository
                        .findById(new SkillScoreId(userId, request.skillId()))
                        .orElse(null);
        String oldValue =
                score == null || score.getSelfScore() == null
                        ? null
                        : score.getSelfScore().setScale(2, RoundingMode.HALF_UP).toPlainString();
        // Verified evidence and verified_score stay untouched: only the SELF row changes.
        skillEvidenceRepository.deleteByUserIdAndSourceAndSkillIdIn(
                userId, EvidenceSource.SELF, List.of(request.skillId()));
        skillEvidenceRepository.save(
                new SkillEvidence(
                        userId,
                        request.skillId(),
                        EvidenceSource.SELF,
                        null,
                        SELF_TITLE,
                        newScore,
                        BigDecimal.ONE,
                        now,
                        false));
        skillRecomputeService.recomputeSkills(userId);
        saveEdit(
                userId,
                ProfileEditField.SELF_SKILL,
                oldValue,
                newScore.toPlainString(),
                reason,
                staffId,
                now);
    }

    private void saveEdit(
            Long userId,
            ProfileEditField field,
            String oldValue,
            String newValue,
            String reason,
            Long staffId,
            OffsetDateTime now) {
        editRepository.save(
                new ProfileEdit(userId, field, oldValue, newValue, reason, staffId, now));
    }

    private CandidateProfile requireProfile(Long userId) {
        return profileRepository
                .findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
    }

    private static ProfileEditField parseField(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException("Trường cần sửa không được để trống");
        }
        try {
            return ProfileEditField.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new ValidationException(
                    "Chỉ được sửa phần tự khai (HEADLINE, SUMMARY, SELF_SKILL)");
        }
    }

    private static BigDecimal parseSelfScore(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException("Điểm tự khai không được để trống");
        }
        final BigDecimal value;
        try {
            value = new BigDecimal(raw.trim());
        } catch (NumberFormatException ex) {
            throw new ValidationException("Điểm tự khai phải là số trong khoảng 0 đến 100");
        }
        if (value.compareTo(BigDecimal.ZERO) < 0 || value.compareTo(MAX_SELF_SCORE) > 0) {
            throw new ValidationException("Điểm tự khai phải nằm trong khoảng 0 đến 100");
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
