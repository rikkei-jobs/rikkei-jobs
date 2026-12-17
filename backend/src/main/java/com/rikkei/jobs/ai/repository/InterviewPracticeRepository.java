package com.rikkei.jobs.ai.repository;

import com.rikkei.jobs.ai.model.InterviewPractice;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for AI-03 interview practice sessions. */
public interface InterviewPracticeRepository extends JpaRepository<InterviewPractice, Long> {

    Page<InterviewPractice> findByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);

    Optional<InterviewPractice> findByIdAndUserId(Long id, Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM InterviewPractice p WHERE p.id = :id AND p.userId = :userId")
    Optional<InterviewPractice> findByIdAndUserIdForUpdate(
            @Param("id") Long id, @Param("userId") Long userId);
}
