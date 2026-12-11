package com.rikkei.jobs.assessment.service.impl;

import com.rikkei.jobs.assessment.dto.request.SelfAssessmentRequest;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentSubmissionResponse;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentTemplateResponse;
import com.rikkei.jobs.assessment.dto.response.SkillComparisonResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationCriteria;
import com.rikkei.jobs.assessment.model.EvaluationTemplate;
import com.rikkei.jobs.assessment.model.SelfAssessment;
import com.rikkei.jobs.assessment.model.SelfAssessmentScore;
import com.rikkei.jobs.assessment.repository.EvaluationTemplateRepository;
import com.rikkei.jobs.assessment.repository.SelfAssessmentRepository;
import com.rikkei.jobs.assessment.service.SelfAssessmentService;
import com.rikkei.jobs.candidate.dto.CandidateSelfVerifiedScoreDto;
import com.rikkei.jobs.candidate.dto.SelfSkillScoreCommand;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Collator;
import java.text.Normalizer;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SelfAssessmentServiceImpl implements SelfAssessmentService {

    private static final int COOLDOWN_DAYS = 7;
    private static final int MAX_NOTE_LENGTH = 500;
    private static final BigDecimal FLAG_THRESHOLD = new BigDecimal("15.00");
    private static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DISPLAY_DATE_FORMAT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Pattern COMBINING_MARKS =
            Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern MULTI_WHITESPACE = Pattern.compile("\\s+");

    private static final String CODE_TOO_SOON = "SELF_ASSESSMENT_TOO_SOON";
    private static final String CODE_TEMPLATE_NOT_CONFIGURED =
            "SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED";

    private final CandidatePublicService candidatePublicService;
    private final EvaluationTemplateRepository evaluationTemplateRepository;
    private final SelfAssessmentRepository selfAssessmentRepository;
    private final Clock clock;

    public SelfAssessmentServiceImpl(
            CandidatePublicService candidatePublicService,
            EvaluationTemplateRepository evaluationTemplateRepository,
            SelfAssessmentRepository selfAssessmentRepository,
            Clock clock) {
        this.candidatePublicService = candidatePublicService;
        this.evaluationTemplateRepository = evaluationTemplateRepository;
        this.selfAssessmentRepository = selfAssessmentRepository;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public SelfAssessmentTemplateResponse getTemplate(Long userId) {
        EvaluationTemplate template = resolveTemplateForUser(userId);
        OffsetDateTime now = OffsetDateTime.now(clock);

        OffsetDateTime lastSubmittedAt =
                selfAssessmentRepository
                        .findTopByUserIdOrderBySubmittedAtDesc(userId)
                        .map(assessment -> assessment.getSubmittedAt())
                        .orElse(null);

        OffsetDateTime nextAvailableAt = null;
        boolean canSubmit = true;
        if (lastSubmittedAt != null) {
            OffsetDateTime nextWindow = lastSubmittedAt.plusDays(COOLDOWN_DAYS);
            if (now.isBefore(nextWindow)) {
                canSubmit = false;
                nextAvailableAt = nextWindow;
            }
        }

        List<SelfAssessmentTemplateResponse.SkillCriteriaResponse> criteria =
                template.getCriteria().stream()
                        .sorted(Comparator.comparing(criterion -> criterion.getId()))
                        .map(SelfAssessmentServiceImpl::toSkillCriteriaResponse)
                        .toList();

        return new SelfAssessmentTemplateResponse(
                template.getId(),
                template.getName(),
                template.getPosition(),
                lastSubmittedAt,
                nextAvailableAt,
                canSubmit,
                criteria);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public SelfAssessmentSubmissionResponse submitAssessment(
            Long userId, SelfAssessmentRequest request) {
        if (request == null || request.templateId() == null || request.scores() == null) {
            throw new ValidationException("Dữ liệu tự đánh giá không hợp lệ");
        }

        // Acquire the per-candidate advisory lock FIRST to serialize concurrent submissions (B4).
        candidatePublicService.acquireCandidateSkillLock(userId);

        EvaluationTemplate resolvedTemplate = resolveTemplateForUser(userId);
        OffsetDateTime now = OffsetDateTime.now(clock);

        Optional<SelfAssessment> lastAssessment =
                selfAssessmentRepository.findTopByUserIdOrderBySubmittedAtDesc(userId);
        if (lastAssessment.isPresent() && lastAssessment.get().getSubmittedAt() != null) {
            OffsetDateTime nextWindow =
                    lastAssessment.get().getSubmittedAt().plusDays(COOLDOWN_DAYS);
            if (now.isBefore(nextWindow)) {
                String nextAllowedDate =
                        nextWindow.atZoneSameInstant(DISPLAY_ZONE).format(DISPLAY_DATE_FORMAT);
                throw new ConflictException(
                        CODE_TOO_SOON,
                        "Bạn chỉ được tự đánh giá một lần mỗi 7 ngày. Có thể đánh giá lại từ ngày "
                                + nextAllowedDate);
            }
        }

        if (!request.templateId().equals(resolvedTemplate.getId())) {
            throw new ValidationException("Mẫu tự đánh giá không còn hiệu lực, vui lòng tải lại");
        }

        Set<Integer> templateSkillIds =
                resolvedTemplate.getCriteria().stream()
                        .map(c -> c.getSkill().getId())
                        .collect(Collectors.toSet());

        Set<Integer> submittedSkillIds = new HashSet<>();
        List<SelfAssessmentScore> scoreEntities = new ArrayList<>(request.scores().size());
        List<SelfSkillScoreCommand> skillCommands = new ArrayList<>(request.scores().size());

        SelfAssessment assessment = new SelfAssessment();
        assessment.setUserId(userId);
        assessment.setTemplateId(resolvedTemplate.getId());
        assessment.setSubmittedAt(now);

        for (SelfAssessmentRequest.ScoreRequest scoreRequest : request.scores()) {
            if (scoreRequest == null
                    || scoreRequest.skillId() == null
                    || scoreRequest.score() == null) {
                throw new ValidationException("Dữ liệu điểm kỹ năng không hợp lệ");
            }
            Integer skillId = scoreRequest.skillId();
            if (!submittedSkillIds.add(skillId)) {
                throw new ValidationException("Kỹ năng đánh giá bị trùng lặp");
            }
            if (!templateSkillIds.contains(skillId)) {
                throw new ValidationException("Danh sách kỹ năng không khớp với mẫu tự đánh giá");
            }
            int scoreValue = scoreRequest.score();
            if (scoreValue < 0 || scoreValue > 100) {
                throw new ValidationException("Điểm tự đánh giá phải từ 0 đến 100");
            }

            String normalizedNote = normalizeNote(scoreRequest.note());

            SelfAssessmentScore scoreEntity = new SelfAssessmentScore();
            scoreEntity.setSelfAssessment(assessment);
            scoreEntity.setSkillId(skillId);
            scoreEntity.setScore(scoreValue);
            scoreEntity.setNote(normalizedNote);
            scoreEntities.add(scoreEntity);

            skillCommands.add(new SelfSkillScoreCommand(skillId, scoreValue));
        }

        if (submittedSkillIds.size() != templateSkillIds.size()) {
            throw new ValidationException("Bạn phải đánh giá đầy đủ các kỹ năng trong mẫu");
        }

        assessment.setScores(scoreEntities);
        SelfAssessment savedAssessment = selfAssessmentRepository.saveAndFlush(assessment);

        candidatePublicService.recordSelfAssessmentScores(userId, skillCommands);

        return new SelfAssessmentSubmissionResponse(
                savedAssessment.getId(), savedAssessment.getSubmittedAt());
    }

    @Override
    @Transactional(readOnly = true)
    public List<SkillComparisonResponse> getSkillComparison(Long userId) {
        List<CandidateSelfVerifiedScoreDto> scores =
                candidatePublicService.getSelfAndVerifiedScores(userId);
        if (scores.isEmpty()) {
            return List.of();
        }

        // Instantiate Collator per invocation because java.text.Collator is not thread-safe.
        Collator viCollator = Collator.getInstance(Locale.forLanguageTag("vi-VN"));

        return scores.stream()
                .map(SelfAssessmentServiceImpl::toComparisonResponse)
                .sorted(
                        Comparator.comparing(
                                        (SkillComparisonResponse response) -> response.skill(),
                                        viCollator)
                                .thenComparing(response -> response.skillId()))
                .toList();
    }

    private EvaluationTemplate resolveTemplateForUser(Long userId) {
        Optional<String> targetName = candidatePublicService.getTargetPositionName(userId);
        if (targetName.isPresent() && !targetName.get().isBlank()) {
            String normalizedTarget = normalizePosition(targetName.get());
            List<EvaluationTemplate> internshipTemplates =
                    evaluationTemplateRepository.findActiveByContextWithCriteria(
                            EvaluationContext.INTERNSHIP);

            Optional<EvaluationTemplate> matchedInternship =
                    internshipTemplates.stream()
                            .filter(
                                    t -> {
                                        String normPos = normalizePosition(t.getPosition());
                                        return !normPos.isEmpty()
                                                && (normalizedTarget.equals(normPos)
                                                        || normalizedTarget.startsWith(
                                                                normPos + " "));
                                    })
                            .max(
                                    Comparator.comparingInt(
                                                    (EvaluationTemplate t) ->
                                                            normalizePosition(t.getPosition())
                                                                    .length())
                                            .thenComparing(
                                                    Comparator.comparingLong(
                                                                    (EvaluationTemplate t) ->
                                                                            t.getId())
                                                            .reversed()));
            if (matchedInternship.isPresent()) {
                return matchedInternship.get();
            }
        }

        List<EvaluationTemplate> selfTemplates =
                evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.SELF_ASSESSMENT);

        return selfTemplates.stream()
                .filter(
                        t ->
                                t.getPosition() != null
                                        && "DEFAULT".equalsIgnoreCase(t.getPosition().trim()))
                .min(Comparator.comparingLong(template -> template.getId()))
                .orElseThrow(
                        () ->
                                new ConflictException(
                                        CODE_TEMPLATE_NOT_CONFIGURED,
                                        "Chưa cấu hình mẫu tự đánh giá"));
    }

    static String normalizePosition(String raw) {
        if (raw == null) {
            return "";
        }
        String replaced = raw.replace('đ', 'd').replace('Đ', 'D');
        String decomposed = Normalizer.normalize(replaced, Normalizer.Form.NFKD);
        String stripped = COMBINING_MARKS.matcher(decomposed).replaceAll("");
        String lowered = stripped.toLowerCase(Locale.ROOT).trim();
        return MULTI_WHITESPACE.matcher(lowered).replaceAll(" ");
    }

    private static String normalizeNote(String note) {
        if (note == null || note.isBlank()) {
            return null;
        }
        String trimmed = note.trim();
        if (trimmed.length() > MAX_NOTE_LENGTH) {
            throw new ValidationException("Ghi chú không được vượt quá 500 ký tự");
        }
        return trimmed;
    }

    private static SelfAssessmentTemplateResponse.SkillCriteriaResponse toSkillCriteriaResponse(
            EvaluationCriteria criteria) {
        return new SelfAssessmentTemplateResponse.SkillCriteriaResponse(
                criteria.getSkill().getId(),
                criteria.getSkill().getCode(),
                criteria.getSkill().getNameVi(),
                criteria.getDescription(),
                criteria.getWeight());
    }

    private static SkillComparisonResponse toComparisonResponse(CandidateSelfVerifiedScoreDto dto) {
        BigDecimal measured = dto.verifiedScore();
        BigDecimal self = dto.selfScore();

        BigDecimal gap = null;
        String flag = null;
        if (measured != null && self != null) {
            gap = self.subtract(measured).setScale(2, RoundingMode.HALF_UP);
            if (gap.compareTo(FLAG_THRESHOLD) > 0) {
                flag = "OVER";
            } else if (gap.compareTo(FLAG_THRESHOLD.negate()) < 0) {
                flag = "UNDER";
            } else {
                flag = "MATCH";
            }
        }

        String skillName =
                (dto.skillName() != null && !dto.skillName().isBlank())
                        ? dto.skillName()
                        : dto.skillCode();

        return new SkillComparisonResponse(
                dto.skillId(), dto.skillCode(), skillName, measured, self, gap, flag);
    }
}
