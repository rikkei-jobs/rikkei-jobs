package com.rikkei.jobs.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.ai.dto.CreateInterviewPracticeRequest;
import com.rikkei.jobs.ai.dto.InterviewPracticeQuestionResponse;
import com.rikkei.jobs.ai.dto.InterviewPracticeResponse;
import com.rikkei.jobs.ai.dto.InterviewPracticeSummaryResponse;
import com.rikkei.jobs.ai.dto.SubmitPracticeAnswerRequest;
import com.rikkei.jobs.ai.model.InterviewPractice;
import com.rikkei.jobs.ai.model.PracticeQuestion;
import com.rikkei.jobs.ai.model.PracticeQuestionType;
import com.rikkei.jobs.ai.model.PracticeStatus;
import com.rikkei.jobs.ai.repository.InterviewPracticeRepository;
import com.rikkei.jobs.ai.repository.PracticeQuestionRepository;
import com.rikkei.jobs.ai.repository.PracticeQuestionRepository.AnsweredCount;
import com.rikkei.jobs.candidate.dto.CandidateSkillSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.AiInvalidResponseException;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobApplicationInfoDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.service.JobQueryService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AI-03 orchestration: chooses JD + candidate verified skills, asks the AI gateway for 5 structured
 * questions or an answer evaluation with one retry on invalid JSON, and stores results via the
 * transactional coordinator. No DB transaction spans an AI call (Rule 13).
 */
@Service
public class InterviewPracticeService {

    private static final int MIN_PAGE = 1;
    private static final int MAX_PAGE_SIZE = 100;
    private static final int ANSWER_MAX_LENGTH = 5000;
    private static final int QUESTION_MAX_LENGTH = 2000;
    private static final int FEEDBACK_MAX_LENGTH = 4000;
    private static final String PRACTICE_NOT_FOUND = "Không tìm thấy bài luyện phỏng vấn";
    private static final String QUESTION_NOT_FOUND = "Không tìm thấy câu hỏi phỏng vấn";
    private static final String AI_DISABLED_MESSAGE =
            "AI đang tạm tắt nên chưa thể luyện phỏng vấn. Vui lòng thử lại sau.";
    private static final BigDecimal MAX_SCORE = BigDecimal.valueOf(10);
    private static final BigDecimal THREE = BigDecimal.valueOf(3);

    private final InterviewPracticeRepository practiceRepository;
    private final PracticeQuestionRepository questionRepository;
    private final InterviewPracticeTxService txService;
    private final InterviewPracticePromptBuilder promptBuilder;
    private final AiService aiService;
    private final JobQueryService jobQueryService;
    private final CandidatePublicService candidatePublicService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public InterviewPracticeService(
            InterviewPracticeRepository practiceRepository,
            PracticeQuestionRepository questionRepository,
            InterviewPracticeTxService txService,
            InterviewPracticePromptBuilder promptBuilder,
            AiService aiService,
            JobQueryService jobQueryService,
            CandidatePublicService candidatePublicService,
            ObjectMapper objectMapper,
            Clock clock) {
        this.practiceRepository = practiceRepository;
        this.questionRepository = questionRepository;
        this.txService = txService;
        this.promptBuilder = promptBuilder;
        this.aiService = aiService;
        this.jobQueryService = jobQueryService;
        this.candidatePublicService = candidatePublicService;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public InterviewPracticeResponse create(Long userId, CreateInterviewPracticeRequest request) {
        if (request == null || request.jobId() == null || request.jobId() <= 0) {
            throw new ValidationException("Cần chọn JD để luyện phỏng vấn");
        }
        // Use public visibility check so JDs belonging to LOCKED companies return 404 NOT_FOUND.
        JobDetailDto job = jobQueryService.getOpenPublicJob(request.jobId());
        List<CandidateSkillSummaryDto> candidateSkills =
                candidatePublicService.getCandidateSkillSummaries(userId);
        String prompt = promptBuilder.buildQuestionPrompt(job, candidateSkills);
        List<GeneratedQuestion> generated = generateQuestionsWithRetry(userId, prompt);
        List<InterviewPracticeTxService.QuestionInput> inputs =
                generated.stream()
                        .map(
                                question ->
                                        new InterviewPracticeTxService.QuestionInput(
                                                question.question(), question.type()))
                        .toList();
        OffsetDateTime now = OffsetDateTime.now(clock);
        InterviewPractice practice = txService.createPractice(userId, job.id(), inputs, now);
        List<PracticeQuestion> questions =
                questionRepository.findByPracticeIdOrderByQOrderAsc(practice.getId());
        JobApplicationInfoDto jobSummary =
                new JobApplicationInfoDto(
                        job.id(),
                        job.title(),
                        job.companyId(),
                        job.companyName(),
                        job.status(),
                        job.deadline());
        return toPracticeResponse(practice, questions, jobSummary);
    }

    public InterviewPracticeQuestionResponse submitAnswer(
            Long userId, Long practiceId, Long questionId, SubmitPracticeAnswerRequest request) {
        requirePositive(practiceId, PRACTICE_NOT_FOUND);
        requirePositive(questionId, QUESTION_NOT_FOUND);
        InterviewPractice practice =
                practiceRepository
                        .findByIdAndUserId(practiceId, userId)
                        .orElseThrow(() -> new ResourceNotFoundException(PRACTICE_NOT_FOUND));
        if (practice.getStatus() == PracticeStatus.DONE) {
            throw new ConflictException(
                    "PRACTICE_ALREADY_DONE",
                    "Bài luyện phỏng vấn đã hoàn thành, không thể trả lời thêm.");
        }
        PracticeQuestion question =
                questionRepository.findByPracticeIdOrderByQOrderAsc(practiceId).stream()
                        .filter(item -> questionId.equals(item.getId()))
                        .findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException(QUESTION_NOT_FOUND));

        String answer = request == null || request.answer() == null ? "" : request.answer().trim();
        if (answer.isEmpty()) {
            throw new ValidationException("Câu trả lời không được để trống");
        }
        if (answer.length() > ANSWER_MAX_LENGTH) {
            throw new ValidationException("Câu trả lời tối đa " + ANSWER_MAX_LENGTH + " ký tự");
        }

        String jobTitle = resolveJobTitle(practice.getJobId());
        String prompt =
                promptBuilder.buildAnswerPrompt(
                        jobTitle, question.getType().name(), question.getQuestion(), answer);
        AnswerEvaluation evaluation = evaluateAnswerWithRetry(userId, prompt);
        PracticeQuestion saved =
                txService.saveAnswer(
                        userId,
                        practiceId,
                        questionId,
                        answer,
                        evaluation.score(),
                        evaluation.feedback(),
                        evaluation.suggestion());
        return toQuestionResponse(saved);
    }

    public InterviewPracticeResponse finish(Long userId, Long practiceId) {
        requirePositive(practiceId, PRACTICE_NOT_FOUND);
        InterviewPractice practice =
                txService.finishPractice(userId, practiceId, OffsetDateTime.now(clock));
        List<PracticeQuestion> questions =
                questionRepository.findByPracticeIdOrderByQOrderAsc(practice.getId());
        return toPracticeResponse(practice, questions, loadJobSummary(practice.getJobId()));
    }

    @Transactional(readOnly = true)
    public PageResponse<InterviewPracticeSummaryResponse> list(Long userId, int page, int size) {
        validatePagination(page, size);
        Page<InterviewPractice> practices =
                practiceRepository.findByUserIdOrderByCreatedAtDescIdDesc(
                        userId, PageRequest.of(page - 1, size));
        List<InterviewPractice> content = practices.getContent();
        if (content.isEmpty()) {
            return new PageResponse<>(List.of(), page, size, 0, 0);
        }
        Set<Long> jobIds =
                content.stream().map(InterviewPractice::getJobId).collect(Collectors.toSet());
        Map<Long, JobApplicationInfoDto> jobs = loadJobSummaries(jobIds);
        Set<Long> practiceIds =
                content.stream().map(InterviewPractice::getId).collect(Collectors.toSet());
        Map<Long, Long> answeredCounts =
                questionRepository.countAnsweredByPracticeIdIn(practiceIds).stream()
                        .collect(
                                Collectors.toMap(
                                        AnsweredCount::practiceId,
                                        AnsweredCount::answeredCount,
                                        (first, second) -> first));
        List<InterviewPracticeSummaryResponse> items =
                content.stream()
                        .map(
                                practice -> {
                                    JobApplicationInfoDto job = jobs.get(practice.getJobId());
                                    return new InterviewPracticeSummaryResponse(
                                            practice.getId(),
                                            practice.getJobId(),
                                            jobTitle(job, practice.getJobId()),
                                            job != null && job.companyName() != null
                                                    ? job.companyName()
                                                    : "",
                                            practice.getStatus().name(),
                                            practice.getOverallScore(),
                                            practice.getSummary(),
                                            answeredCounts
                                                    .getOrDefault(practice.getId(), 0L)
                                                    .intValue(),
                                            5,
                                            practice.getCreatedAt());
                                })
                        .toList();
        return new PageResponse<>(
                items, page, size, practices.getTotalElements(), practices.getTotalPages());
    }

    @Transactional(readOnly = true)
    public InterviewPracticeResponse getDetail(Long userId, Long practiceId) {
        requirePositive(practiceId, PRACTICE_NOT_FOUND);
        InterviewPractice practice =
                practiceRepository
                        .findByIdAndUserId(practiceId, userId)
                        .orElseThrow(() -> new ResourceNotFoundException(PRACTICE_NOT_FOUND));
        List<PracticeQuestion> questions =
                questionRepository.findByPracticeIdOrderByQOrderAsc(practiceId);
        return toPracticeResponse(practice, questions, loadJobSummary(practice.getJobId()));
    }

    private List<GeneratedQuestion> generateQuestionsWithRetry(Long userId, String basePrompt) {
        String prompt = basePrompt;
        for (int attempt = 0; attempt < 2; attempt++) {
            String raw = callAi(userId, prompt);
            try {
                return parseQuestions(raw);
            } catch (InvalidAiPayloadException exception) {
                if (attempt == 1) {
                    throw new AiInvalidResponseException();
                }
                prompt = promptBuilder.buildQuestionRetryPrompt(basePrompt);
            }
        }
        throw new AiInvalidResponseException();
    }

    private AnswerEvaluation evaluateAnswerWithRetry(Long userId, String basePrompt) {
        String prompt = basePrompt;
        for (int attempt = 0; attempt < 2; attempt++) {
            String raw = callAi(userId, prompt);
            try {
                return parseAnswerEvaluation(raw);
            } catch (InvalidAiPayloadException exception) {
                if (attempt == 1) {
                    throw new AiInvalidResponseException();
                }
                prompt = promptBuilder.buildAnswerRetryPrompt(basePrompt);
            }
        }
        throw new AiInvalidResponseException();
    }

    private String callAi(Long userId, String prompt) {
        AiService.AiExplanation explanation =
                aiService.generate(userId, com.rikkei.jobs.ai.model.AiFeature.PRACTICE, prompt, "");
        if (explanation == null) {
            throw new AiInvalidResponseException();
        }
        if (AiService.DISABLED_MESSAGE.equals(explanation.text())) {
            throw new ConflictException("AI_DISABLED", AI_DISABLED_MESSAGE);
        }
        return explanation.text() == null ? "" : explanation.text();
    }

    private List<GeneratedQuestion> parseQuestions(String raw) {
        JsonNode root = parseJsonObject(raw);
        JsonNode questionsNode = root.path("questions");
        if (!questionsNode.isArray() || questionsNode.size() != 5) {
            throw new InvalidAiPayloadException();
        }
        List<GeneratedQuestion> questions = new ArrayList<>(5);
        int techCount = 0;
        int behaviorCount = 0;
        for (JsonNode node : questionsNode) {
            if (!node.isObject()) {
                throw new InvalidAiPayloadException();
            }
            String question = node.path("question").asText("").trim();
            if (question.isEmpty() || question.length() > QUESTION_MAX_LENGTH) {
                throw new InvalidAiPayloadException();
            }
            String typeRaw = node.path("type").asText("").trim().toUpperCase(Locale.ROOT);
            PracticeQuestionType type;
            if ("TECH".equals(typeRaw)) {
                type = PracticeQuestionType.TECH;
                techCount++;
            } else if ("BEHAVIOR".equals(typeRaw)) {
                type = PracticeQuestionType.BEHAVIOR;
                behaviorCount++;
            } else {
                throw new InvalidAiPayloadException();
            }
            questions.add(new GeneratedQuestion(question, type));
        }
        if (techCount != 3 || behaviorCount != 2) {
            throw new InvalidAiPayloadException();
        }
        return List.copyOf(questions);
    }

    private AnswerEvaluation parseAnswerEvaluation(String raw) {
        JsonNode root = parseJsonObject(raw);
        BigDecimal correctness = readScore(root, "correctness");
        BigDecimal completeness = readScore(root, "completeness");
        BigDecimal clarity = readScore(root, "clarity");
        String feedback = readText(root, "feedback");
        String suggestion = readText(root, "suggestion");
        BigDecimal score =
                correctness.add(completeness).add(clarity).divide(THREE, 2, RoundingMode.HALF_UP);
        String combinedFeedback =
                "Đúng: "
                        + formatScore(correctness)
                        + "/10 · Đủ: "
                        + formatScore(completeness)
                        + "/10 · Rõ ràng: "
                        + formatScore(clarity)
                        + "/10. "
                        + feedback;
        return new AnswerEvaluation(score, combinedFeedback, suggestion);
    }

    private JsonNode parseJsonObject(String raw) {
        String text = stripCodeFence(raw);
        if (text.isEmpty()) {
            throw new InvalidAiPayloadException();
        }
        try {
            JsonNode node = objectMapper.readTree(text);
            if (node == null || !node.isObject()) {
                throw new InvalidAiPayloadException();
            }
            return node;
        } catch (JsonProcessingException exception) {
            throw new InvalidAiPayloadException();
        }
    }

    private static String stripCodeFence(String raw) {
        String text = raw == null ? "" : raw.trim();
        if (text.startsWith("```")) {
            int firstLineEnd = text.indexOf('\n');
            if (firstLineEnd >= 0) {
                text = text.substring(firstLineEnd + 1).trim();
            }
            if (text.endsWith("```")) {
                text = text.substring(0, text.length() - 3).trim();
            }
        }
        return text;
    }

    private static BigDecimal readScore(JsonNode root, String field) {
        JsonNode node = root.path(field);
        if (!node.isNumber()) {
            throw new InvalidAiPayloadException();
        }
        BigDecimal value = node.decimalValue();
        if (value.compareTo(BigDecimal.ZERO) < 0 || value.compareTo(MAX_SCORE) > 0) {
            throw new InvalidAiPayloadException();
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private static String readText(JsonNode root, String field) {
        JsonNode node = root.path(field);
        if (!node.isTextual()) {
            throw new InvalidAiPayloadException();
        }
        String text = node.asText().trim();
        if (text.isEmpty()) {
            throw new InvalidAiPayloadException();
        }
        return text.length() > FEEDBACK_MAX_LENGTH ? text.substring(0, FEEDBACK_MAX_LENGTH) : text;
    }

    private static void requirePositive(Long id, String message) {
        if (id == null || id <= 0) {
            throw new ResourceNotFoundException(message);
        }
    }

    private JobApplicationInfoDto loadJobSummary(Long jobId) {
        if (jobId == null) {
            return null;
        }
        return loadJobSummaries(Set.of(jobId)).get(jobId);
    }

    private Map<Long, JobApplicationInfoDto> loadJobSummaries(Set<Long> jobIds) {
        if (jobIds == null || jobIds.isEmpty()) {
            return Map.of();
        }
        return jobQueryService.findJobSummariesByIds(jobIds);
    }

    private String resolveJobTitle(Long jobId) {
        return jobTitle(loadJobSummary(jobId), jobId);
    }

    private static String jobTitle(JobApplicationInfoDto job, Long jobId) {
        if (job != null && job.title() != null && !job.title().isBlank()) {
            return job.title();
        }
        return "JD #" + jobId;
    }

    private InterviewPracticeResponse toPracticeResponse(
            InterviewPractice practice,
            List<PracticeQuestion> questions,
            JobApplicationInfoDto job) {
        List<InterviewPracticeQuestionResponse> questionResponses =
                questions.stream().map(InterviewPracticeService::toQuestionResponse).toList();
        return new InterviewPracticeResponse(
                practice.getId(),
                practice.getJobId(),
                jobTitle(job, practice.getJobId()),
                job != null && job.companyName() != null ? job.companyName() : "",
                practice.getStatus().name(),
                practice.getOverallScore(),
                practice.getSummary(),
                practice.getCreatedAt(),
                questionResponses);
    }

    private static InterviewPracticeQuestionResponse toQuestionResponse(PracticeQuestion question) {
        return new InterviewPracticeQuestionResponse(
                question.getId(),
                question.getPracticeId(),
                question.getQOrder(),
                question.getQuestion(),
                question.getType().name(),
                question.getAnswer(),
                question.getScore(),
                question.getFeedback(),
                question.getSuggestion());
    }

    private static void validatePagination(int page, int size) {
        if (page < MIN_PAGE || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
    }

    private static String formatScore(BigDecimal score) {
        BigDecimal normalized = score.stripTrailingZeros();
        return normalized.scale() < 0
                ? normalized.setScale(0).toPlainString()
                : normalized.toPlainString();
    }

    private record GeneratedQuestion(String question, PracticeQuestionType type) {}

    private record AnswerEvaluation(BigDecimal score, String feedback, String suggestion) {}

    private static final class InvalidAiPayloadException extends RuntimeException {
        private static final long serialVersionUID = 1L;
    }
}
