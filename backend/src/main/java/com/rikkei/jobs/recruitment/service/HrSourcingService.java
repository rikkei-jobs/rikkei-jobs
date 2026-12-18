package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.HrJobApplicationSummaryDto;
import com.rikkei.jobs.recruitment.dto.JobInvitationDto;
import com.rikkei.jobs.recruitment.dto.SendJobInvitationRequest;
import com.rikkei.jobs.recruitment.dto.ShortlistCandidateDto;
import com.rikkei.jobs.recruitment.dto.ShortlistEntryDto;
import com.rikkei.jobs.recruitment.dto.ShortlistNoteRequest;
import com.rikkei.jobs.recruitment.dto.SourcedCandidateDto;
import java.util.List;

/**
 * HR JD pipeline summary, public-candidate sourcing, shortlist, and invitation contract (DN-03).
 */
public interface HrSourcingService {

    PageResponse<HrJobApplicationSummaryDto> listCompanyJobsSummary(
            UserPrincipal principal, String status, int page, int size);

    PageResponse<SourcedCandidateDto> searchCandidatesForJob(
            UserPrincipal principal,
            Long jobId,
            Integer minScore,
            List<Integer> skillIds,
            int page,
            int size);

    List<ShortlistCandidateDto> getShortlist(UserPrincipal principal, Long jobId);

    UpsertShortlistResult upsertShortlist(
            UserPrincipal principal, Long jobId, Long userId, ShortlistNoteRequest request);

    void removeShortlist(UserPrincipal principal, Long jobId, Long userId);

    JobInvitationDto inviteCandidate(
            UserPrincipal principal, Long jobId, Long userId, SendJobInvitationRequest request);

    record UpsertShortlistResult(ShortlistEntryDto entry, boolean created) {}
}
