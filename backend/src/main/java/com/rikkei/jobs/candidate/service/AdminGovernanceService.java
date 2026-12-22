package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.AdminEvidenceRequest;
import com.rikkei.jobs.candidate.dto.AdminEvidenceResponse;
import com.rikkei.jobs.candidate.dto.AdminProfileRequest;
import com.rikkei.jobs.candidate.dto.CandidateProfileResponse;
import com.rikkei.jobs.candidate.dto.ChangeLogResponse;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ChangeLog;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ChangeLogRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * NT-12: reason-bearing ADMIN edits of profiles and evidences. Every actually-changed field writes
 * one {@code change_logs} row (entity, field, old/new value, mandatory reason, admin); an evidence
 * score change recomputes the candidate skill scores.
 */
@Service
@Transactional(readOnly = true)
public class AdminGovernanceService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final String PROFILE_NOT_FOUND = "Không tìm thấy hồ sơ ứng viên";
    private static final String EVIDENCE_NOT_FOUND = "Không tìm thấy bằng chứng";

    private final CandidateProfileRepository profileRepository;
    private final SkillEvidenceRepository evidenceRepository;
    private final ChangeLogRepository changeLogRepository;
    private final SkillRecomputeService skillRecomputeService;

    public AdminGovernanceService(
            CandidateProfileRepository profileRepository,
            SkillEvidenceRepository evidenceRepository,
            ChangeLogRepository changeLogRepository,
            SkillRecomputeService skillRecomputeService) {
        this.profileRepository = profileRepository;
        this.evidenceRepository = evidenceRepository;
        this.changeLogRepository = changeLogRepository;
        this.skillRecomputeService = skillRecomputeService;
    }

    /** Records one audited field change. Shared with the data-report resolution flow. */
    @Transactional(rollbackFor = Exception.class)
    public ChangeLog recordChange(
            String entity,
            Long entityId,
            String field,
            String oldValue,
            String newValue,
            String reason,
            Long adminId) {
        return changeLogRepository.save(
                new ChangeLog(
                        entity,
                        entityId,
                        field,
                        oldValue,
                        newValue,
                        reason,
                        adminId,
                        OffsetDateTime.now()));
    }

    @Transactional(rollbackFor = Exception.class)
    public CandidateProfileResponse updateProfile(
            Long userId, AdminProfileRequest request, Long adminId) {
        if (request == null) {
            throw new ValidationException("Lý do sửa đổi là bắt buộc");
        }
        String reason = requireReason(request.reason());
        CandidateProfile profile =
                profileRepository
                        .findById(userId)
                        .orElseThrow(() -> new ResourceNotFoundException(PROFILE_NOT_FOUND));

        String newFullName = merged(request.fullName(), profile.getFullName());
        if (newFullName != null && newFullName.isBlank()) {
            throw new ValidationException("Họ tên không được để trống");
        }
        String newHeadline = merged(request.headline(), profile.getHeadline());
        String newSummary = merged(request.summary(), profile.getSummary());
        String newEmail = merged(request.email(), profile.getEmail());
        String newPhone = merged(request.phone(), profile.getPhone());
        String newProgram = merged(request.program(), profile.getProgram());
        String newClassCode = merged(request.classCode(), profile.getClassCode());
        String newCourseName = merged(request.courseName(), profile.getCourseName());

        recordIfChanged(
                "PROFILE", userId, "fullName", profile.getFullName(), newFullName, reason, adminId);
        recordIfChanged(
                "PROFILE", userId, "headline", profile.getHeadline(), newHeadline, reason, adminId);
        recordIfChanged(
                "PROFILE", userId, "summary", profile.getSummary(), newSummary, reason, adminId);
        recordIfChanged("PROFILE", userId, "email", profile.getEmail(), newEmail, reason, adminId);
        recordIfChanged("PROFILE", userId, "phone", profile.getPhone(), newPhone, reason, adminId);
        recordIfChanged(
                "PROFILE", userId, "program", profile.getProgram(), newProgram, reason, adminId);
        recordIfChanged(
                "PROFILE",
                userId,
                "classCode",
                profile.getClassCode(),
                newClassCode,
                reason,
                adminId);
        recordIfChanged(
                "PROFILE",
                userId,
                "courseName",
                profile.getCourseName(),
                newCourseName,
                reason,
                adminId);

        profile.applyAdminEdits(
                newFullName,
                newHeadline,
                newSummary,
                newEmail,
                newPhone,
                newProgram,
                newClassCode,
                newCourseName,
                OffsetDateTime.now());
        CandidateProfile saved = profileRepository.save(profile);
        return toProfileResponse(saved);
    }

    @Transactional(rollbackFor = Exception.class)
    public AdminEvidenceResponse updateEvidence(
            Long evidenceId, AdminEvidenceRequest request, Long adminId) {
        if (request == null) {
            throw new ValidationException("Lý do sửa đổi là bắt buộc");
        }
        String reason = requireReason(request.reason());
        SkillEvidence evidence =
                evidenceRepository
                        .findById(evidenceId)
                        .orElseThrow(() -> new ResourceNotFoundException(EVIDENCE_NOT_FOUND));

        if (request.title() != null && request.title().isBlank()) {
            throw new ValidationException("Tiêu đề bằng chứng không được để trống");
        }

        boolean scoreChanged = false;
        if (request.title() != null
                && !Objects.equals(request.title().trim(), evidence.getTitle())) {
            recordChange(
                    "EVIDENCE",
                    evidenceId,
                    "title",
                    evidence.getTitle(),
                    request.title().trim(),
                    reason,
                    adminId);
            evidence.updateTitle(request.title().trim());
        }
        if (request.score() != null && request.score().compareTo(evidence.getScore()) != 0) {
            recordChange(
                    "EVIDENCE",
                    evidenceId,
                    "score",
                    formatDecimal(evidence.getScore()),
                    formatDecimal(request.score()),
                    reason,
                    adminId);
            evidence.updateScore(request.score());
            scoreChanged = true;
        }
        if (request.weight() != null && request.weight().compareTo(evidence.getWeight()) != 0) {
            recordChange(
                    "EVIDENCE",
                    evidenceId,
                    "weight",
                    formatDecimal(evidence.getWeight()),
                    formatDecimal(request.weight()),
                    reason,
                    adminId);
            evidence.updateWeight(request.weight());
            scoreChanged = true;
        }
        if (request.verified() != null && request.verified() != evidence.isVerified()) {
            recordChange(
                    "EVIDENCE",
                    evidenceId,
                    "verified",
                    String.valueOf(evidence.isVerified()),
                    String.valueOf(request.verified()),
                    reason,
                    adminId);
            evidence.updateVerified(request.verified());
            scoreChanged = true;
        }

        SkillEvidence saved = evidenceRepository.save(evidence);
        if (scoreChanged) {
            skillRecomputeService.recomputeSkills(saved.getUserId());
        }
        return AdminEvidenceResponse.from(saved);
    }

    /** Paged audit trail, newest first, optionally filtered by entity and creation window. */
    public PageResponse<ChangeLogResponse> listChangeLogs(
            String entity, OffsetDateTime from, OffsetDateTime to, int page, int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw new ValidationException("Khoảng thời gian không hợp lệ (from phải trước to)");
        }
        String entityFilter = entity == null || entity.isBlank() ? null : entity.trim();

        Specification<ChangeLog> spec =
                (root, query, cb) -> {
                    List<Predicate> predicates = new ArrayList<>();
                    if (entityFilter != null) {
                        predicates.add(cb.equal(root.get("entity"), entityFilter));
                    }
                    if (from != null) {
                        predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), from));
                    }
                    if (to != null) {
                        predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), to));
                    }
                    return cb.and(predicates.toArray(Predicate[]::new));
                };

        Page<ChangeLog> result =
                changeLogRepository.findAll(
                        spec,
                        PageRequest.of(
                                page - 1,
                                size,
                                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
        return new PageResponse<>(
                result.getContent().stream().map(ChangeLogResponse::from).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    private void recordIfChanged(
            String entity,
            Long entityId,
            String field,
            String oldValue,
            String newValue,
            String reason,
            Long adminId) {
        if (!Objects.equals(oldValue, newValue)) {
            recordChange(entity, entityId, field, oldValue, newValue, reason, adminId);
        }
    }

    private static String requireReason(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new ValidationException("Lý do sửa đổi là bắt buộc");
        }
        return reason.trim();
    }

    private static String merged(String requested, String current) {
        return requested == null ? current : requested.trim();
    }

    private static String formatDecimal(BigDecimal value) {
        return value == null ? null : value.stripTrailingZeros().toPlainString();
    }

    private static CandidateProfileResponse toProfileResponse(CandidateProfile profile) {
        return new CandidateProfileResponse(
                profile.getUserId(),
                profile.getFullName(),
                profile.getDob(),
                profile.getGender(),
                profile.getPhone(),
                profile.getEmail(),
                profile.getAddress(),
                profile.getAvatarUrl(),
                profile.getHeadline(),
                profile.getSummary(),
                profile.getProgram(),
                profile.getClassCode(),
                profile.getCourseName(),
                profile.isPublicProfile(),
                profile.getUpdatedAt());
    }
}
