package com.rikkei.jobs.company.service;

import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.company.dto.request.CreateCompanyRequest;
import com.rikkei.jobs.company.dto.request.CreateHrAccountRequest;
import com.rikkei.jobs.company.dto.request.UpdateCompanyRequest;
import com.rikkei.jobs.company.dto.response.CompanyPublicSummaryDto;
import com.rikkei.jobs.company.dto.response.CompanyResponse;
import com.rikkei.jobs.company.dto.response.HrAccountDetailResponse;
import com.rikkei.jobs.company.dto.response.HrAccountResponse;
import com.rikkei.jobs.company.dto.response.StaffCompanyDetailResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import java.util.Map;
import java.util.Set;
import org.springframework.web.multipart.MultipartFile;

/** Public service interface for the company module. */
public interface CompanyService {

    CompanyResponse createCompany(CreateCompanyRequest request, Long staffUserId);

    PageResponse<CompanyResponse> listCompaniesForStaff(int page, int size);

    Map<Long, CompanyPublicSummaryDto> findCompanySummariesByIds(Set<Long> companyIds);

    PageResponse<CompanyResponse> listCompaniesForStaff(
            String q, String status, int page, int size);

    StaffCompanyDetailResponse getCompanyDetailForStaff(Long companyId);

    HrAccountDetailResponse lockHrAccount(Long userId, String reason);

    HrAccountDetailResponse unlockHrAccount(Long userId);

    HrAccountResponse createHrAccount(Long companyId, CreateHrAccountRequest request);

    CompanyResponse getMyCompany(Long companyId);

    CompanyResponse getCompanyById(Long companyId, UserPrincipal principal);

    CompanyResponse updateMyCompany(Long companyId, UpdateCompanyRequest request);

    CompanyResponse uploadMyLogo(Long companyId, MultipartFile file);
}
