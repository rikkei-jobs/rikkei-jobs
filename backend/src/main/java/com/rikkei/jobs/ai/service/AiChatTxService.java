package com.rikkei.jobs.ai.service;

import com.rikkei.jobs.ai.model.ChatConversation;
import com.rikkei.jobs.ai.model.ChatConversationMode;
import com.rikkei.jobs.ai.model.ChatMessage;
import com.rikkei.jobs.ai.model.ChatMessageRole;
import com.rikkei.jobs.ai.repository.ChatConversationRepository;
import com.rikkei.jobs.ai.repository.ChatMessageRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Short transactional persistence helper for AI-04 conversations and messages. AI provider HTTP
 * calls NEVER run inside these transactions (Rule 13).
 */
@Service
public class AiChatTxService {

    private static final String CONVERSATION_NOT_FOUND = "Không tìm thấy cuộc hội thoại";
    private static final int AUTO_TITLE_MAX_LEN = 80;

    private final ChatConversationRepository conversationRepository;
    private final ChatMessageRepository messageRepository;

    public AiChatTxService(
            ChatConversationRepository conversationRepository,
            ChatMessageRepository messageRepository) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
    }

    @Transactional(rollbackFor = Exception.class)
    public ChatConversation createConversationWithOptionalIntro(
            long userId,
            String title,
            ChatConversationMode mode,
            Long jobId,
            Long practiceId,
            String initialAssistantMessage,
            OffsetDateTime now) {
        ChatConversation saved =
                conversationRepository.saveAndFlush(
                        new ChatConversation(userId, title, mode, jobId, practiceId, now));
        if (initialAssistantMessage != null && !initialAssistantMessage.isBlank()) {
            messageRepository.saveAndFlush(
                    new ChatMessage(
                            saved.getId(),
                            ChatMessageRole.ASSISTANT,
                            initialAssistantMessage,
                            null,
                            now));
        }
        return saved;
    }

    @Transactional(rollbackFor = Exception.class)
    public ChatMessage saveUserMessageAndTouch(
            long userId,
            long conversationId,
            String content,
            boolean updateTitleFromContent,
            OffsetDateTime now) {
        ChatConversation conversation =
                conversationRepository
                        .findByIdAndUserIdForUpdate(conversationId, userId)
                        .orElseThrow(() -> new ResourceNotFoundException(CONVERSATION_NOT_FOUND));
        if (updateTitleFromContent) {
            conversation.renameTitle(truncateTitle(content), now);
        } else {
            conversation.touch(now);
        }
        conversationRepository.saveAndFlush(conversation);
        return messageRepository.saveAndFlush(
                new ChatMessage(conversationId, ChatMessageRole.USER, content, null, now));
    }

    @Transactional(rollbackFor = Exception.class)
    public ChatMessage saveAssistantMessageAndTouch(
            long userId, long conversationId, String content, Integer tokens, OffsetDateTime now) {
        ChatConversation conversation =
                conversationRepository
                        .findByIdAndUserIdForUpdate(conversationId, userId)
                        .orElseThrow(() -> new ResourceNotFoundException(CONVERSATION_NOT_FOUND));
        conversation.touch(now);
        conversationRepository.saveAndFlush(conversation);
        return messageRepository.saveAndFlush(
                new ChatMessage(conversationId, ChatMessageRole.ASSISTANT, content, tokens, now));
    }

    private static String truncateTitle(String raw) {
        String singleLine = raw.replaceAll("\\s+", " ").trim();
        if (singleLine.length() <= AUTO_TITLE_MAX_LEN) {
            return singleLine;
        }
        return singleLine.substring(0, AUTO_TITLE_MAX_LEN - 3) + "...";
    }
}
