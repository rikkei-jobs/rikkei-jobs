package com.rikkei.jobs.ai.repository;

import com.rikkei.jobs.ai.model.ChatMessage;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/** Persistence contract for AI-04 chat messages. */
public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    List<ChatMessage> findByConversationIdOrderByCreatedAtAscIdAsc(Long conversationId);

    List<ChatMessage> findByConversationIdOrderByCreatedAtDescIdDesc(
            Long conversationId, Pageable pageable);
}
