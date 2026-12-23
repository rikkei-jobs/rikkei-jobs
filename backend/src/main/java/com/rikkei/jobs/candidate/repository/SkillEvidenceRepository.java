package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SkillEvidenceRepository extends JpaRepository<SkillEvidence, Long> {

    List<SkillEvidence> findByUserIdOrderByRecordedAtDesc(Long userId);

    /** NT-12: a skill with evidences must be deactivated instead of hard-deleted. */
    boolean existsBySkillId(Integer skillId);

    @Query("SELECT DISTINCT e.userId FROM SkillEvidence e")
    List<Long> findDistinctUserIds();

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            "DELETE FROM SkillEvidence e WHERE e.userId = :userId AND e.verified = true"
                    + " AND e.source IN :sources AND e.adminEdited = false")
    int deleteVerifiedBySources(
            @Param("userId") Long userId, @Param("sources") Collection<EvidenceSource> sources);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM SkillEvidence e WHERE e.userId = :userId AND e.source = :source")
    int deleteByUserIdAndSource(
            @Param("userId") Long userId, @Param("source") EvidenceSource source);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            "DELETE FROM SkillEvidence e WHERE e.userId = :userId AND e.source = :source"
                    + " AND e.skillId IN :skillIds")
    int deleteByUserIdAndSourceAndSkillIdIn(
            @Param("userId") Long userId,
            @Param("source") EvidenceSource source,
            @Param("skillIds") Collection<Integer> skillIds);

    List<SkillEvidence> findByUserIdAndAdminEditedTrue(Long userId);
}
