package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.Education;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EducationRepository extends JpaRepository<Education, Long> {

    List<Education> findByUserIdOrderByFromDateDescIdDesc(Long userId);

    Optional<Education> findByIdAndUserId(Long id, Long userId);
}
