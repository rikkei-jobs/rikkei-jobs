package com.rikkei.jobs.learning.repository;

import com.rikkei.jobs.learning.model.SkillCourseMapping;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SkillCourseMappingRepository extends JpaRepository<SkillCourseMapping, Long> {

    List<SkillCourseMapping> findBySkillIdIn(Collection<Integer> skillIds);

    List<SkillCourseMapping> findBySkillId(Integer skillId);
}
