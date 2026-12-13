package com.rikkei.jobs.ai.repository;

import com.rikkei.jobs.ai.model.AiDraft;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** AI-02 draft history, always scoped to the owning candidate. */
public interface AiDraftRepository extends JpaRepository<AiDraft, Long> {

    Page<AiDraft> findByCvIdAndUserIdOrderByCreatedAtDescIdDesc(
            Long cvId, Long userId, Pageable pageable);

    Optional<AiDraft> findByIdAndUserId(Long id, Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM AiDraft d WHERE d.id = :id AND d.userId = :userId")
    Optional<AiDraft> findByIdAndUserIdForUpdate(
            @Param("id") Long id, @Param("userId") Long userId);
}
