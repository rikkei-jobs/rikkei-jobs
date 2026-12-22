package com.rikkei.jobs.assessment.repository;

import com.rikkei.jobs.assessment.model.SelfAssessment;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SelfAssessmentRepository extends JpaRepository<SelfAssessment, Long> {

    Optional<SelfAssessment> findTopByUserIdOrderBySubmittedAtDesc(Long userId);

    boolean existsByTemplateId(Long templateId);
}
