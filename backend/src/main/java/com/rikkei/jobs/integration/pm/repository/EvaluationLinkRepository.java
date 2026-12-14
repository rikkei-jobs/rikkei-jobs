package com.rikkei.jobs.integration.pm.repository;

import com.rikkei.jobs.integration.pm.model.EvaluationLink;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EvaluationLinkRepository extends JpaRepository<EvaluationLink, Long> {

    Optional<EvaluationLink> findByTokenHash(String tokenHash);
}
