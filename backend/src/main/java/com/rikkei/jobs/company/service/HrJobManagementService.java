package com.rikkei.jobs.company.service;

import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.request.CreateJobRequest;
import com.rikkei.jobs.company.dto.request.JobSkillRequest;
import com.rikkei.jobs.company.dto.request.UpdateJobRequest;
import com.rikkei.jobs.identity.UserPrincipal;
import java.util.List;

/** Service contract for HR job description (JD) authoring, skill matrix, and lifecycle actions. */
public interface HrJobManagementService {

    JobDetailDto createDraft(UserPrincipal principal, CreateJobRequest request);

    JobDetailDto updateJob(UserPrincipal principal, Long jobId, UpdateJobRequest request);

    JobDetailDto replaceJobSkills(
            UserPrincipal principal, Long jobId, List<JobSkillRequest> requests);

    PageResponse<CompanyJobItemDto> listCompanyJobs(
            UserPrincipal principal, String status, int page, int size);

    JobDetailDto submitForApproval(UserPrincipal principal, Long jobId);

    JobDetailDto closeJob(UserPrincipal principal, Long jobId);
}
