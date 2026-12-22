package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.AdminTemplateRequest;
import com.rikkei.jobs.assessment.dto.response.EvaluationTemplateResponse;
import com.rikkei.jobs.assessment.mapper.EvaluationTemplateMapper;
import com.rikkei.jobs.assessment.model.EvaluationCriteria;
import com.rikkei.jobs.assessment.model.EvaluationTemplate;
import com.rikkei.jobs.assessment.model.Skill;
import com.rikkei.jobs.assessment.repository.EvaluationTemplateRepository;
import com.rikkei.jobs.assessment.repository.SkillRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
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
    private final EvaluationTemplateMapper templateMapper;

    public AdminTemplateService(
            EvaluationTemplateRepository templateRepository,
            SkillRepository skillRepository,
            EvaluationTemplateMapper templateMapper) {
        this.templateRepository = templateRepository;
        this.skillRepository = skillRepository;
        this.templateMapper = templateMapper;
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
        // Flush orphan deletions first so re-adding a criterion for the same skill does not
        // trip the (template_id, skill_id) unique constraint mid-flush.
        template.getCriteria().clear();
        templateRepository.flush();
        applyRequest(template, request);
        return templateMapper.toResponse(templateRepository.save(template));
    }

    @Transactional(rollbackFor = Exception.class)
    public void deleteTemplate(Long templateId) {
        EvaluationTemplate template = requireTemplate(templateId);
        templateRepository.delete(template);
    }

    private EvaluationTemplate requireTemplate(Long templateId) {
        return templateRepository
                .findById(templateId)
                .orElseThrow(() -> new ResourceNotFoundException(TEMPLATE_NOT_FOUND));
    }

    private void applyRequest(EvaluationTemplate template, AdminTemplateRequest request) {
        template.setName(request.name().trim());
        template.setPosition(request.position().trim());
        template.setContext(request.context());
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
