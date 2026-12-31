package com.rikkei.jobs.ai.service;

import com.rikkei.jobs.ai.dto.AiConfigDto;
import com.rikkei.jobs.ai.dto.AiQuotaStatusDto;
import com.rikkei.jobs.ai.dto.ChatConversationListResponse;
import com.rikkei.jobs.ai.dto.ChatConversationMessagesResponse;
import com.rikkei.jobs.ai.dto.ChatConversationResponse;
import com.rikkei.jobs.ai.dto.ChatMessageResponse;
import com.rikkei.jobs.ai.dto.CreateConversationRequest;
import com.rikkei.jobs.ai.dto.CreateInterviewPracticeRequest;
import com.rikkei.jobs.ai.dto.InterviewPracticeQuestionResponse;
import com.rikkei.jobs.ai.dto.InterviewPracticeResponse;
import com.rikkei.jobs.ai.dto.SendChatMessageRequest;
import com.rikkei.jobs.ai.dto.SendChatMessageResponse;
import com.rikkei.jobs.ai.dto.SubmitPracticeAnswerRequest;
import com.rikkei.jobs.ai.model.AiFeature;
import com.rikkei.jobs.ai.model.ChatConversation;
import com.rikkei.jobs.ai.model.ChatConversationMode;
import com.rikkei.jobs.ai.model.ChatMessage;
import com.rikkei.jobs.ai.model.InterviewPractice;
import com.rikkei.jobs.ai.repository.ChatConversationRepository;
import com.rikkei.jobs.ai.repository.ChatMessageRepository;
import com.rikkei.jobs.ai.repository.InterviewPracticeRepository;
import com.rikkei.jobs.ai.repository.PracticeQuestionRepository;
import com.rikkei.jobs.ai.repository.PracticeQuestionRepository.AnsweredCount;
import com.rikkei.jobs.ai.service.AiService.AiDetailedResult;
import com.rikkei.jobs.candidate.dto.CandidatePublicSummaryDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.RateLimitException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobApplicationInfoDto;
import com.rikkei.jobs.company.service.JobQueryService;
import java.io.IOException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * AI-04 Career Assistant & Interview Chat service. Enforces candidate ownership (404 on foreign
 * IDs), shares AI-05 daily quota and provider config, injects contact-free competency context + 10
 * recent messages, and delegates INTERVIEW mode directly to AI-03 {@link InterviewPracticeService}.
 */
@Service
@Transactional(propagation = Propagation.NOT_SUPPORTED)
public class AiChatService {

    private static final Logger log = LoggerFactory.getLogger(AiChatService.class);
    private static final String CONVERSATION_NOT_FOUND = "Không tìm thấy cuộc hội thoại";
    private static final String DEFAULT_CAREER_TITLE = "Tư vấn nghề nghiệp mới";
    private static final String AI_DISABLED_MESSAGE =
            "Trợ lý AI đang tạm tắt bởi quản trị viên. Vui lòng thử lại sau.";
    private static final int RECENT_CONTEXT_LIMIT = 10;
    private static final int MESSAGE_MAX_LENGTH = 4000;
    private static final long SSE_TIMEOUT_MS = 120_000L;
    private static final int STREAM_CHUNK_CHARS = 36;
    private static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter RESET_FORMATTER =
            DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy").withZone(DISPLAY_ZONE);

    private final ChatConversationRepository conversationRepository;
    private final ChatMessageRepository messageRepository;
    private final AiChatTxService txService;
    private final AiChatPromptBuilder promptBuilder;
    private final AiService aiService;
    private final AiConfigService aiConfigService;
    private final AiAuditService aiAuditService;
    private final InterviewPracticeService interviewPracticeService;
    private final InterviewPracticeRepository practiceRepository;
    private final PracticeQuestionRepository practiceQuestionRepository;
    private final CandidatePublicService candidatePublicService;
    private final JobQueryService jobQueryService;
    private final Clock clock;
    private final AsyncTaskExecutor streamExecutor;

    public AiChatService(
            ChatConversationRepository conversationRepository,
            ChatMessageRepository messageRepository,
            AiChatTxService txService,
            AiChatPromptBuilder promptBuilder,
            AiService aiService,
            AiConfigService aiConfigService,
            AiAuditService aiAuditService,
            InterviewPracticeService interviewPracticeService,
            InterviewPracticeRepository practiceRepository,
            PracticeQuestionRepository practiceQuestionRepository,
            CandidatePublicService candidatePublicService,
            JobQueryService jobQueryService,
            Clock clock,
            @Qualifier("mvcTaskExecutor") AsyncTaskExecutor streamExecutor) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.txService = txService;
        this.promptBuilder = promptBuilder;
        this.aiService = aiService;
        this.aiConfigService = aiConfigService;
        this.aiAuditService = aiAuditService;
        this.interviewPracticeService = interviewPracticeService;
        this.practiceRepository = practiceRepository;
        this.practiceQuestionRepository = practiceQuestionRepository;
        this.candidatePublicService = candidatePublicService;
        this.jobQueryService = jobQueryService;
        this.clock = clock;
        this.streamExecutor = streamExecutor;
    }

    public ChatConversationListResponse listConversations(long userId) {
        List<ChatConversation> conversations =
                conversationRepository.findByUserIdOrderByUpdatedAtDescIdDesc(userId);
        AiQuotaStatusDto quota = buildQuotaStatus(userId);
        if (conversations.isEmpty()) {
            return new ChatConversationListResponse(List.of(), quota);
        }
        Set<Long> jobIds =
                conversations.stream()
                        .map(ChatConversation::getJobId)
                        .filter(id -> id != null && id > 0)
                        .collect(Collectors.toSet());
        Map<Long, JobApplicationInfoDto> jobsById =
                jobIds.isEmpty() ? Map.of() : jobQueryService.findJobSummariesByIds(jobIds);

        Set<Long> practiceIds =
                conversations.stream()
                        .map(ChatConversation::getPracticeId)
                        .filter(id -> id != null && id > 0)
                        .collect(Collectors.toSet());
        Map<Long, InterviewPractice> practicesById =
                practiceIds.isEmpty()
                        ? Map.of()
                        : practiceRepository.findAllById(practiceIds).stream()
                                .collect(
                                        Collectors.toMap(
                                                InterviewPractice::getId, Function.identity()));
        Map<Long, Integer> answeredByPracticeId =
                practiceIds.isEmpty()
                        ? Map.of()
                        : practiceQuestionRepository
                                .countAnsweredByPracticeIdIn(practiceIds)
                                .stream()
                                .collect(
                                        Collectors.toMap(
                                                AnsweredCount::practiceId,
                                                ac -> Math.toIntExact(ac.answeredCount()),
                                                (a, b) -> a));

        List<ChatConversationResponse> items =
                conversations.stream()
                        .map(
                                conversation ->
                                        toConversationResponse(
                                                conversation,
                                                conversation.getJobId() == null
                                                        ? null
                                                        : jobsById.get(conversation.getJobId()),
                                                conversation.getPracticeId() == null
                                                        ? null
                                                        : practicesById.get(
                                                                conversation.getPracticeId()),
                                                conversation.getPracticeId() == null
                                                        ? null
                                                        : answeredByPracticeId.getOrDefault(
                                                                conversation.getPracticeId(), 0),
                                                quota))
                        .toList();
        return new ChatConversationListResponse(items, quota);
    }

    public ChatConversationResponse createConversation(
            long userId, CreateConversationRequest request) {
        if (request == null || request.mode() == null) {
            throw new ValidationException("Cần chọn chế độ trò chuyện (CAREER hoặc INTERVIEW)");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (request.mode() == ChatConversationMode.CAREER) {
            String customTitle = trimToNull(request.title());
            String title = customTitle != null ? customTitle : DEFAULT_CAREER_TITLE;
            ChatConversation created =
                    txService.createConversationWithOptionalIntro(
                            userId, title, ChatConversationMode.CAREER, null, null, null, now);
            AiQuotaStatusDto quota = buildQuotaStatus(userId);
            return toConversationResponse(created, null, null, null, quota);
        }

        if (request.jobId() == null || request.jobId() <= 0) {
            throw new ValidationException(
                    "Vui lòng chọn tin tuyển dụng (JD) để bắt đầu luyện phỏng vấn");
        }

        InterviewPracticeResponse practice;
        try {
            practice =
                    interviewPracticeService.create(
                            userId, new CreateInterviewPracticeRequest(request.jobId()));
        } catch (RateLimitException ex) {
            throw buildRateLimitWithResetException(userId);
        }

        String title = buildInterviewTitle(practice);
        String introMessage = buildInterviewOpeningMessage(practice);
        ChatConversation created =
                txService.createConversationWithOptionalIntro(
                        userId,
                        title,
                        ChatConversationMode.INTERVIEW,
                        practice.jobId(),
                        practice.id(),
                        introMessage,
                        now);
        AiQuotaStatusDto quota = buildQuotaStatus(userId);
        return toConversationResponse(
                created,
                new JobApplicationInfoDto(
                        practice.jobId(),
                        practice.jobTitle(),
                        null,
                        practice.companyName(),
                        "APPROVED",
                        null),
                practice,
                quota);
    }

    public ChatConversationMessagesResponse getMessages(long userId, long conversationId) {
        ChatConversation conversation = requireOwnedConversation(userId, conversationId);
        List<ChatMessageResponse> messages =
                messageRepository
                        .findByConversationIdOrderByCreatedAtAscIdAsc(conversationId)
                        .stream()
                        .map(AiChatService::toMessageResponse)
                        .toList();
        InterviewPracticeResponse practice =
                conversation.getPracticeId() == null
                        ? null
                        : interviewPracticeService.getDetail(userId, conversation.getPracticeId());
        AiQuotaStatusDto quota = buildQuotaStatus(userId);
        JobApplicationInfoDto jobInfo =
                conversation.getJobId() == null
                        ? null
                        : jobQueryService
                                .findJobForApplication(conversation.getJobId())
                                .orElse(null);
        ChatConversationResponse conversationDto =
                practice != null
                        ? toConversationResponse(conversation, jobInfo, practice, quota)
                        : toConversationResponse(conversation, jobInfo, null, null, quota);
        return new ChatConversationMessagesResponse(conversationDto, messages, practice, quota);
    }

    public SendChatMessageResponse sendMessage(
            long userId, long conversationId, SendChatMessageRequest request) {
        PreparedTurn prepared = prepareAndPersistUserTurn(userId, conversationId, request);
        return executeAssistantTurn(prepared);
    }

    public SseEmitter streamMessage(
            long userId, long conversationId, SendChatMessageRequest request) {
        // Perform validation, ownership check, AI-enabled check, and quota preflight BEFORE
        // opening the SSE stream so 400 / 404 / 409 / 429 are returned cleanly as JSON errors.
        PreparedTurn prepared = prepareAndPersistUserTurn(userId, conversationId, request);

        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        AtomicBoolean cancelled = new AtomicBoolean(false);
        emitter.onCompletion(() -> cancelled.set(true));
        emitter.onTimeout(
                () -> {
                    cancelled.set(true);
                    emitter.complete();
                });
        emitter.onError(ex -> cancelled.set(true));

        // Provider calls block, so they run on the bounded MVC pool, never on the common pool.
        streamExecutor.execute(
                () -> {
                    try {
                        emitter.send(
                                SseEmitter.event()
                                        .name("user_message")
                                        .data(
                                                toMessageResponse(prepared.userMessage()),
                                                MediaType.APPLICATION_JSON));
                        SendChatMessageResponse response = executeAssistantTurn(prepared);
                        String fullText = response.assistantMessage().content();
                        List<String> chunks = splitIntoStreamChunks(fullText);
                        for (String chunk : chunks) {
                            if (cancelled.get()) {
                                return;
                            }
                            emitter.send(
                                    SseEmitter.event()
                                            .name("delta")
                                            .data(
                                                    Map.of("delta", chunk),
                                                    MediaType.APPLICATION_JSON));
                        }
                        if (!cancelled.get()) {
                            emitter.send(
                                    SseEmitter.event()
                                            .name("done")
                                            .data(response, MediaType.APPLICATION_JSON));
                            emitter.complete();
                        }
                    } catch (IOException ioEx) {
                        cancelled.set(true);
                        log.debug(
                                "SSE client disconnected during AI-04 stream for conversationId={}",
                                conversationId);
                    } catch (RuntimeException ex) {
                        cancelled.set(true);
                        log.warn(
                                "AI-04 stream failed for conversationId={}: {}",
                                conversationId,
                                ex.getClass().getSimpleName());
                        try {
                            String code =
                                    ex
                                                    instanceof
                                                    com.rikkei.jobs.common.exception.ApiException
                                                            apiEx
                                            ? apiEx.getCode()
                                            : "AI_STREAM_ERROR";
                            String msg =
                                    ex instanceof com.rikkei.jobs.common.exception.ApiException
                                            ? ex.getMessage()
                                            : "Không thể nhận phản hồi từ trợ lý AI. Vui lòng thử lại.";
                            emitter.send(
                                    SseEmitter.event()
                                            .name("error")
                                            .data(
                                                    Map.of("code", code, "message", msg),
                                                    MediaType.APPLICATION_JSON));
                            emitter.complete();
                        } catch (Exception ignored) {
                            emitter.completeWithError(ex);
                        }
                    }
                });

        return emitter;
    }

    private PreparedTurn prepareAndPersistUserTurn(
            long userId, long conversationId, SendChatMessageRequest request) {
        if (conversationId <= 0) {
            throw new ResourceNotFoundException(CONVERSATION_NOT_FOUND);
        }
        String content =
                request == null || request.content() == null ? "" : request.content().trim();
        if (content.isEmpty()) {
            throw new ValidationException("Nội dung tin nhắn không được để trống");
        }
        if (content.length() > MESSAGE_MAX_LENGTH) {
            throw new ValidationException(
                    "Nội dung tin nhắn tối đa " + MESSAGE_MAX_LENGTH + " ký tự");
        }

        ChatConversation conversation = requireOwnedConversation(userId, conversationId);

        AiConfigDto config = aiConfigService.get();
        if (!config.enabled()) {
            throw new ConflictException("AI_DISABLED", AI_DISABLED_MESSAGE);
        }

        if (conversation.getMode() == ChatConversationMode.INTERVIEW) {
            InterviewPracticeResponse practice =
                    requireOwnedPracticeForConversation(userId, conversation);
            if ("DONE".equalsIgnoreCase(practice.status())) {
                throw new ConflictException(
                        "PRACTICE_ALREADY_DONE",
                        "Buổi luyện phỏng vấn đã hoàn thành. Hãy tạo cuộc hội thoại mới để tiếp tục luyện tập.");
            }
        }

        AiQuotaStatusDto quota = buildQuotaStatus(userId);
        if (quota.remainingToday() <= 0) {
            throw buildRateLimitException(quota);
        }

        List<ChatMessage> recentContext = List.of();
        if (conversation.getMode() == ChatConversationMode.CAREER) {
            List<ChatMessage> latestDesc =
                    messageRepository.findByConversationIdOrderByCreatedAtDescIdDesc(
                            conversationId, PageRequest.of(0, RECENT_CONTEXT_LIMIT));
            List<ChatMessage> chronologicalMessages = new ArrayList<>(latestDesc);
            Collections.reverse(chronologicalMessages);
            recentContext = chronologicalMessages;
        }

        boolean shouldRenameTitle =
                conversation.getMode() == ChatConversationMode.CAREER
                        && DEFAULT_CAREER_TITLE.equals(conversation.getTitle());

        OffsetDateTime now = OffsetDateTime.now(clock);
        ChatMessage savedUserMessage =
                txService.saveUserMessageAndTouch(
                        userId, conversationId, content, shouldRenameTitle, now);

        return new PreparedTurn(userId, conversation, savedUserMessage, recentContext);
    }

    private SendChatMessageResponse executeAssistantTurn(PreparedTurn prepared) {
        long userId = prepared.userId();
        ChatConversation conversation = prepared.conversation();
        ChatMessage userMessage = prepared.userMessage();

        if (conversation.getMode() == ChatConversationMode.INTERVIEW) {
            return executeInterviewTurn(userId, conversation, userMessage);
        }

        CandidatePublicSummaryDto profile =
                candidatePublicService.getCandidateSummary(userId).orElse(null);
        String targetPositionName =
                candidatePublicService.getTargetPositionName(userId).orElse(null);
        List<CandidateSkillSummaryDto> skillSummaries =
                candidatePublicService.getCandidateSkillSummaries(userId);

        String prompt =
                promptBuilder.buildCareerChatPrompt(
                        profile,
                        targetPositionName,
                        skillSummaries,
                        prepared.recentContextBeforeCurrent(),
                        userMessage.getContent());

        AiDetailedResult aiResult;
        try {
            aiResult =
                    aiService.generateDetailed(
                            userId,
                            AiFeature.CHAT,
                            prompt,
                            "Xin lỗi, trợ lý AI hiện đang tạm gián đoạn. Bạn vui lòng thử lại sau ít phút.");
        } catch (RateLimitException ex) {
            throw buildRateLimitWithResetException(userId);
        }

        if (AiService.DISABLED_MESSAGE.equals(aiResult.text())) {
            throw new ConflictException("AI_DISABLED", AI_DISABLED_MESSAGE);
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        ChatMessage savedAssistant =
                txService.saveAssistantMessageAndTouch(
                        userId, conversation.getId(), aiResult.text(), aiResult.tokensOut(), now);

        ChatConversation refreshed = requireOwnedConversation(userId, conversation.getId());
        AiQuotaStatusDto quota = buildQuotaStatus(userId);
        return new SendChatMessageResponse(
                toMessageResponse(userMessage),
                toMessageResponse(savedAssistant),
                toConversationResponse(refreshed, null, null, null, quota),
                null,
                quota);
    }

    private SendChatMessageResponse executeInterviewTurn(
            long userId, ChatConversation conversation, ChatMessage userMessage) {
        InterviewPracticeResponse currentPractice =
                requireOwnedPracticeForConversation(userId, conversation);
        InterviewPracticeQuestionResponse currentQuestion =
                currentPractice.questions().stream()
                        .filter(q -> q.score() == null || q.answer() == null)
                        .findFirst()
                        .orElseThrow(
                                () ->
                                        new ConflictException(
                                                "PRACTICE_ALREADY_DONE",
                                                "Buổi luyện phỏng vấn đã hoàn thành."));

        InterviewPracticeQuestionResponse evaluatedQuestion;
        try {
            evaluatedQuestion =
                    interviewPracticeService.submitAnswer(
                            userId,
                            currentPractice.id(),
                            currentQuestion.id(),
                            new SubmitPracticeAnswerRequest(userMessage.getContent()));
        } catch (RateLimitException ex) {
            throw buildRateLimitWithResetException(userId);
        }

        InterviewPracticeResponse updatedPractice =
                interviewPracticeService.getDetail(userId, currentPractice.id());
        InterviewPracticeQuestionResponse nextQuestion =
                updatedPractice.questions().stream()
                        .filter(q -> q.score() == null || q.answer() == null)
                        .findFirst()
                        .orElse(null);

        if (nextQuestion == null && !"DONE".equalsIgnoreCase(updatedPractice.status())) {
            updatedPractice = interviewPracticeService.finish(userId, currentPractice.id());
        }

        String replyMarkdown =
                buildInterviewReplyMarkdown(evaluatedQuestion, nextQuestion, updatedPractice);
        OffsetDateTime now = OffsetDateTime.now(clock);
        ChatMessage savedAssistant =
                txService.saveAssistantMessageAndTouch(
                        userId, conversation.getId(), replyMarkdown, null, now);

        ChatConversation refreshed = requireOwnedConversation(userId, conversation.getId());
        AiQuotaStatusDto quota = buildQuotaStatus(userId);
        JobApplicationInfoDto jobInfo =
                refreshed.getJobId() == null
                        ? null
                        : jobQueryService.findJobForApplication(refreshed.getJobId()).orElse(null);

        return new SendChatMessageResponse(
                toMessageResponse(userMessage),
                toMessageResponse(savedAssistant),
                toConversationResponse(refreshed, jobInfo, updatedPractice, quota),
                updatedPractice,
                quota);
    }

    private ChatConversation requireOwnedConversation(long userId, long conversationId) {
        if (conversationId <= 0) {
            throw new ResourceNotFoundException(CONVERSATION_NOT_FOUND);
        }
        return conversationRepository
                .findByIdAndUserId(conversationId, userId)
                .orElseThrow(() -> new ResourceNotFoundException(CONVERSATION_NOT_FOUND));
    }

    private InterviewPracticeResponse requireOwnedPracticeForConversation(
            long userId, ChatConversation conversation) {
        if (conversation.getPracticeId() == null) {
            throw new ConflictException(
                    "PRACTICE_LINK_MISSING",
                    "Cuộc hội thoại phỏng vấn chưa liên kết bài luyện phỏng vấn hợp lệ.");
        }
        return interviewPracticeService.getDetail(userId, conversation.getPracticeId());
    }

    private AiQuotaStatusDto buildQuotaStatus(long userId) {
        AiConfigDto config = aiConfigService.get();
        LocalDate utcToday = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        int dailyLimit = Math.max(0, config.dailyLimitPerUser());
        int usedToday = aiAuditService.getUsedCount(userId, utcToday);
        int remainingToday = Math.max(0, dailyLimit - usedToday);
        OffsetDateTime resetAt = utcToday.plusDays(1).atStartOfDay().atOffset(ZoneOffset.UTC);
        return new AiQuotaStatusDto(
                usedToday,
                dailyLimit,
                remainingToday,
                resetAt,
                config.enabled(),
                config.provider().name());
    }

    private RateLimitException buildRateLimitWithResetException(long userId) {
        return buildRateLimitException(buildQuotaStatus(userId));
    }

    private static RateLimitException buildRateLimitException(AiQuotaStatusDto quota) {
        String vnReset = RESET_FORMATTER.format(quota.resetAt());
        String msg =
                String.format(
                        "Bạn đã đạt hạn mức %d/%d lượt sử dụng AI trong ngày. Hạn mức sẽ được làm mới lúc %s (giờ Việt Nam).",
                        quota.usedToday(), quota.dailyLimit(), vnReset);
        return new RateLimitException(msg);
    }

    private static String buildInterviewTitle(InterviewPracticeResponse practice) {
        String base = "Phỏng vấn: " + practice.jobTitle();
        return base.length() <= 200 ? base : base.substring(0, 197) + "...";
    }

    private static String buildInterviewOpeningMessage(InterviewPracticeResponse practice) {
        InterviewPracticeQuestionResponse first = practice.questions().getFirst();
        String typeLabel = "TECH".equalsIgnoreCase(first.type()) ? "Kỹ thuật" : "Hành vi";
        return new StringBuilder()
                .append("### Buổi luyện phỏng vấn theo JD (AI-03)\n\n")
                .append("- **Vị trí:** ")
                .append(practice.jobTitle())
                .append('\n')
                .append("- **Doanh nghiệp:** ")
                .append(practice.companyName())
                .append('\n')
                .append("- **Số câu hỏi:** ")
                .append(practice.questions().size())
                .append(
                        " câu (Kỹ thuật & Hành vi). Sau mỗi câu trả lời, mình sẽ chấm điểm theo 3 tiêu chí (*Đúng, Đủ, Rõ ràng*) và gợi ý cải thiện.\n\n")
                .append("---\n\n")
                .append("### Câu hỏi 1/")
                .append(practice.questions().size())
                .append(" (")
                .append(typeLabel)
                .append(")\n\n")
                .append(first.question())
                .toString();
    }

    private static String buildInterviewReplyMarkdown(
            InterviewPracticeQuestionResponse evaluated,
            InterviewPracticeQuestionResponse nextQuestion,
            InterviewPracticeResponse practice) {
        boolean isLowScore = evaluated.score() != null && evaluated.score().doubleValue() < 5.0;
        String suggestionHeading =
                isLowScore ? "**Đáp án tham khảo đúng & Gợi ý sửa:** " : "**Gợi ý cải thiện:** ";
        StringBuilder sb = new StringBuilder();
        sb.append("### Đánh giá câu ")
                .append(evaluated.qOrder())
                .append("/5 — Điểm: **")
                .append(evaluated.score())
                .append("/10**\n\n")
                .append("- **Nhận xét:** ")
                .append(evaluated.feedback())
                .append('\n')
                .append("- ")
                .append(suggestionHeading)
                .append(evaluated.suggestion());

        if (nextQuestion != null) {
            String typeLabel =
                    "TECH".equalsIgnoreCase(nextQuestion.type()) ? "Kỹ thuật" : "Hành vi";
            sb.append("\n\n---\n\n")
                    .append("### Câu hỏi tiếp theo (")
                    .append(nextQuestion.qOrder())
                    .append("/5 · ")
                    .append(typeLabel)
                    .append(")\n\n")
                    .append(nextQuestion.question());
        } else {
            sb.append("\n\n---\n\n")
                    .append("### Tổng kết buổi luyện phỏng vấn\n\n")
                    .append("- **Điểm tổng kết:** **")
                    .append(practice.overallScore())
                    .append("/10**\n")
                    .append("- **Tổng hợp đánh giá:** ")
                    .append(practice.summary());
        }
        return sb.toString();
    }

    private static List<String> splitIntoStreamChunks(String content) {
        if (content == null || content.isEmpty()) {
            return List.of();
        }
        List<String> chunks = new ArrayList<>();
        int index = 0;
        while (index < content.length()) {
            int nextEnd = Math.min(content.length(), index + STREAM_CHUNK_CHARS);
            if (nextEnd < content.length()) {
                int spacePos = content.lastIndexOf(' ', nextEnd);
                if (spacePos > index) {
                    nextEnd = spacePos + 1;
                }
            }
            chunks.add(content.substring(index, nextEnd));
            index = nextEnd;
        }
        return chunks;
    }

    private static ChatConversationResponse toConversationResponse(
            ChatConversation conversation,
            JobApplicationInfoDto jobInfo,
            InterviewPracticeResponse practice,
            AiQuotaStatusDto quota) {
        int answeredCount =
                (int) practice.questions().stream().filter(q -> q.score() != null).count();
        return new ChatConversationResponse(
                conversation.getId(),
                conversation.getTitle(),
                conversation.getMode(),
                conversation.getJobId(),
                jobInfo != null ? jobInfo.title() : practice.jobTitle(),
                jobInfo != null ? jobInfo.companyName() : practice.companyName(),
                conversation.getPracticeId(),
                practice.status(),
                practice.overallScore(),
                answeredCount,
                practice.questions().size(),
                conversation.getCreatedAt(),
                conversation.getUpdatedAt(),
                quota);
    }

    private static ChatConversationResponse toConversationResponse(
            ChatConversation conversation,
            JobApplicationInfoDto jobInfo,
            InterviewPractice practice,
            Integer answeredCount,
            AiQuotaStatusDto quota) {
        return new ChatConversationResponse(
                conversation.getId(),
                conversation.getTitle(),
                conversation.getMode(),
                conversation.getJobId(),
                jobInfo != null ? jobInfo.title() : null,
                jobInfo != null ? jobInfo.companyName() : null,
                conversation.getPracticeId(),
                practice != null ? practice.getStatus().name() : null,
                practice != null ? practice.getOverallScore() : null,
                answeredCount,
                practice != null ? 5 : null,
                conversation.getCreatedAt(),
                conversation.getUpdatedAt(),
                quota);
    }

    private static ChatMessageResponse toMessageResponse(ChatMessage msg) {
        return new ChatMessageResponse(
                msg.getId(),
                msg.getConversationId(),
                msg.getRole(),
                msg.getContent(),
                msg.getTokens(),
                msg.getCreatedAt());
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private record PreparedTurn(
            long userId,
            ChatConversation conversation,
            ChatMessage userMessage,
            List<ChatMessage> recentContextBeforeCurrent) {}
}
