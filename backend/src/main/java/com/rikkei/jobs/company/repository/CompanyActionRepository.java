package com.rikkei.jobs.company.repository;

import com.rikkei.jobs.company.model.CompanyAction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CompanyActionRepository extends JpaRepository<CompanyAction, Long> {

    Page<CompanyAction> findByCompanyIdOrderByCreatedAtDescIdDesc(
            Long companyId, Pageable pageable);
}
