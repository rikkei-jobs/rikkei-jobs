package com.rikkei.jobs.internship.repository;

import com.rikkei.jobs.internship.model.Internship;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InternshipRepository extends JpaRepository<Internship, Long> {
    boolean existsByUserIdAndBatchIdAndMentorEmailIgnoreCase(
            Long userId, String batchId, String mentorEmail);

    List<Internship> findAllByMentorEmailIgnoreCase(String mentorEmail);

    List<Internship> findAllByMentorEmailIgnoreCaseAndBatchId(String mentorEmail, String batchId);

    @EntityGraph(attributePaths = "tasks")
    List<Internship> findAllByUserIdOrderBySyncedAtDesc(Long userId);

    @EntityGraph(attributePaths = "tasks")
    Optional<Internship> findByUserIdAndBatchId(Long userId, String batchId);

    @EntityGraph(attributePaths = "tasks")
    List<Internship> findAllByUserIdInAndBatchIdIn(
            Collection<Long> userIds, Collection<String> batchIds);
}
