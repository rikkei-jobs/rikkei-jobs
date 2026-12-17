package com.rikkei.jobs.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.ai.config.AiProperties;
import com.rikkei.jobs.ai.dto.AiConfigDto;
import com.rikkei.jobs.ai.dto.AiGenerationResult;
import com.rikkei.jobs.ai.dto.CreateInterviewPracticeRequest;
import com.rikkei.jobs.ai.dto.InterviewPracticeQuestionResponse;
import com.rikkei.jobs.ai.dto.InterviewPracticeResponse;
import com.rikkei.jobs.ai.dto.SubmitPracticeAnswerRequest;
import com.rikkei.jobs.ai.model.AiFeature;
import com.rikkei.jobs.ai.model.InterviewPractice;
import com.rikkei.jobs.ai.model.PracticeQuestion;
import com.rikkei.jobs.ai.model.PracticeQuestionType;
import com.rikkei.jobs.ai.model.PracticeStatus;
import com.rikkei.jobs.ai.repository.InterviewPracticeRepository;
import com.rikkei.jobs.ai.repository.PracticeQuestionRepository;
import com.rikkei.jobs.ai.service.AiProvider;
import com.rikkei.jobs.ai.service.AiService;
import com.rikkei.jobs.ai.service.InterviewPracticePromptBuilder;
import com.rikkei.jobs.ai.service.InterviewPracticeService;
import com.rikkei.jobs.ai.service.InterviewPracticeTxService;
import com.rikkei.jobs.ai.service.MockAiClient;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.AiInvalidResponseException;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.service.JobQueryService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class InterviewPracticeServiceTest {

    private static final String VALID_QUESTIONS_JSON =
            """
            {"questions":[
            {"question":"Câu 1","type":"TECH"},
            {"question":"Câu 2","type":"TECH"},
            {"question":"Câu 3","type":"TECH"},
            {"question":"Câu 4","type":"BEHAVIOR"},
            {"question":"Câu 5","type":"BEHAVIOR"}
            ]}
            """;

    private static final String VALID_ANSWER_JSON =
            """
            {"correctness":8,"completeness":7,"clarity":9,"feedback":"Nhận xét cụ thể.","suggestion":"Gợi ý cải thiện."}
            """;

    private final Clock clock = Clock.fixed(Instant.parse("2026-12-15T08:00:00Z"), ZoneOffset.UTC);
    private final InterviewPracticeRepository practiceRepository =
            mock(InterviewPracticeRepository.class);
    private final PracticeQuestionRepository questionRepository =
            mock(PracticeQuestionRepository.class);
    private final InterviewPracticeTxService txService = mock(InterviewPracticeTxService.class);
    private final InterviewPracticePromptBuilder promptBuilder =
            mock(InterviewPracticePromptBuilder.class);
    private final AiService aiService = mock(AiService.class);
    private final JobQueryService jobQueryService = mock(JobQueryService.class);
    private final CandidatePublicService candidatePublicService =
            mock(CandidatePublicService.class);

    private InterviewPracticeService service;

    @BeforeEach
    void setUp() {
        service =
                new InterviewPracticeService(
                        practiceRepository,
                        questionRepository,
                        txService,
                        promptBuilder,
                        aiService,
                        jobQueryService,
                        candidatePublicService,
                        new ObjectMapper(),
                        clock);
        when(promptBuilder.buildQuestionPrompt(any(), any())).thenReturn("BASE_QUESTION_PROMPT");
        when(promptBuilder.buildQuestionRetryPrompt("BASE_QUESTION_PROMPT"))
                .thenReturn("RETRY_QUESTION_PROMPT");
        when(promptBuilder.buildAnswerPrompt(anyString(), anyString(), anyString(), anyString()))
                .thenReturn("BASE_ANSWER_PROMPT");
        when(promptBuilder.buildAnswerRetryPrompt("BASE_ANSWER_PROMPT"))
                .thenReturn("RETRY_ANSWER_PROMPT");
    }

    @Test
    @DisplayName("Question generation retries once on invalid JSON and succeeds on the second try")
    void createRetriesOnceAndSucceeds() {
        JobDetailDto job = mock(JobDetailDto.class);
        when(job.id()).thenReturn(1L);
        when(job.title()).thenReturn("Java Backend");
        when(job.companyName()).thenReturn("Rikkeisoft");
        when(job.companyId()).thenReturn(1L);
        when(job.status()).thenReturn("APPROVED");
        when(job.requiredSkills()).thenReturn(List.of());
        when(jobQueryService.getOpenPublicJob(1L)).thenReturn(job);
        when(candidatePublicService.getCandidateSkillSummaries(1L)).thenReturn(List.of());
        when(aiService.generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq("")))
                .thenReturn(new AiService.AiExplanation("không phải json", true))
                .thenReturn(new AiService.AiExplanation(VALID_QUESTIONS_JSON, true));

        InterviewPractice savedPractice = mock(InterviewPractice.class);
        when(savedPractice.getId()).thenReturn(10L);
        when(savedPractice.getJobId()).thenReturn(1L);
        when(savedPractice.getStatus()).thenReturn(PracticeStatus.IN_PROGRESS);
        when(savedPractice.getCreatedAt()).thenReturn(OffsetDateTime.now(clock));
        when(txService.createPractice(eq(1L), eq(1L), any(), any())).thenReturn(savedPractice);
        when(questionRepository.findByPracticeIdOrderByQOrderAsc(10L)).thenReturn(List.of());

        InterviewPracticeResponse response =
                service.create(1L, new CreateInterviewPracticeRequest(1L));

        assertEquals(10L, response.id());
        assertEquals("Java Backend", response.jobTitle());
        assertEquals("IN_PROGRESS", response.status());
        verify(aiService, times(2)).generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq(""));
        verify(promptBuilder).buildQuestionRetryPrompt("BASE_QUESTION_PROMPT");
        verify(txService)
                .createPractice(
                        eq(1L),
                        eq(1L),
                        argThat(
                                inputs ->
                                        inputs.size() == 5
                                                && inputs.stream()
                                                                .filter(
                                                                        q ->
                                                                                q.type()
                                                                                        == PracticeQuestionType
                                                                                                .TECH)
                                                                .count()
                                                        == 3
                                                && inputs.stream()
                                                                .filter(
                                                                        q ->
                                                                                q.type()
                                                                                        == PracticeQuestionType
                                                                                                .BEHAVIOR)
                                                                .count()
                                                        == 2),
                        any());
    }

    @Test
    @DisplayName(
            "Question generation throws friendly AI_INVALID_RESPONSE after two invalid replies")
    void createFailsAfterTwoInvalidReplies() {
        JobDetailDto job = mock(JobDetailDto.class);
        when(jobQueryService.getOpenPublicJob(1L)).thenReturn(job);
        when(candidatePublicService.getCandidateSkillSummaries(1L)).thenReturn(List.of());
        when(aiService.generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq("")))
                .thenReturn(new AiService.AiExplanation("bad", true))
                .thenReturn(
                        new AiService.AiExplanation(
                                "{\"questions\":[{\"question\":\"Q\",\"type\":\"TECH\"}]}", true));

        AiInvalidResponseException ex =
                assertThrows(
                        AiInvalidResponseException.class,
                        () -> service.create(1L, new CreateInterviewPracticeRequest(1L)));

        assertEquals(502, ex.getStatus().value());
        assertEquals("AI_INVALID_RESPONSE", ex.getCode());
        assertTrue(ex.getMessage().contains("không hợp lệ"));
        verify(aiService, times(2)).generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq(""));
        verify(txService, never()).createPractice(anyLong(), anyLong(), any(), any());
    }

    @Test
    @DisplayName("AI disabled returns 409 AI_DISABLED without retrying")
    void createThrowsAiDisabledWithoutRetry() {
        JobDetailDto job = mock(JobDetailDto.class);
        when(jobQueryService.getOpenPublicJob(1L)).thenReturn(job);
        when(candidatePublicService.getCandidateSkillSummaries(1L)).thenReturn(List.of());
        when(aiService.generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq("")))
                .thenReturn(new AiService.AiExplanation(AiService.DISABLED_MESSAGE, false));

        ConflictException ex =
                assertThrows(
                        ConflictException.class,
                        () -> service.create(1L, new CreateInterviewPracticeRequest(1L)));

        assertEquals("AI_DISABLED", ex.getCode());
        assertEquals(409, ex.getStatus().value());
        verify(aiService, times(1)).generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq(""));
    }

    @Test
    @DisplayName("Blank answer returns 400 and never calls the AI gateway")
    void blankAnswerDoesNotCallAi() {
        InterviewPractice practice = mock(InterviewPractice.class);
        when(practice.getId()).thenReturn(10L);
        when(practice.getStatus()).thenReturn(PracticeStatus.IN_PROGRESS);
        when(practice.getJobId()).thenReturn(1L);
        when(practiceRepository.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(practice));
        PracticeQuestion question = mock(PracticeQuestion.class);
        when(question.getId()).thenReturn(5L);
        when(questionRepository.findByPracticeIdOrderByQOrderAsc(10L))
                .thenReturn(List.of(question));

        ValidationException ex =
                assertThrows(
                        ValidationException.class,
                        () ->
                                service.submitAnswer(
                                        1L, 10L, 5L, new SubmitPracticeAnswerRequest("   ")));

        assertTrue(ex.getMessage().contains("không được để trống"));
        assertEquals(400, ex.getStatus().value());
        verify(aiService, never()).generate(anyLong(), any(), anyString(), anyString());
        verify(txService, never())
                .saveAnswer(
                        anyLong(),
                        anyLong(),
                        anyLong(),
                        anyString(),
                        any(),
                        anyString(),
                        anyString());
    }

    @Test
    @DisplayName("Answer evaluation averages three criteria and stores breakdown feedback")
    void answerEvaluationComputesAverageAndBreakdown() {
        InterviewPractice practice = mock(InterviewPractice.class);
        when(practice.getId()).thenReturn(10L);
        when(practice.getStatus()).thenReturn(PracticeStatus.IN_PROGRESS);
        when(practice.getJobId()).thenReturn(1L);
        when(practiceRepository.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(practice));
        PracticeQuestion question = mock(PracticeQuestion.class);
        when(question.getId()).thenReturn(5L);
        when(question.getType()).thenReturn(PracticeQuestionType.TECH);
        when(question.getQuestion()).thenReturn("Giải thích N+1?");
        when(questionRepository.findByPracticeIdOrderByQOrderAsc(10L))
                .thenReturn(List.of(question));
        when(jobQueryService.findJobSummariesByIds(Set.of(1L))).thenReturn(Map.of());
        when(aiService.generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq("")))
                .thenReturn(new AiService.AiExplanation(VALID_ANSWER_JSON, true));

        PracticeQuestion saved = mock(PracticeQuestion.class);
        when(saved.getId()).thenReturn(5L);
        when(saved.getPracticeId()).thenReturn(10L);
        when(saved.getQOrder()).thenReturn(1);
        when(saved.getQuestion()).thenReturn("Giải thích N+1?");
        when(saved.getType()).thenReturn(PracticeQuestionType.TECH);
        when(saved.getAnswer()).thenReturn("Dùng batch query.");
        when(saved.getScore()).thenReturn(new BigDecimal("8.00"));
        when(saved.getFeedback())
                .thenReturn("Đúng: 8/10 · Đủ: 7/10 · Rõ ràng: 9/10. Nhận xét cụ thể.");
        when(saved.getSuggestion()).thenReturn("Gợi ý cải thiện.");
        when(txService.saveAnswer(
                        eq(1L),
                        eq(10L),
                        eq(5L),
                        eq("Dùng batch query."),
                        any(),
                        anyString(),
                        anyString()))
                .thenReturn(saved);

        InterviewPracticeQuestionResponse response =
                service.submitAnswer(
                        1L, 10L, 5L, new SubmitPracticeAnswerRequest("  Dùng batch query.  "));

        assertEquals(new BigDecimal("8.00"), response.score());
        assertTrue(response.feedback().contains("Đúng: 8/10"));
        assertTrue(response.feedback().contains("Đủ: 7/10"));
        assertTrue(response.feedback().contains("Rõ ràng: 9/10"));
        verify(txService)
                .saveAnswer(
                        eq(1L),
                        eq(10L),
                        eq(5L),
                        eq("Dùng batch query."),
                        eq(new BigDecimal("8.00")),
                        eq("Đúng: 8/10 · Đủ: 7/10 · Rõ ràng: 9/10. Nhận xét cụ thể."),
                        eq("Gợi ý cải thiện."));
        verify(aiService, times(1)).generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq(""));
    }

    @Test
    @DisplayName("Answer evaluation retries once on invalid JSON and fails on second invalid reply")
    void answerEvaluationRetriesAndFailsAfterSecondInvalidReply() {
        InterviewPractice practice = mock(InterviewPractice.class);
        when(practice.getStatus()).thenReturn(PracticeStatus.IN_PROGRESS);
        when(practice.getJobId()).thenReturn(1L);
        when(practiceRepository.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(practice));
        PracticeQuestion question = mock(PracticeQuestion.class);
        when(question.getId()).thenReturn(5L);
        when(question.getType()).thenReturn(PracticeQuestionType.TECH);
        when(question.getQuestion()).thenReturn("Q");
        when(questionRepository.findByPracticeIdOrderByQOrderAsc(10L))
                .thenReturn(List.of(question));
        when(jobQueryService.findJobSummariesByIds(Set.of(1L))).thenReturn(Map.of());
        when(aiService.generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq("")))
                .thenReturn(new AiService.AiExplanation("{}", true))
                .thenReturn(new AiService.AiExplanation("not-json", true));

        AiInvalidResponseException ex =
                assertThrows(
                        AiInvalidResponseException.class,
                        () ->
                                service.submitAnswer(
                                        1L,
                                        10L,
                                        5L,
                                        new SubmitPracticeAnswerRequest("Câu trả lời")));

        assertEquals("AI_INVALID_RESPONSE", ex.getCode());
        verify(aiService, times(2)).generate(eq(1L), eq(AiFeature.PRACTICE), anyString(), eq(""));
        verify(promptBuilder).buildAnswerRetryPrompt("BASE_ANSWER_PROMPT");
        verify(txService, never())
                .saveAnswer(
                        anyLong(),
                        anyLong(),
                        anyLong(),
                        anyString(),
                        any(),
                        anyString(),
                        anyString());
    }

    @Test
    @DisplayName(
            "MockAiClient routes by startsWith marker even when candidate answer contains QUESTION_TASK_MARKER")
    void mockAiClientIgnoresQuestionMarkerInsideCandidateAnswer() {
        MockAiClient client = new MockAiClient(new AiProperties());
        AiConfigDto cfg =
                new AiConfigDto(
                        1L,
                        AiProvider.MOCK,
                        "mock",
                        BigDecimal.valueOf(0.3),
                        300,
                        100,
                        true,
                        null,
                        null,
                        0L);
        String prompt =
                new InterviewPracticePromptBuilder()
                        .buildAnswerPrompt(
                                "Java Backend",
                                "TECH",
                                "Giải thích REST API?",
                                "Tôi đã thử gõ "
                                        + InterviewPracticePromptBuilder.QUESTION_TASK_MARKER
                                        + " trong phần trả lời.");

        AiGenerationResult result = client.generate(prompt, cfg);

        assertTrue(result.text().contains("\"correctness\""));
    }
}
