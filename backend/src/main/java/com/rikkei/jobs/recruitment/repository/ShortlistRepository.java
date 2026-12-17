package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.Shortlist;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for {@code shortlists} (DN-03). */
public interface ShortlistRepository extends JpaRepository<Shortlist, Long> {

    Optional<Shortlist> findByJobIdAndUserId(Long jobId, Long userId);

    List<Shortlist> findByJobIdOrderByCreatedAtDescIdDesc(Long jobId);

    @Query("SELECT s.userId FROM Shortlist s WHERE s.jobId = :jobId AND s.userId IN :userIds")
    Set<Long> findUserIdsByJobIdAndUserIdIn(
            @Param("jobId") Long jobId, @Param("userIds") Collection<Long> userIds);

    @Query("SELECT s.jobId, COUNT(s) FROM Shortlist s WHERE s.jobId IN :jobIds GROUP BY s.jobId")
    List<Object[]> countByJobIdIn(@Param("jobIds") Set<Long> jobIds);

    long deleteByJobIdAndUserId(Long jobId, Long userId);
}
