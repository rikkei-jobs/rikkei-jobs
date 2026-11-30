package com.rikkei.jobs.assessment.service.impl;

import com.rikkei.jobs.assessment.dto.request.SelfAssessmentRequest;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentSubmissionResponse;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentTemplateResponse;
import com.rikkei.jobs.assessment.dto.response.SkillComparisonResponse;
import com.rikkei.jobs.assessment.model.*;
import com.rikkei.jobs.assessment.repository.EvaluationTemplateRepository;
import com.rikkei.jobs.assessment.repository.SelfAssessmentRepository;
import com.rikkei.jobs.assessment.repository.SkillRepository;
import com.rikkei.jobs.assessment.service.SelfAssessmentService;
import com.rikkei.jobs.candidate.model.CandidateTarget;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.TargetPosition;
import com.rikkei.jobs.candidate.repository.CandidateTargetRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.repository.TargetPositionRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SelfAssessmentServiceImpl implements SelfAssessmentService {

    private final CandidateTargetRepository candidateTargetRepository;
    private final TargetPositionRepository targetPositionRepository;
    private final EvaluationTemplateRepository evaluationTemplateRepository;
    private final SelfAssessmentRepository selfAssessmentRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillRepository skillRepository;

    public SelfAssessmentServiceImpl(
            CandidateTargetRepository candidateTargetRepository,
            TargetPositionRepository targetPositionRepository,
            EvaluationTemplateRepository evaluationTemplateRepository,
            SelfAssessmentRepository selfAssessmentRepository,
            SkillScoreRepository skillScoreRepository,
            SkillRepository skillRepository) {

        this.candidateTargetRepository = candidateTargetRepository;
        this.targetPositionRepository = targetPositionRepository;
        this.evaluationTemplateRepository = evaluationTemplateRepository;
        this.selfAssessmentRepository = selfAssessmentRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillRepository = skillRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public SelfAssessmentTemplateResponse getTemplate(Long userId) {

        CandidateTarget candidateTarget =
                candidateTargetRepository.findByUserId(userId).orElse(null);

        String positionName = null;

        if (candidateTarget != null && candidateTarget.getPositionId() != null) {

            TargetPosition position =
                    targetPositionRepository.findById(candidateTarget.getPositionId()).orElse(null);

            if (position != null) {
                positionName = position.getName();
            }
        }

        EvaluationTemplate template = null;

        if (positionName != null && !positionName.isBlank()) {
            template =
                    evaluationTemplateRepository
                            .findActiveTemplateByPosition(
                                    positionName, EvaluationContext.SELF_ASSESSMENT)
                            .orElse(null);
        }

        if (template == null) {
            template =
                    evaluationTemplateRepository
                            .findActiveTemplateByPosition(
                                    "DEFAULT", EvaluationContext.SELF_ASSESSMENT)
                            .orElseThrow(
                                    () ->
                                            new IllegalStateException(
                                                    "Chưa cấu hình mẫu tự đánh giá mặc định"));
        }

        List<SelfAssessmentTemplateResponse.SkillCriteriaResponse> criteria =
                template.getCriteria().stream().map(this::toSkillCriteriaResponse).toList();

        return new SelfAssessmentTemplateResponse(
                template.getId(), template.getName(), template.getPosition(), criteria);
    }

    @Override
    @Transactional
    public SelfAssessmentSubmissionResponse submitAssessment(
            Long userId, SelfAssessmentRequest request) {

        LocalDateTime now = LocalDateTime.now();

        // 1. Kiểm tra thời gian gửi phiếu gần nhất
        selfAssessmentRepository
                .findTopByUserIdOrderBySubmittedAtDesc(userId)
                .ifPresent(
                        lastAssessment -> {
                            LocalDateTime lastSubmittedAt = lastAssessment.getSubmittedAt();

                            if (lastSubmittedAt != null
                                    && lastSubmittedAt.isAfter(now.minusDays(7))) {

                                throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Bạn chỉ được tự đánh giá một lần trong mỗi 7 ngày");
                            }
                        });

        // 2. Kiểm tra template tồn tại
        EvaluationTemplate template =
                evaluationTemplateRepository
                        .findById(request.templateId())
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.BAD_REQUEST, "Template không tồn tại"));

        // 3. Chỉ chấp nhận template SELF_ASSESSMENT
        if (template.getContext() != EvaluationContext.SELF_ASSESSMENT) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Template không thuộc bối cảnh tự đánh giá");
        }

        // 4. Lấy danh sách skill thuộc template
        Set<Long> templateSkillIds =
                template.getCriteria().stream()
                        .map(criteria -> criteria.getSkill().getId().longValue())
                        .collect(Collectors.toSet());

        // 5. Kiểm tra skillId trùng và skill không thuộc template
        Set<Long> submittedSkillIds = new HashSet<>();

        for (SelfAssessmentRequest.ScoreRequest scoreRequest : request.scores()) {

            Long skillId = scoreRequest.skillId();

            if (!submittedSkillIds.add(skillId)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Skill ID bị trùng: " + skillId);
            }

            if (!templateSkillIds.contains(skillId)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Skill không thuộc template: " + skillId);
            }
        }

        // 6. Bắt buộc đánh giá đầy đủ kỹ năng trong template
        if (!submittedSkillIds.equals(templateSkillIds)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Bạn phải đánh giá đầy đủ các kỹ năng trong template");
        }

        // 7. Tạo phiếu tự đánh giá
        SelfAssessment assessment = new SelfAssessment();
        assessment.setUserId(userId);
        assessment.setTemplateId(template.getId());
        assessment.setSubmittedAt(now);

        // 8. Tạo các điểm thành phần
        List<SelfAssessmentScore> scores = new ArrayList<>();

        for (SelfAssessmentRequest.ScoreRequest scoreRequest : request.scores()) {

            SelfAssessmentScore score = new SelfAssessmentScore();
            score.setSelfAssessment(assessment);
            score.setSkillId(scoreRequest.skillId());
            score.setScore(scoreRequest.score());
            score.setNote(scoreRequest.note());

            scores.add(score);
        }

        assessment.setScores(scores);

        // 9. Lưu phiếu và các điểm thành phần
        SelfAssessment savedAssessment = selfAssessmentRepository.save(assessment);

        // 10. Lấy điểm kỹ năng hiện tại của ứng viên
        Map<Integer, SkillScore> existingSkillScores =
                skillScoreRepository.findByUserId(userId).stream()
                        .collect(Collectors.toMap(SkillScore::getSkillId, Function.identity()));

        // 11. Cập nhật self_score
        OffsetDateTime updatedAt = OffsetDateTime.now();

        for (SelfAssessmentRequest.ScoreRequest scoreRequest : request.scores()) {

            Integer skillId = Math.toIntExact(scoreRequest.skillId());

            SkillScore skillScore = existingSkillScores.get(skillId);

            if (skillScore == null) {
                skillScore = new SkillScore(userId, skillId);
            }

            skillScore.update(
                    skillScore.getVerifiedScore(),
                    BigDecimal.valueOf(scoreRequest.score()),
                    skillScore.getLevel(),
                    updatedAt);

            skillScoreRepository.save(skillScore);
        }

        // 12. Trả kết quả
        return new SelfAssessmentSubmissionResponse(
                savedAssessment.getId(), savedAssessment.getSubmittedAt());
    }

    private SelfAssessmentTemplateResponse.SkillCriteriaResponse toSkillCriteriaResponse(
            EvaluationCriteria criteria) {

        return new SelfAssessmentTemplateResponse.SkillCriteriaResponse(
                criteria.getSkill().getId(),
                criteria.getSkill().getCode(),
                criteria.getSkill().getNameVi(),
                criteria.getDescription(),
                criteria.getWeight());
    }

    @Override
    @Transactional(readOnly = true)
    public List<SkillComparisonResponse> getSkillComparison(Long userId) {

        // 1. Lấy điểm kỹ năng của ứng viên
        List<SkillScore> skillScores = skillScoreRepository.findByUserId(userId);

        if (skillScores.isEmpty()) {
            return List.of();
        }

        // 2. Lấy danh sách skillId
        List<Integer> skillIds =
                skillScores.stream().map(SkillScore::getSkillId).distinct().toList();

        // 3. Lấy thông tin kỹ năng
        Map<Integer, Skill> skills =
                skillRepository.findAllById(skillIds).stream()
                        .collect(Collectors.toMap(Skill::getId, Function.identity()));

        // 4. So sánh điểm
        return skillScores.stream()
                .map(
                        skillScore -> {
                            Skill skill = skills.get(skillScore.getSkillId());

                            BigDecimal measured = skillScore.getVerifiedScore();
                            BigDecimal self = skillScore.getSelfScore();

                            BigDecimal gap = null;
                            String flag = null;

                            // Chỉ tính gap khi cả hai điểm đều tồn tại
                            if (measured != null && self != null) {

                                gap = self.subtract(measured);

                                if (gap.compareTo(BigDecimal.valueOf(15)) > 0) {
                                    flag = "OVER";
                                } else if (gap.compareTo(BigDecimal.valueOf(-15)) < 0) {
                                    flag = "UNDER";
                                } else {
                                    flag = "MATCH";
                                }
                            }

                            return new SkillComparisonResponse(
                                    skillScore.getSkillId(),
                                    skill != null ? skill.getNameVi() : null,
                                    measured,
                                    self,
                                    gap,
                                    flag);
                        })
                .toList();
    }
}
