package com.rikkei.jobs.ai.repository;

import com.rikkei.jobs.ai.model.ChatConversation;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Persistence contract for AI-04 chat conversations. */
public interface ChatConversationRepository extends JpaRepository<ChatConversation, Long> {

    List<ChatConversation> findByUserIdOrderByUpdatedAtDescIdDesc(Long userId);

    Optional<ChatConversation> findByIdAndUserId(Long id, Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM ChatConversation c WHERE c.id = :id AND c.userId = :userId")
    Optional<ChatConversation> findByIdAndUserIdForUpdate(
            @Param("id") Long id, @Param("userId") Long userId);
}
