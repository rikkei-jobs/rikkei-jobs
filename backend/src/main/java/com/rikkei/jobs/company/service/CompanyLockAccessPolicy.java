package com.rikkei.jobs.company.service;

import com.rikkei.jobs.company.model.CompanyStatus;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.identity.service.CompanyAccessPolicy;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Company-owned answer to identity's locked-company question (DN-07). */
@Component
public class CompanyLockAccessPolicy implements CompanyAccessPolicy {

    private final CompanyRepository companyRepository;

    public CompanyLockAccessPolicy(CompanyRepository companyRepository) {
        this.companyRepository = companyRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isCompanyLocked(Long companyId) {
        return companyId != null
                && companyRepository
                        .findById(companyId)
                        .map(company -> company.getStatus() == CompanyStatus.LOCKED)
                        .orElse(false);
    }
}
