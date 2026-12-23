package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.SkillMapping;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SkillMappingRepository extends JpaRepository<SkillMapping, Long> {

    boolean existsBySkillId(Integer skillId);
}
