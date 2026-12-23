package com.rikkei.jobs.company.repository;

import com.rikkei.jobs.company.model.JobSkill;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JobSkillRepository extends JpaRepository<JobSkill, Long> {

    List<JobSkill> findByJobId(Long jobId);

    List<JobSkill> findByJobIdIn(Collection<Long> jobIds);

    @Modifying(flushAutomatically = true)
    @Query("DELETE FROM JobSkill js WHERE js.jobId = :jobId")
    void deleteByJobId(@Param("jobId") Long jobId);

    boolean existsBySkillId(Integer skillId);
}
