package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.JobInvitation;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for {@code job_invitations} (DN-03). */
public interface JobInvitationRepository extends JpaRepository<JobInvitation, Long> {

    boolean existsByJobIdAndUserId(Long jobId, Long userId);

    Optional<JobInvitation> findByJobIdAndUserId(Long jobId, Long userId);

    List<JobInvitation> findByJobIdAndUserIdIn(Long jobId, Collection<Long> userIds);

    List<JobInvitation> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT ji FROM JobInvitation ji WHERE ji.id = :id AND ji.userId = :userId")
    Optional<JobInvitation> findByIdAndUserIdForUpdate(
            @Param("id") Long id, @Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query(
            "UPDATE JobInvitation ji "
                    + "SET ji.status = com.rikkei.jobs.recruitment.model.JobInvitationStatus.APPLIED, "
                    + "ji.updatedAt = :now "
                    + "WHERE ji.jobId = :jobId "
                    + "AND ji.userId = :userId "
                    + "AND ji.status = com.rikkei.jobs.recruitment.model.JobInvitationStatus.SENT")
    int markSentInvitationAsApplied(
            @Param("jobId") Long jobId,
            @Param("userId") Long userId,
            @Param("now") OffsetDateTime now);
}
