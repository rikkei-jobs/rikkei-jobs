package com.rikkei.jobs.identity.service;

/**
 * Lets identity ask whether the company of an HR account is locked without reading the company
 * module's tables (Rule 14). Implemented by the company module.
 */
public interface CompanyAccessPolicy {

    String LOCKED_MESSAGE = "Doanh nghiệp của bạn đã bị khóa. Vui lòng liên hệ cán bộ Rikkei.";

    boolean isCompanyLocked(Long companyId);
}
