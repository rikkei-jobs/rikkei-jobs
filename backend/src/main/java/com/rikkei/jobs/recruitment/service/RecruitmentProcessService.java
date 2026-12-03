package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.ApplicationProcessDetailResponse;
import com.rikkei.jobs.recruitment.dto.CreateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.dto.InterviewRoundResponse;
import com.rikkei.jobs.recruitment.dto.RecruitmentPageResponse;
import com.rikkei.jobs.recruitment.dto.StaffApplicationSummaryResponse;
import com.rikkei.jobs.recruitment.dto.TransitionApplicationRequest;
import com.rikkei.jobs.recruitment.dto.UpdateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;

/** Service contract for managing application lifecycle, interview rounds, and HR/Staff views. */
public interface RecruitmentProcessService {

    RecruitmentPageResponse<StaffApplicationSummaryResponse> getHrCompanyApplications(
            UserPrincipal principal, Long jobId, ApplicationStatus status, int page, int size);

    RecruitmentPageResponse<StaffApplicationSummaryResponse> getStaffApplications(
            Long companyId, Long jobId, ApplicationStatus status, int page, int size);

    RecruitmentPageResponse<StaffApplicationSummaryResponse> getCandidateApplications(
            Long candidateUserId, int page, int size);

    ApplicationProcessDetailResponse getApplicationDetail(
            Long applicationId, UserPrincipal principal);

    ApplicationProcessDetailResponse transitionStatus(
            Long applicationId, UserPrincipal principal, TransitionApplicationRequest request);

    InterviewRoundResponse addInterviewRound(
            Long applicationId, UserPrincipal principal, CreateInterviewRoundRequest request);

    InterviewRoundResponse updateInterviewRound(
            Long applicationId,
            Long roundId,
            UserPrincipal principal,
            UpdateInterviewRoundRequest request);
}
