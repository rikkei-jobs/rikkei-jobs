package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.Badge;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BadgeRepository extends JpaRepository<Badge, Long> {

    Optional<Badge> findByCode(String code);
}
