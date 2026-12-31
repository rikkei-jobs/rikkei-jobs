package com.rikkei.jobs.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.ai.dto.AiConfigDto;
import com.rikkei.jobs.ai.dto.CreateConversationRequest;
import com.rikkei.jobs.ai.dto.CreateInterviewPracticeRequest;
import com.rikkei.jobs.ai.dto.InterviewPracticeQuestionResponse;
import com.rikkei.jobs.ai.dto.InterviewPracticeResponse;
import com.rikkei.jobs.ai.dto.SendChatMessageRequest;
import com.rikkei.jobs.ai.model.AiFeature;
import com.rikkei.jobs.ai.model.ChatConversation;
import com.rikkei.jobs.ai.model.ChatConversationMode;
import com.rikkei.jobs.ai.model.ChatMessage;
import com.rikkei.jobs.ai.model.ChatMessageRole;
import com.rikkei.jobs.ai.repository.ChatConversationRepository;
import com.rikkei.jobs.ai.repository.ChatMessageRepository;
import com.rikkei.jobs.ai.repository.InterviewPracticeRepository;
import com.rikkei.jobs.ai.repository.PracticeQuestionRepository;
import com.rikkei.jobs.ai.service.AiAuditService;
import com.rikkei.jobs.ai.service.AiChatPromptBuilder;
import com.rikkei.jobs.ai.service.AiChatService;
import com.rikkei.jobs.ai.service.AiChatTxService;
import com.rikkei.jobs.ai.service.AiConfigService;
import com.rikkei.jobs.ai.service.AiProvider;
import com.rikkei.jobs.ai.service.AiService;
import com.rikkei.jobs.ai.service.AiService.AiDetailedResult;
import com.rikkei.jobs.ai.service.InterviewPracticeService;
import com.rikkei.jobs.candidate.dto.CandidatePublicSummaryDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.RateLimitException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.service.JobQueryService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.core.task.SimpleAsyncTaskExecutor;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.util.ReflectionTestUtils;

@DisplayName(
        "AI-04 AiChatService Unit Tests (Context PII Exclusion, Quota+Reset, Ownership & AI-03 Delegation)")
class AiChatServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-23T10:00:00Z");
    private static final Clock CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);

    private ChatConversationRepository conversationRepo;
    private ChatMessageRepository messageRepo;
    private AiChatTxService txService;
    private AiChatPromptBuilder promptBuilder;
    private AiService aiService;
    private AiConfigService configService;
    private AiAuditService auditService;
    private InterviewPracticeService practiceService;
    private InterviewPracticeRepository practiceRepo;
    private PracticeQuestionRepository questionRepo;
    private CandidatePublicService candidatePublicService;
    private JobQueryService jobQueryService;
    private AiChatService service;

    @BeforeEach
    void setUp() {
        conversationRepo = mock(ChatConversationRepository.class);
        messageRepo = mock(ChatMessageRepository.class);
        txService = mock(AiChatTxService.class);
        promptBuilder = new AiChatPromptBuilder();
        aiService = mock(AiService.class);
        configService = mock(AiConfigService.class);
        auditService = mock(AiAuditService.class);
        practiceService = mock(InterviewPracticeService.class);
        practiceRepo = mock(InterviewPracticeRepository.class);
        questionRepo = mock(PracticeQuestionRepository.class);
        candidatePublicService = mock(CandidatePublicService.class);
        jobQueryService = mock(JobQueryService.class);

        service =
                new AiChatService(
                        conversationRepo,
                        messageRepo,
                        txService,
                        promptBuilder,
                        aiService,
                        configService,
                        auditService,
                        practiceService,
                        practiceRepo,
                        questionRepo,
                        candidatePublicService,
                        jobQueryService,
                        CLOCK,
                        new SimpleAsyncTaskExecutor());

        when(configService.get())
                .thenReturn(
                        new AiConfigDto(
                                1L,
                                AiProvider.MOCK,
                                "mock",
                                new BigDecimal("0.30"),
                                1024,
                                30,
                                true,
                                null,
                                OffsetDateTime.ofInstant(FIXED_INSTANT, ZoneOffset.UTC),
                                0L));
    }

    @Test
    @DisplayName("CAREER prompt includes competency summary + max 10 messages without PII")
    void sendCareerMessageBuildsContactFreeContextAndSavesTurn() {
        OffsetDateTime now = OffsetDateTime.ofInstant(FIXED_INSTANT, ZoneOffset.UTC);
        ChatConversation conversation =
                new ChatConversation(
                        1L, "Tư vấn nghề nghiệp mới", ChatConversationMode.CAREER, null, null, now);
        ReflectionTestUtils.setField(conversation, "id", 10L);
        when(conversationRepo.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(conversation));
        when(auditService.getUsedCount(1L, LocalDate.of(2026, 12, 23))).thenReturn(2, 3);
        when(messageRepo.findByConversationIdOrderByCreatedAtDescIdDesc(10L, PageRequest.of(0, 10)))
                .thenReturn(
                        List.of(
                                new ChatMessage(
                                        10L,
                                        ChatMessageRole.USER,
                                        "Câu trước",
                                        null,
                                        now.minusMinutes(1))));
        ChatMessage savedUser =
                new ChatMessage(10L, ChatMessageRole.USER, "Học Spring Boot", null, now);
        ReflectionTestUtils.setField(savedUser, "id", 100L);
        when(txService.saveUserMessageAndTouch(1L, 10L, "Học Spring Boot", true, now))
                .thenReturn(savedUser);
        when(candidatePublicService.getCandidateSummary(1L))
                .thenReturn(
                        Optional.of(
                                new CandidatePublicSummaryDto(
                                        1L,
                                        "Nguyễn Văn An",
                                        "Java Backend Developer",
                                        "Đang luyện Spring Boot",
                                        "Kỹ sư phần mềm",
                                        "KS25",
                                        "K25",
                                        null,
                                        true)));
        when(candidatePublicService.getTargetPositionName(1L))
                .thenReturn(Optional.of("Backend Java"));
        when(candidatePublicService.getCandidateSkillSummaries(1L))
                .thenReturn(
                        List.of(
                                new CandidateSkillSummaryDto(
                                        1,
                                        "JAVA",
                                        "Java Core",
                                        new BigDecimal("82"),
                                        null,
                                        "Tốt")));
        when(aiService.generateDetailed(anyLong(), eq(AiFeature.CHAT), anyString(), anyString()))
                .thenReturn(new AiDetailedResult("### Gợi ý\nHọc JPA", false, 20, 45));
        ChatMessage savedAssistant =
                new ChatMessage(10L, ChatMessageRole.ASSISTANT, "### Gợi ý\nHọc JPA", 45, now);
        ReflectionTestUtils.setField(savedAssistant, "id", 101L);
        when(txService.saveAssistantMessageAndTouch(eq(1L), eq(10L), anyString(), eq(45), any()))
                .thenReturn(savedAssistant);

        var res = service.sendMessage(1L, 10L, new SendChatMessageRequest("Học Spring Boot"));

        assertEquals("### Gợi ý\nHọc JPA", res.assistantMessage().content());
        assertEquals(27, res.quota().remainingToday());
        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(aiService)
                .generateDetailed(eq(1L), eq(AiFeature.CHAT), promptCaptor.capture(), anyString());
        String builtPrompt = promptCaptor.getValue();
        assertTrue(builtPrompt.startsWith(AiChatPromptBuilder.CAREER_CHAT_MARKER));
        assertTrue(builtPrompt.contains("Backend Java"));
        assertTrue(builtPrompt.contains("Java Core (82/100"));
        assertFalse(builtPrompt.contains("candidate1@"));
        assertFalse(builtPrompt.contains("0901234567"));
    }

    @Test
    @DisplayName("Exhausted daily quota (30/30) rejects with 429 RATE_LIMITED and reset timestamp")
    void rejectsWhenQuotaExhaustedWithResetTime() {
        OffsetDateTime now = OffsetDateTime.ofInstant(FIXED_INSTANT, ZoneOffset.UTC);
        ChatConversation conversation =
                new ChatConversation(1L, "Chat", ChatConversationMode.CAREER, null, null, now);
        when(conversationRepo.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(conversation));
        when(auditService.getUsedCount(1L, LocalDate.of(2026, 12, 23))).thenReturn(30);

        RateLimitException ex =
                assertThrows(
                        RateLimitException.class,
                        () -> service.sendMessage(1L, 10L, new SendChatMessageRequest("Hỏi thêm")));
        assertEquals(429, ex.getStatus().value());
        assertTrue(ex.getMessage().contains("30/30"));
        assertTrue(ex.getMessage().contains("07:00 24/12/2026"));
        verifyNoInteractions(aiService);
    }

    @Test
    @DisplayName("Foreign conversation returns 404 ResourceNotFoundException")
    void foreignConversationThrows404() {
        when(conversationRepo.findByIdAndUserId(99L, 2L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.getMessages(2L, 99L));
    }

    @Test
    @DisplayName("INTERVIEW conversation creation delegates to AI-03 InterviewPracticeService")
    void createInterviewConversationDelegatesToAi03() {
        OffsetDateTime now = OffsetDateTime.ofInstant(FIXED_INSTANT, ZoneOffset.UTC);
        InterviewPracticeResponse practice =
                new InterviewPracticeResponse(
                        55L,
                        1L,
                        "Java Backend Engineer",
                        "Rikkeisoft",
                        "IN_PROGRESS",
                        null,
                        null,
                        now,
                        List.of(
                                new InterviewPracticeQuestionResponse(
                                        501L,
                                        55L,
                                        1,
                                        "REST API là gì?",
                                        "TECH",
                                        null,
                                        null,
                                        null,
                                        null)));
        when(practiceService.create(1L, new CreateInterviewPracticeRequest(1L)))
                .thenReturn(practice);
        when(auditService.getUsedCount(1L, LocalDate.of(2026, 12, 23))).thenReturn(1);
        when(txService.createConversationWithOptionalIntro(
                        eq(1L),
                        anyString(),
                        eq(ChatConversationMode.INTERVIEW),
                        eq(1L),
                        eq(55L),
                        anyString(),
                        any()))
                .thenReturn(
                        new ChatConversation(
                                1L,
                                "Phỏng vấn: Java Backend Engineer",
                                ChatConversationMode.INTERVIEW,
                                1L,
                                55L,
                                now));

        var created =
                service.createConversation(
                        1L,
                        new CreateConversationRequest(ChatConversationMode.INTERVIEW, 1L, null));

        assertEquals(ChatConversationMode.INTERVIEW, created.mode());
        assertEquals(55L, created.practiceId());
        assertEquals("Java Backend Engineer", created.jobTitle());
        verify(practiceService).create(1L, new CreateInterviewPracticeRequest(1L));
    }

    @Test
    @DisplayName("Blank message or INTERVIEW without jobId throws ValidationException")
    void validatesBlankInputs() {
        assertThrows(
                ValidationException.class,
                () ->
                        service.createConversation(
                                1L,
                                new CreateConversationRequest(
                                        ChatConversationMode.INTERVIEW, null, null)));
        assertThrows(
                ValidationException.class,
                () -> service.sendMessage(1L, 10L, new SendChatMessageRequest("   ")));
    }
}
