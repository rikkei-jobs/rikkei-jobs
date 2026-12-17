package com.rikkei.jobs.assessment.service.impl;

import com.rikkei.jobs.assessment.dto.request.CreateEvaluationRequest;
import com.rikkei.jobs.assessment.dto.request.EvaluationScoreRequest;
import com.rikkei.jobs.assessment.dto.request.UpdateEvaluationRequest;
import com.rikkei.jobs.assessment.dto.response.EvaluationResponse;
import com.rikkei.jobs.assessment.mapper.EvaluationMapper;
import com.rikkei.jobs.assessment.model.Evaluation;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationCriteria;
import com.rikkei.jobs.assessment.model.EvaluationScore;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import com.rikkei.jobs.assessment.model.EvaluationTemplate;
import com.rikkei.jobs.assessment.repository.EvaluationCriteriaRepository;
import com.rikkei.jobs.assessment.repository.EvaluationRepository;
import com.rikkei.jobs.assessment.repository.EvaluationTemplateRepository;
import com.rikkei.jobs.assessment.service.EvaluationService;
import com.rikkei.jobs.candidate.dto.MentorSkillEvidenceDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.EvaluationAlreadySubmittedException;
import com.rikkei.jobs.common.exception.EvaluationContextMismatchException;
import com.rikkei.jobs.common.exception.EvaluationIncompleteException;
import com.rikkei.jobs.common.exception.EvaluationNotFoundException;
import com.rikkei.jobs.common.exception.InvalidCandidateException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.TemplateInactiveException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.service.InternshipPublicService;
import com.rikkei.jobs.recruitment.service.RecruitmentPublicService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Core Assessment Service implementing evaluation workflows and atomic submission (Gate G4).
 * Strictly complies with Rule 14 (Backend Module Boundaries) and Rule 05.
 */
@Service
public class EvaluationServiceImpl implements EvaluationService {

    private static final String TASK_NOT_FOUND_MESSAGE = "Không tìm thấy nhiệm vụ đánh giá";
    private static final int MAX_BATCH_ID_LENGTH = 255;

    private final EvaluationRepository evaluationRepository;
    private final EvaluationTemplateRepository templateRepository;
    private final EvaluationCriteriaRepository criteriaRepository;
    private final CandidatePublicService candidatePublicService;
    private final IdentityPublicService identityPublicService;
    private final InternshipPublicService internshipPublicService;
    private final RecruitmentPublicService recruitmentPublicService;
    private final EvaluationMapper evaluationMapper;
    private final Clock clock;

    public EvaluationServiceImpl(
            EvaluationRepository evaluationRepository,
            EvaluationTemplateRepository templateRepository,
            EvaluationCriteriaRepository criteriaRepository,
            CandidatePublicService candidatePublicService,
            IdentityPublicService identityPublicService,
            InternshipPublicService internshipPublicService,
            RecruitmentPublicService recruitmentPublicService,
            EvaluationMapper evaluationMapper,
            Clock clock) {
        this.evaluationRepository = evaluationRepository;
        this.templateRepository = templateRepository;
        this.criteriaRepository = criteriaRepository;
        this.candidatePublicService = candidatePublicService;
        this.identityPublicService = identityPublicService;
        this.internshipPublicService = internshipPublicService;
        this.recruitmentPublicService = recruitmentPublicService;
        this.evaluationMapper = evaluationMapper;
        this.clock = clock;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public EvaluationResponse createEvaluation(CreateEvaluationRequest request, Long mentorId) {
        if (request.context() == EvaluationContext.SELF_ASSESSMENT) {
            throw new ValidationException("Context đánh giá không hợp lệ");
        }
        // 1. Tìm mẫu phiếu đánh giá
        EvaluationTemplate template =
                templateRepository
                        .findById(request.templateId())
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Mẫu phiếu đánh giá không tồn tại"));

        // 2. Kiểm tra mẫu phiếu còn hoạt động
        if (!Boolean.TRUE.equals(template.getActive())) {
            throw new TemplateInactiveException();
        }

        // 3. Kiểm tra bối cảnh đánh giá
        if (template.getContext() != request.context()) {
            throw new EvaluationContextMismatchException();
        }

        // 4. Kiểm tra ứng viên tồn tại và có role CANDIDATE qua IdentityPublicService
        if (!identityPublicService.existsById(request.userId())) {
            throw new ResourceNotFoundException("Ứng viên không tồn tại");
        }
        if (!identityPublicService.isCandidate(request.userId())) {
            throw new InvalidCandidateException();
        }

        // 5. Kiểm tra tính hợp lệ của trường nhiệm vụ theo context (K8/D2, K9)
        String normalizedBatchId = null;
        Long interviewRoundId = null;
        if (request.context() == EvaluationContext.INTERNSHIP) {
            if (request.batchId() == null
                    || request.batchId().isBlank()
                    || request.interviewRoundId() != null) {
                throw new ValidationException(
                        "Đánh giá thực tập yêu cầu mã đợt thực tập và không được có vòng phỏng vấn");
            }
            normalizedBatchId = request.batchId().trim();
            if (normalizedBatchId.length() > MAX_BATCH_ID_LENGTH) {
                throw new ValidationException("Mã đợt thực tập không được vượt quá 255 ký tự");
            }
        } else {
            if (request.interviewRoundId() == null
                    || request.interviewRoundId() <= 0
                    || (request.batchId() != null && !request.batchId().isBlank())) {
                throw new ValidationException(
                        "Đánh giá phỏng vấn yêu cầu mã vòng phỏng vấn hợp lệ và không được có mã đợt thực tập");
            }
            interviewRoundId = request.interviewRoundId();
        }

        // 6. Lấy thông tin mentor qua IdentityPublicService
        UserSummaryDto mentor = identityPublicService.getUserById(mentorId);
        if (mentor == null) {
            throw new ResourceNotFoundException("Người đánh giá không tồn tại");
        }

        // 7. Kiểm tra phân công nhiệm vụ ở phía server (anti-IDOR 404 đồng nhất, K8/D2)
        boolean assigned =
                request.context() == EvaluationContext.INTERNSHIP
                        ? internshipPublicService.isMentorAssignedToBatch(
                                request.userId(), normalizedBatchId, mentor.email())
                        : recruitmentPublicService.isInterviewerAssignedToRound(
                                interviewRoundId, request.userId(), mentor.email());
        if (!assigned) {
            throw new ResourceNotFoundException(TASK_NOT_FOUND_MESSAGE);
        }

        // 8. Khóa phạm vi giao dịch theo (mentor, task) và chặn trùng lặp (K10/D3)
        String lockKey =
                request.context() == EvaluationContext.INTERNSHIP
                        ? "eval-create:"
                                + mentorId
                                + ":INTERNSHIP:"
                                + request.userId()
                                + ":"
                                + normalizedBatchId
                        : "eval-create:"
                                + mentorId
                                + ":INTERVIEW:"
                                + request.userId()
                                + ":"
                                + interviewRoundId;
        evaluationRepository.acquireCreateLock(lockKey);

        boolean duplicate =
                request.context() == EvaluationContext.INTERNSHIP
                        ? evaluationRepository.existsByMentorIdAndContextAndUserIdAndBatchId(
                                mentorId,
                                EvaluationContext.INTERNSHIP,
                                request.userId(),
                                normalizedBatchId)
                        : evaluationRepository
                                .existsByMentorIdAndContextAndUserIdAndInterviewRoundId(
                                        mentorId,
                                        EvaluationContext.INTERVIEW,
                                        request.userId(),
                                        interviewRoundId);
        if (duplicate) {
            throw new ConflictException("CONFLICT", "Đã tồn tại phiếu đánh giá cho nhiệm vụ này");
        }

        // 9. Lấy toàn bộ tiêu chí thuộc template kèm skill
        List<EvaluationCriteria> templateCriteria =
                criteriaRepository.findAllByTemplateIdWithSkill(template.getId());
        if (templateCriteria.isEmpty()) {
            templateCriteria = criteriaRepository.findAllByTemplateId(template.getId());
        }

        if (templateCriteria.isEmpty()) {
            throw new ValidationException("Mẫu phiếu đánh giá chưa có tiêu chí nào");
        }

        // 10. Lấy danh sách điểm frontend gửi lên
        List<EvaluationScoreRequest> requestScores =
                request.scores() == null ? List.of() : request.scores();

        // 11. Kiểm tra criterionId bị trùng
        List<Long> criterionIds = requestScores.stream().map(score -> score.criterionId()).toList();

        if (new HashSet<>(criterionIds).size() != criterionIds.size()) {
            throw new ValidationException("Tiêu chí đánh giá bị trùng lặp");
        }

        // 12. Tạo map điểm được gửi lên, key = criterionId
        Map<Long, EvaluationScoreRequest> scoreRequestMap =
                requestScores.stream()
                        .collect(
                                Collectors.toMap(
                                        score -> score.criterionId(), Function.identity()));

        // 13. Kiểm tra tất cả criterionId gửi lên có thuộc template không
        Set<Long> templateCriterionIds =
                templateCriteria.stream()
                        .map(criterion -> criterion.getId())
                        .collect(Collectors.toSet());

        for (Long criterionId : criterionIds) {
            if (!templateCriterionIds.contains(criterionId)) {
                throw new ValidationException(
                        "Tiêu chí không thuộc mẫu phiếu đã chọn: " + criterionId);
            }
        }

        // 14. Khởi tạo Evaluation ở trạng thái DRAFT
        Evaluation evaluation = new Evaluation();
        evaluation.setTemplate(template);
        evaluation.setUserId(request.userId());
        evaluation.setMentorId(mentorId);
        evaluation.setContext(request.context());
        evaluation.setBatchId(normalizedBatchId);
        evaluation.setInterviewRoundId(interviewRoundId);
        evaluation.setStatus(EvaluationStatus.DRAFT);
        evaluation.setOverallComment(request.overallComment());
        evaluation.setScores(new ArrayList<>());

        // 15. Tạo EvaluationScore cho tất cả tiêu chí của template
        List<EvaluationScore> scores =
                templateCriteria.stream()
                        .map(
                                criterion -> {
                                    EvaluationScoreRequest scoreRequest =
                                            scoreRequestMap.get(criterion.getId());

                                    EvaluationScore es = new EvaluationScore();
                                    es.setEvaluation(evaluation);
                                    es.setCriterion(criterion);
                                    es.setScore(scoreRequest != null ? scoreRequest.score() : null);
                                    es.setComment(
                                            scoreRequest != null ? scoreRequest.comment() : null);
                                    return es;
                                })
                        .toList();

        evaluation.setScores(new ArrayList<>(scores));

        // 16. Lưu Evaluation và cascade scores
        Evaluation savedEvaluation = evaluationRepository.save(evaluation);

        // 17. Chuyển Entity thành Response record
        return evaluationMapper.toResponse(savedEvaluation, templateCriteria);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void updateEvaluation(
            Long evaluationId, Long mentorId, UpdateEvaluationRequest request) {

        // 1. Khóa bản ghi đánh giá trước khi kiểm tra trạng thái để tránh đua với submit (K11)
        Evaluation evaluation =
                evaluationRepository
                        .findByIdForUpdate(evaluationId)
                        .orElseThrow(EvaluationNotFoundException::new);

        // 2. IDOR check: Only the owning mentor may update (404 NOT_FOUND avoids disclosure)
        OwnershipGuard.requireSelf(
                mentorId, evaluation.getMentorId(), EvaluationNotFoundException::new);

        // 3. Chỉ cho phép chỉnh sửa phiếu ở trạng thái DRAFT
        if (evaluation.getStatus() != EvaluationStatus.DRAFT) {
            throw new EvaluationAlreadySubmittedException();
        }

        // 4. Lấy danh sách điểm gửi lên
        List<UpdateEvaluationRequest.ScoreRequest> requests =
                request.scores() == null ? List.of() : request.scores();

        // 5. Kiểm tra criterionId trùng nhau
        List<Long> criterionIds = requests.stream().map(score -> score.criterionId()).toList();

        if (new HashSet<>(criterionIds).size() != criterionIds.size()) {
            throw new ValidationException("Tiêu chí đánh giá bị trùng lặp");
        }

        // 6. Lấy toàn bộ EvaluationScore hiện tại của phiếu
        Map<Long, EvaluationScore> scoreMap =
                evaluation.getScores().stream()
                        .collect(
                                Collectors.toMap(
                                        score -> score.getCriterion().getId(),
                                        Function.identity()));

        // 7. Kiểm tra và cập nhật điểm
        for (UpdateEvaluationRequest.ScoreRequest item : requests) {
            Long criterionId = item.criterionId();

            if (criterionId == null) {
                throw new ValidationException("Mã tiêu chí không được để trống");
            }

            EvaluationScore score = scoreMap.get(criterionId);
            if (score == null) {
                throw new ValidationException(
                        "Không thể thêm tiêu chí mới vào phiếu: " + criterionId);
            }

            // Decision D6: present item's score (integer or null/absent) replaces the stored score
            score.setScore(item.score());

            if (item.comment() != null) {
                score.setComment(item.comment());
            }
        }

        // 8. Cập nhật nhận xét chung nếu có
        if (request.overallComment() != null) {
            evaluation.setOverallComment(request.overallComment());
        }

        // 9. Lưu vào cơ sở dữ liệu
        evaluationRepository.save(evaluation);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void submitEvaluation(Long evaluationId, Long mentorId) {
        // 1. Khóa bản ghi đánh giá ở mức hàng (K11)
        Evaluation evaluation =
                evaluationRepository
                        .findByIdForUpdate(evaluationId)
                        .orElseThrow(EvaluationNotFoundException::new);

        // 2. IDOR check: Only the owning mentor may submit (404 NOT_FOUND avoids disclosure)
        OwnershipGuard.requireSelf(
                mentorId, evaluation.getMentorId(), EvaluationNotFoundException::new);

        // 3. Trạng thái khác DRAFT -> ném 409 CONFLICT
        if (evaluation.getStatus() != EvaluationStatus.DRAFT) {
            throw new EvaluationAlreadySubmittedException(
                    "Phiếu đánh giá đã được gửi, không thể gửi lại");
        }

        // 4. Lấy toàn bộ tiêu chí của template kèm skill để tối ưu hóa truy vấn
        List<EvaluationCriteria> criteria =
                criteriaRepository.findAllByTemplateIdWithSkill(evaluation.getTemplate().getId());
        if (criteria.isEmpty()) {
            criteria = criteriaRepository.findAllByTemplateId(evaluation.getTemplate().getId());
        }

        // 5. Kiểm tra tính đầy đủ 100% tiêu chí có điểm
        Map<Long, EvaluationScore> scoreMap =
                evaluation.getScores().stream()
                        .collect(
                                Collectors.toMap(
                                        score -> score.getCriterion().getId(),
                                        Function.identity()));

        for (EvaluationCriteria criterion : criteria) {
            EvaluationScore score = scoreMap.get(criterion.getId());

            if (score == null || score.getScore() == null) {
                throw new EvaluationIncompleteException(
                        "Chưa chấm điểm cho tiêu chí: " + criterion.getId());
            }
        }

        // 6. Chuẩn hóa trọng số tiêu chí an toàn sang khoảng (0, 1] scale 3 và xây dựng evidence
        // DTOs
        OffsetDateTime evaluatedAt = OffsetDateTime.now(clock);
        List<MentorSkillEvidenceDto> evidences = new ArrayList<>();

        for (EvaluationCriteria criterion : criteria) {
            EvaluationScore score = scoreMap.get(criterion.getId());

            BigDecimal rawWeight = criterion.getWeight();
            if (rawWeight == null) {
                throw new ValidationException("Trọng số tiêu chí không được để trống");
            }

            BigDecimal normalizedWeight;
            if (rawWeight.compareTo(BigDecimal.ONE) > 0) {
                normalizedWeight =
                        rawWeight.divide(BigDecimal.valueOf(100), 3, RoundingMode.HALF_UP);
            } else {
                normalizedWeight = rawWeight.setScale(3, RoundingMode.HALF_UP);
            }

            if (normalizedWeight.compareTo(BigDecimal.ZERO) <= 0
                    || normalizedWeight.compareTo(BigDecimal.ONE) > 0) {
                throw new ValidationException("Trọng số tiêu chí không hợp lệ: " + rawWeight);
            }

            Integer skillId = criterion.getSkill() != null ? criterion.getSkill().getId() : null;
            String skillCode = criterion.getSkill() != null ? criterion.getSkill().getCode() : null;

            evidences.add(
                    new MentorSkillEvidenceDto(
                            skillId,
                            skillCode,
                            BigDecimal.valueOf(score.getScore()),
                            normalizedWeight,
                            evaluation.getId(),
                            criterion.getDescription(),
                            evaluatedAt));
        }

        // 7. Acquire per-user skill lock, then record mentor evidences and recompute skills
        candidatePublicService.acquireCandidateSkillLock(evaluation.getUserId());
        candidatePublicService.recordMentorEvidences(evaluation.getUserId(), evidences);

        // 8. Kích hoạt tính toán lại điểm kỹ năng ứng viên
        candidatePublicService.recomputeCandidateSkills(evaluation.getUserId());

        // 9. Cập nhật trạng thái phiếu sang SUBMITTED và ghi nhận thời điểm submit qua Clock
        evaluation.setStatus(EvaluationStatus.SUBMITTED);
        evaluation.setSubmittedAt(evaluatedAt);

        // 10. Lưu và flush để Hibernate kích hoạt @Version optimistic locking check
        evaluationRepository.saveAndFlush(evaluation);
    }

    @Override
    @Transactional(readOnly = true)
    public EvaluationResponse getEvaluation(Long evaluationId, Long mentorId) {
        // 1. Tìm phiếu kèm template, scores và criterion
        Evaluation evaluation =
                evaluationRepository
                        .findByIdWithDetails(evaluationId)
                        .orElseThrow(EvaluationNotFoundException::new);

        // 2. Chỉ mentor sở hữu phiếu mới được xem
        OwnershipGuard.requireSelf(
                mentorId, evaluation.getMentorId(), EvaluationNotFoundException::new);

        // 3. Tải tiêu chí của template (hỗ trợ cả template đã deactivated - K16)
        List<EvaluationCriteria> templateCriteria = List.of();
        if (evaluation.getTemplate() != null && evaluation.getTemplate().getId() != null) {
            templateCriteria =
                    criteriaRepository.findAllByTemplateIdWithSkill(
                            evaluation.getTemplate().getId());
            if (templateCriteria.isEmpty()) {
                templateCriteria =
                        criteriaRepository.findAllByTemplateId(evaluation.getTemplate().getId());
            }
        }

        // 4. Chuyển Entity thành Response và chuẩn hóa batchId thực tập nếu là mã số cũ (TT-04)
        EvaluationResponse response = evaluationMapper.toResponse(evaluation, templateCriteria);
        if (evaluation.getContext() == EvaluationContext.INTERNSHIP && response != null) {
            UserSummaryDto mentor = identityPublicService.getUserById(mentorId);
            if (mentor != null && mentor.email() != null && !mentor.email().isBlank()) {
                String canonicalBatchId =
                        internshipPublicService.resolveCanonicalBatchId(
                                evaluation.getUserId(), evaluation.getBatchId(), mentor.email());
                if (canonicalBatchId != null
                        && !canonicalBatchId.isBlank()
                        && !Objects.equals(response.batchId(), canonicalBatchId)) {
                    response = copyWithBatchId(response, canonicalBatchId);
                }
            }
        }
        return response;
    }

    private static EvaluationResponse copyWithBatchId(EvaluationResponse response, String batchId) {
        return new EvaluationResponse(
                response.id(),
                response.templateId(),
                response.templateName(),
                response.templatePosition(),
                response.templateActive(),
                response.templateCriteria(),
                response.userId(),
                response.mentorId(),
                response.context(),
                batchId,
                response.interviewRoundId(),
                response.status(),
                response.overallComment(),
                response.submittedAt(),
                response.scores());
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<EvaluationResponse> findExistingInternshipEvaluation(
            Long mentorId, Long userId, String batchId) {
        if (mentorId == null || userId == null || batchId == null || batchId.isBlank()) {
            return Optional.empty();
        }
        String normalizedBatchId = batchId.trim();
        return findExistingInternshipEntity(mentorId, userId, normalizedBatchId, Set.of())
                .map(e -> getEvaluation(e.getId(), mentorId));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public EvaluationResponse findOrCreateInternshipEvaluation(
            Supplier<Long> templateIdSupplier, Long mentorId, Long userId, String batchId) {
        return findOrCreateInternshipEvaluation(
                templateIdSupplier, mentorId, userId, batchId, Set.of());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public EvaluationResponse findOrCreateInternshipEvaluation(
            Supplier<Long> templateIdSupplier,
            Long mentorId,
            Long userId,
            String batchId,
            Set<String> allCandidateBatchIds) {
        if (templateIdSupplier == null || mentorId == null || userId == null) {
            throw new ValidationException("Thông tin tạo hoặc tải phiếu đánh giá không hợp lệ");
        }
        if (batchId == null || batchId.isBlank()) {
            throw new ValidationException("Mã đợt thực tập không được để trống");
        }
        String normalizedBatchId = batchId.trim();
        if (normalizedBatchId.length() > MAX_BATCH_ID_LENGTH) {
            throw new ValidationException("Mã đợt thực tập không được vượt quá 255 ký tự");
        }

        String lockKey =
                "eval-create:" + mentorId + ":INTERNSHIP:" + userId + ":" + normalizedBatchId;
        evaluationRepository.acquireCreateLock(lockKey);

        Optional<Evaluation> existing =
                findExistingInternshipEntity(
                        mentorId, userId, normalizedBatchId, allCandidateBatchIds);
        if (existing.isPresent()) {
            return getEvaluation(existing.get().getId(), mentorId);
        }

        Long templateId = templateIdSupplier.get();
        if (templateId == null) {
            throw new ResourceNotFoundException(
                    "Không tìm thấy mẫu phiếu đánh giá thực tập đang hoạt động");
        }

        return createEvaluation(
                new CreateEvaluationRequest(
                        templateId,
                        userId,
                        EvaluationContext.INTERNSHIP,
                        normalizedBatchId,
                        null,
                        null,
                        List.of()),
                mentorId);
    }

    private Optional<Evaluation> findExistingInternshipEntity(
            Long mentorId,
            Long userId,
            String normalizedBatchId,
            Set<String> allCandidateBatchIds) {
        List<Evaluation> userInternshipEvals =
                evaluationRepository
                        .findAllByMentorIdAndContext(mentorId, EvaluationContext.INTERNSHIP)
                        .stream()
                        .filter(e -> userId.equals(e.getUserId()))
                        .toList();

        Comparator<Evaluation> preferenceOrder =
                Comparator.comparing((Evaluation e) -> e.getStatus() == EvaluationStatus.SUBMITTED)
                        .thenComparing(
                                Evaluation::getId,
                                Comparator.nullsFirst(Comparator.naturalOrder()));

        Optional<Evaluation> exactMatch =
                userInternshipEvals.stream()
                        .filter(
                                e ->
                                        e.getBatchId() != null
                                                && e.getBatchId().trim().equals(normalizedBatchId))
                        .max(preferenceOrder);
        if (exactMatch.isPresent()) {
            return exactMatch;
        }

        return userInternshipEvals.stream()
                .filter(
                        e ->
                                internshipPublicService.matchesLegacyOrExactBatch(
                                        e.getBatchId(), normalizedBatchId, allCandidateBatchIds))
                .max(preferenceOrder);
    }
}
