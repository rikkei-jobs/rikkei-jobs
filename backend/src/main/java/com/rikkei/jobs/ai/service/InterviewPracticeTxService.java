package com.rikkei.jobs.ai.service;

import com.rikkei.jobs.ai.model.InterviewPractice;
import com.rikkei.jobs.ai.model.PracticeQuestion;
import com.rikkei.jobs.ai.model.PracticeQuestionType;
import com.rikkei.jobs.ai.model.PracticeStatus;
import com.rikkei.jobs.ai.repository.InterviewPracticeRepository;
import com.rikkei.jobs.ai.repository.PracticeQuestionRepository;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional persistence coordinator for AI-03 interview practice. AI calls never run inside
 * these transactions (Rule 13); this service only creates/locks/updates practice rows.
 */
@Service
public class InterviewPracticeTxService {

    public record QuestionInput(String question, PracticeQuestionType type) {}

    private static final String PRACTICE_NOT_FOUND = "Không tìm thấy bài luyện phỏng vấn";
    private static final String QUESTION_NOT_FOUND = "Không tìm thấy câu hỏi phỏng vấn";
    private static final BigDecimal STRONG_THRESHOLD = BigDecimal.valueOf(7);
    private static final int SUMMARY_MAX_LENGTH = 2000;

    private final InterviewPracticeRepository practiceRepository;
    private final PracticeQuestionRepository questionRepository;

    public InterviewPracticeTxService(
            InterviewPracticeRepository practiceRepository,
            PracticeQuestionRepository questionRepository) {
        this.practiceRepository = practiceRepository;
        this.questionRepository = questionRepository;
    }

    @Transactional(rollbackFor = Exception.class)
    public InterviewPractice createPractice(
            Long userId, Long jobId, List<QuestionInput> questions, OffsetDateTime now) {
        InterviewPractice practice =
                practiceRepository.saveAndFlush(new InterviewPractice(userId, jobId, now));
        List<PracticeQuestion> entities = new ArrayList<>(questions.size());
        int order = 1;
        for (QuestionInput input : questions) {
            entities.add(
                    new PracticeQuestion(practice.getId(), order, input.question(), input.type()));
            order++;
        }
        questionRepository.saveAllAndFlush(entities);
        return practice;
    }

    @Transactional(rollbackFor = Exception.class)
    public PracticeQuestion saveAnswer(
            Long userId,
            Long practiceId,
            Long questionId,
            String answer,
            BigDecimal score,
            String feedback,
            String suggestion) {
        InterviewPractice practice = requireOwnedLocked(userId, practiceId);
        if (practice.getStatus() == PracticeStatus.DONE) {
            throw new ConflictException(
                    "PRACTICE_ALREADY_DONE",
                    "Bài luyện phỏng vấn đã hoàn thành, không thể trả lời thêm.");
        }
        PracticeQuestion question =
                questionRepository
                        .findByIdAndPracticeIdForUpdate(questionId, practiceId)
                        .orElseThrow(() -> new ResourceNotFoundException(QUESTION_NOT_FOUND));
        question.applyAnswer(answer, score, feedback, suggestion);
        return questionRepository.saveAndFlush(question);
    }

    @Transactional(rollbackFor = Exception.class)
    public InterviewPractice finishPractice(Long userId, Long practiceId, OffsetDateTime now) {
        InterviewPractice practice = requireOwnedLocked(userId, practiceId);
        if (practice.getStatus() == PracticeStatus.DONE) {
            return practice;
        }
        List<PracticeQuestion> questions =
                questionRepository.findByPracticeIdOrderByQOrderAsc(practiceId);
        List<PracticeQuestion> answered =
                questions.stream().filter(question -> question.getScore() != null).toList();
        if (answered.isEmpty()) {
            throw new ValidationException(
                    "Cần trả lời ít nhất một câu hỏi trước khi kết thúc bài luyện.");
        }
        BigDecimal total = BigDecimal.ZERO;
        for (PracticeQuestion question : answered) {
            total = total.add(question.getScore());
        }
        BigDecimal overallScore =
                total.divide(BigDecimal.valueOf(answered.size()), 2, RoundingMode.HALF_UP);
        practice.complete(overallScore, buildSummary(questions, answered));
        return practiceRepository.saveAndFlush(practice);
    }

    private InterviewPractice requireOwnedLocked(Long userId, Long practiceId) {
        if (practiceId == null || practiceId <= 0) {
            throw new ResourceNotFoundException(PRACTICE_NOT_FOUND);
        }
        return practiceRepository
                .findByIdAndUserIdForUpdate(practiceId, userId)
                .orElseThrow(() -> new ResourceNotFoundException(PRACTICE_NOT_FOUND));
    }

    private static String buildSummary(
            List<PracticeQuestion> questions, List<PracticeQuestion> answered) {
        List<PracticeQuestion> byScore =
                answered.stream()
                        .sorted(Comparator.comparing(PracticeQuestion::getScore).reversed())
                        .toList();
        List<PracticeQuestion> strengths =
                byScore.stream()
                        .filter(question -> question.getScore().compareTo(STRONG_THRESHOLD) >= 0)
                        .limit(2)
                        .toList();
        if (strengths.isEmpty()) {
            strengths = List.of(byScore.getFirst());
        }
        List<PracticeQuestion> weaknesses =
                answered.stream()
                        .filter(question -> question.getScore().compareTo(STRONG_THRESHOLD) < 0)
                        .sorted(Comparator.comparing(PracticeQuestion::getScore))
                        .limit(2)
                        .toList();
        long unanswered =
                questions.stream().filter(question -> question.getScore() == null).count();

        StringBuilder summary = new StringBuilder();
        summary.append("Điểm mạnh: ");
        if (strengths.isEmpty()) {
            summary.append("chưa có dữ liệu.");
        } else {
            summary.append(describe(strengths)).append('.');
        }
        summary.append(" Điểm cần cải thiện: ");
        List<String> weakParts = new ArrayList<>();
        if (!weaknesses.isEmpty()) {
            weakParts.add(describe(weaknesses));
        }
        if (unanswered > 0) {
            weakParts.add(unanswered + " câu chưa trả lời");
        }
        if (weakParts.isEmpty()) {
            summary.append("chưa có điểm yếu nổi bật, hãy tiếp tục luyện tập.");
        } else {
            summary.append(String.join(", ", weakParts)).append('.');
        }
        String text = summary.toString();
        return text.length() > SUMMARY_MAX_LENGTH ? text.substring(0, SUMMARY_MAX_LENGTH) : text;
    }

    private static String describe(List<PracticeQuestion> questions) {
        return questions.stream()
                .map(
                        question ->
                                String.format(
                                        "Câu %d (%s) %s/10",
                                        question.getQOrder(),
                                        typeLabel(question.getType()),
                                        formatScore(question.getScore())))
                .collect(Collectors.joining(", "));
    }

    private static String typeLabel(PracticeQuestionType type) {
        return type == PracticeQuestionType.TECH ? "Kỹ thuật" : "Hành vi";
    }

    private static String formatScore(BigDecimal score) {
        BigDecimal normalized = score.stripTrailingZeros();
        return normalized.scale() < 0
                ? normalized.setScale(0).toPlainString()
                : normalized.toPlainString();
    }
}
