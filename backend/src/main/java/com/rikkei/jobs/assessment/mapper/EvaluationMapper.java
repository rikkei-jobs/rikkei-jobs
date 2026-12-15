package com.rikkei.jobs.assessment.mapper;

import com.rikkei.jobs.assessment.dto.response.EvaluationResponse;
import com.rikkei.jobs.assessment.dto.response.EvaluationResponse.EvaluationTemplateCriterionSummary;
import com.rikkei.jobs.assessment.dto.response.EvaluationScoreResponse;
import com.rikkei.jobs.assessment.model.Evaluation;
import com.rikkei.jobs.assessment.model.EvaluationCriteria;
import com.rikkei.jobs.assessment.model.EvaluationScore;
import com.rikkei.jobs.assessment.model.EvaluationTemplate;
import com.rikkei.jobs.assessment.model.Skill;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class EvaluationMapper {

    public EvaluationResponse toResponse(Evaluation evaluation) {
        return toResponse(evaluation, null);
    }

    public EvaluationResponse toResponse(
            Evaluation evaluation, List<EvaluationCriteria> templateCriteria) {
        if (evaluation == null) {
            return null;
        }

        List<EvaluationScoreResponse> scoreResponses = null;
        if (evaluation.getScores() != null) {
            scoreResponses = new ArrayList<>(evaluation.getScores().size());
            List<EvaluationScore> sortedScores =
                    evaluation.getScores().stream()
                            .sorted(
                                    Comparator.comparing(
                                            s ->
                                                    s.getCriterion() != null
                                                                    && s.getCriterion().getId()
                                                                            != null
                                                            ? s.getCriterion().getId()
                                                            : Long.MAX_VALUE))
                            .toList();
            for (EvaluationScore score : sortedScores) {
                scoreResponses.add(toScoreResponse(score));
            }
        }

        EvaluationTemplate template = evaluation.getTemplate();
        Long templateId = template != null ? template.getId() : null;
        String templateName = template != null ? template.getName() : null;
        String templatePosition = template != null ? template.getPosition() : null;
        Boolean templateActive = template != null ? template.getActive() : null;

        List<EvaluationTemplateCriterionSummary> criteriaSummaries =
                buildTemplateCriteriaSummaries(evaluation, templateCriteria);

        return new EvaluationResponse(
                evaluation.getId(),
                templateId,
                templateName,
                templatePosition,
                templateActive,
                criteriaSummaries,
                evaluation.getUserId(),
                evaluation.getMentorId(),
                evaluation.getContext(),
                evaluation.getBatchId(),
                evaluation.getInterviewRoundId(),
                evaluation.getStatus(),
                evaluation.getOverallComment(),
                evaluation.getSubmittedAt(),
                scoreResponses);
    }

    public EvaluationScoreResponse toScoreResponse(EvaluationScore score) {
        if (score == null) {
            return null;
        }

        EvaluationCriteria criterion = score.getCriterion();
        Long criterionId = criterion != null ? criterion.getId() : null;
        Skill skill = criterion != null ? criterion.getSkill() : null;
        Integer skillId = skill != null ? skill.getId() : null;
        String skillCode = skill != null ? skill.getCode() : null;
        String skillName = skill != null ? skill.getNameVi() : null;
        String criterionDescription = criterion != null ? criterion.getDescription() : null;
        BigDecimal weight = criterion != null ? criterion.getWeight() : null;

        return new EvaluationScoreResponse(
                score.getId(),
                criterionId,
                skillId,
                skillCode,
                skillName,
                criterionDescription,
                weight,
                score.getScore(),
                score.getComment());
    }

    private List<EvaluationTemplateCriterionSummary> buildTemplateCriteriaSummaries(
            Evaluation evaluation, List<EvaluationCriteria> templateCriteria) {
        List<EvaluationCriteria> source = templateCriteria;
        if (source == null && evaluation.getScores() != null) {
            source =
                    evaluation.getScores().stream()
                            .map(score -> score.getCriterion())
                            .filter(c -> c != null)
                            .distinct()
                            .toList();
        }
        if (source == null || source.isEmpty()) {
            return List.of();
        }

        return source.stream()
                .sorted(Comparator.comparing(c -> c.getId() != null ? c.getId() : Long.MAX_VALUE))
                .map(
                        c -> {
                            Skill skill = c.getSkill();
                            return new EvaluationTemplateCriterionSummary(
                                    c.getId(),
                                    skill != null ? skill.getId() : null,
                                    skill != null ? skill.getCode() : null,
                                    skill != null ? skill.getNameVi() : null,
                                    c.getDescription(),
                                    c.getWeight());
                        })
                .toList();
    }
}
