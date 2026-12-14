package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.Certificate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CertificateRepository extends JpaRepository<Certificate, Long> {

    List<Certificate> findByUserIdOrderByIssuedAtDescIdDesc(Long userId);

    Optional<Certificate> findByIdAndUserId(Long id, Long userId);
}
