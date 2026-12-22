package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.AdminSkillRequest;
import com.rikkei.jobs.assessment.dto.AdminSkillResponse;
import com.rikkei.jobs.assessment.model.Skill;
import com.rikkei.jobs.assessment.repository.SkillRepository;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * NT-12: ADMIN catalogue management for skills (HS-01 table). A skill that already backs
 * evidences/scores is never hard-deleted — it is only deactivated, so historical data stays intact
 * (the in-use check crosses the module boundary through {@link CandidatePublicService}).
 */
@Service
@Transactional(readOnly = true)
public class AdminSkillService {

    private static final String SKILL_NOT_FOUND = "Không tìm thấy kỹ năng";
    private static final String DEFAULT_LEVEL_BANDS =
            "{\"bands\":[{\"min\":0,\"max\":39,\"name_vi\":\"Cơ bản\",\"name_en\":\"Basic\"},"
                    + "{\"min\":40,\"max\":69,\"name_vi\":\"Khá\",\"name_en\":\"Intermediate\"},"
                    + "{\"min\":70,\"max\":84,\"name_vi\":\"Tốt\",\"name_en\":\"Advanced\"},"
                    + "{\"min\":85,\"max\":100,\"name_vi\":\"Xuất sắc\",\"name_en\":\"Expert\"}]}";

    private final SkillRepository skillRepository;
    private final CandidatePublicService candidatePublicService;

    public AdminSkillService(
            SkillRepository skillRepository, CandidatePublicService candidatePublicService) {
        this.skillRepository = skillRepository;
        this.candidatePublicService = candidatePublicService;
    }

    /** All skills including inactive ones, id ascending. */
    public List<AdminSkillResponse> listSkills() {
        return skillRepository.findAllByOrderByIdAsc().stream()
                .map(AdminSkillResponse::from)
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public AdminSkillResponse createSkill(AdminSkillRequest request) {
        String code = normalizeCode(request.code());
        ensureCodeAvailable(code, null);
        Skill skill = new Skill();
        applyFields(skill, request, code);
        skill.setLevelBands(DEFAULT_LEVEL_BANDS);
        skill.setActive(request.active() == null || request.active());
        return AdminSkillResponse.from(skillRepository.save(skill));
    }

    @Transactional(rollbackFor = Exception.class)
    public AdminSkillResponse updateSkill(Integer skillId, AdminSkillRequest request) {
        Skill skill = requireSkill(skillId);
        String code = normalizeCode(request.code());
        ensureCodeAvailable(code, skillId);
        applyFields(skill, request, code);
        if (request.active() != null) {
            skill.setActive(request.active());
        }
        return AdminSkillResponse.from(skillRepository.save(skill));
    }

    @Transactional(rollbackFor = Exception.class)
    public AdminSkillResponse setActive(Integer skillId, boolean active) {
        Skill skill = requireSkill(skillId);
        skill.setActive(active);
        return AdminSkillResponse.from(skillRepository.save(skill));
    }

    /**
     * Hard-deletes only skills with no candidate data. A skill in use is rejected with {@code 409
     * SKILL_IN_USE} so ADMIN deactivates it instead.
     */
    @Transactional(rollbackFor = Exception.class)
    public void deleteSkill(Integer skillId) {
        Skill skill = requireSkill(skillId);
        if (candidatePublicService.isSkillInUse(skillId)) {
            throw new ConflictException(
                    "SKILL_IN_USE",
                    "Kỹ năng đã có dữ liệu ứng viên, chỉ có thể tắt active thay vì xoá");
        }
        skillRepository.delete(skill);
    }

    private Skill requireSkill(Integer skillId) {
        return skillRepository
                .findById(skillId)
                .orElseThrow(() -> new ResourceNotFoundException(SKILL_NOT_FOUND));
    }

    private void ensureCodeAvailable(String code, Integer selfId) {
        skillRepository
                .findByCode(code)
                .filter(existing -> !java.util.Objects.equals(existing.getId(), selfId))
                .ifPresent(
                        existing -> {
                            throw new ConflictException("Mã kỹ năng đã tồn tại: " + code);
                        });
    }

    private void applyFields(Skill skill, AdminSkillRequest request, String code) {
        skill.setCode(code);
        skill.setNameVi(request.nameVi().trim());
        skill.setNameEn(request.nameEn().trim());
        skill.setSkillGroup(
                request.skillGroup() == null || request.skillGroup().isBlank()
                        ? "GENERAL"
                        : request.skillGroup().trim());
        skill.setScale(request.scale());
        skill.setDescription(request.description());
    }

    private static String normalizeCode(String code) {
        return code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    }
}
