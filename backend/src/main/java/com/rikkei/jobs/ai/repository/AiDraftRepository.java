package com.rikkei.jobs.ai.repository;

import com.rikkei.jobs.ai.model.AiDraft;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/** AI-02 draft history, always scoped to the owning candidate. */
@Repository
public interface AiDraftRepository extends JpaRepository<AiDraft, Long> {

    Page<AiDraft> findByCvIdAndUserIdOrderByCreatedAtDescIdDesc(
            Long cvId, Long userId, Pageable pageable);

    Optional<AiDraft> findByIdAndUserId(Long id, Long userId);
}
