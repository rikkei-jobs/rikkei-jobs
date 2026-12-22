package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.AdminTemplateRequest;
import com.rikkei.jobs.assessment.dto.response.EvaluationTemplateResponse;
import com.rikkei.jobs.assessment.mapper.EvaluationTemplateMapper;
import com.rikkei.jobs.assessment.model.EvaluationCriteria;
import com.rikkei.jobs.assessment.model.EvaluationTemplate;
import com.rikkei.jobs.assessment.model.Skill;
import com.rikkei.jobs.assessment.repository.EvaluationRepository;
import com.rikkei.jobs.assessment.repository.EvaluationTemplateRepository;
import com.rikkei.jobs.assessment.repository.SelfAssessmentRepository;
import com.rikkei.jobs.assessment.repository.SkillRepository;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * NT-12: ADMIN CRUD for evaluation templates (DG-01 tables) with their criteria. Update replaces
 * the whole criteria list (orphan removal deletes the previous rows).
 */
@Service
@Transactional(readOnly = true)
public class AdminTemplateService {

    private static final String TEMPLATE_NOT_FOUND = "Không tìm thấy mẫu phiếu đánh giá";

    private final EvaluationTemplateRepository templateRepository;
    private final SkillRepository skillRepository;
    private final EvaluationRepository evaluationRepository;
    private final SelfAssessmentRepository selfAssessmentRepository;
    private final EvaluationTemplateMapper templateMapper;

    public AdminTemplateService(
            EvaluationTemplateRepository templateRepository,
            SkillRepository skillRepository,
            EvaluationTemplateMapper templateMapper,
            EvaluationRepository evaluationRepository,
            SelfAssessmentRepository selfAssessmentRepository) {
        this.templateRepository = templateRepository;
        this.skillRepository = skillRepository;
        this.templateMapper = templateMapper;
        this.evaluationRepository = evaluationRepository;
        this.selfAssessmentRepository = selfAssessmentRepository;
    }

    public List<EvaluationTemplateResponse> listTemplates() {
        return templateMapper.toResponseList(
                templateRepository.findAll(Sort.by(Sort.Order.asc("id"))));
    }

    public EvaluationTemplateResponse getTemplate(Long templateId) {
        return templateMapper.toResponse(requireTemplate(templateId));
    }

    @Transactional(rollbackFor = Exception.class)
    public EvaluationTemplateResponse createTemplate(AdminTemplateRequest request) {
        EvaluationTemplate template = new EvaluationTemplate();
        template.setActive(request.active() == null || request.active());
        applyRequest(template, request);
        return templateMapper.toResponse(templateRepository.save(template));
    }

    @Transactional(rollbackFor = Exception.class)
    public EvaluationTemplateResponse updateTemplate(
            Long templateId, AdminTemplateRequest request) {
        EvaluationTemplate template = requireTemplate(templateId);
        if (request.active() != null) {
            template.setActive(request.active());
        }
        if (criteriaUnchanged(template, request)) {
            applyMetadata(template, request);
        } else {
            requireUnused(templateId);
            // Flush orphan deletions first so re-adding a criterion for the same skill does not
            // trip the (template_id, skill_id) unique constraint mid-flush.
            template.getCriteria().clear();
            templateRepository.flush();
            applyRequest(template, request);
        }
        return templateMapper.toResponse(templateRepository.save(template));
    }

    @Transactional(rollbackFor = Exception.class)
    public void deleteTemplate(Long templateId) {
        EvaluationTemplate template = requireTemplate(templateId);
        requireUnused(templateId);
        templateRepository.delete(template);
    }

    private EvaluationTemplate requireTemplate(Long templateId) {
        return templateRepository
                .findById(templateId)
                .orElseThrow(() -> new ResourceNotFoundException(TEMPLATE_NOT_FOUND));
    }

    /** Criteria of a used template are frozen so past scores keep their meaning. */
    private void requireUnused(Long templateId) {
        if (evaluationRepository.existsByTemplate_Id(templateId)
                || selfAssessmentRepository.existsByTemplateId(templateId)) {
            throw new ConflictException(
                    "TEMPLATE_IN_USE",
                    "Mẫu phiếu đã được dùng để đánh giá: không thể xoá hoặc đổi tiêu chí."
                            + " Hãy tắt mẫu này và tạo mẫu mới");
        }
    }

    private static boolean criteriaUnchanged(
            EvaluationTemplate template, AdminTemplateRequest request) {
        List<String> current =
                template.getCriteria().stream()
                        .map(
                                c ->
                                        criterionKey(
                                                c.getSkill().getId(),
                                                c.getDescription(),
                                                c.getWeight()))
                        .sorted()
                        .toList();
        List<String> requested =
                request.criteria().stream()
                        .map(c -> criterionKey(c.skillId(), c.description(), c.weight()))
                        .sorted()
                        .toList();
        return current.equals(requested);
    }

    private static String criterionKey(Integer skillId, String description, BigDecimal weight) {
        return skillId
                + "|"
                + weight.stripTrailingZeros().toPlainString()
                + "|"
                + description.trim();
    }

    private static void applyMetadata(EvaluationTemplate template, AdminTemplateRequest request) {
        template.setName(request.name().trim());
        template.setPosition(request.position().trim());
        template.setContext(request.context());
    }

    private void applyRequest(EvaluationTemplate template, AdminTemplateRequest request) {
        applyMetadata(template, request);
        List<EvaluationCriteria> criteria =
                request.criteria().stream()
                        .map(
                                criterionRequest -> {
                                    Skill skill =
                                            skillRepository
                                                    .findById(criterionRequest.skillId())
                                                    .orElseThrow(
                                                            () ->
                                                                    new ValidationException(
                                                                            "Kỹ năng không tồn tại: "
                                                                                    + criterionRequest
                                                                                            .skillId()));
                                    EvaluationCriteria criterion = new EvaluationCriteria();
                                    criterion.setTemplate(template);
                                    criterion.setSkill(skill);
                                    criterion.setDescription(criterionRequest.description().trim());
                                    criterion.setWeight(criterionRequest.weight());
                                    return criterion;
                                })
                        .toList();
        template.getCriteria().clear();
        template.getCriteria().addAll(criteria);
    }
}
