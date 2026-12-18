package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateContactAccessLogResponse;
import com.rikkei.jobs.recruitment.dto.CandidateContactResponse;
import com.rikkei.jobs.recruitment.dto.CandidateContactStatusDto;
import com.rikkei.jobs.recruitment.dto.ContactRequestResponse;
import com.rikkei.jobs.recruitment.dto.CreateContactRequestPayload;
import com.rikkei.jobs.recruitment.dto.HrCandidateSummaryResponse;
import com.rikkei.jobs.recruitment.dto.RejectContactRequestPayload;
import com.rikkei.jobs.recruitment.dto.StaffContactAccessLogResponse;
import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Shared service contract governing UT-03 candidate contact protection, unlock request approval
 * workflow, and mandatory contact access audit logging.
 */
public interface ContactAccessService {

    /**
     * Shared UT-03 permission check: returns {@code true} only when (a) {@code userId} applied to a
     * JD belonging to {@code companyId} OR (b) STAFF approved a contact request for {@code
     * (companyId, userId)}.
     */
    boolean canSeeContact(Long companyId, Long userId);

    /** Resolves which rule granted contact access, if eligible. */
    Optional<ContactAccessVia> resolveContactAccessVia(Long companyId, Long userId);

    /**
     * Batch-resolves non-PII UT-03 contact access status and latest company request in O(1) queries
     * for candidate sourcing lists (DN-03 + UT-03).
     */
    Map<Long, CandidateContactStatusDto> getCandidateContactStatuses(
            Long companyId, Set<Long> userIds);

    PageResponse<HrCandidateSummaryResponse> searchCandidatesForHr(
            UserPrincipal principal, String keyword, int page, int size);

    HrCandidateSummaryResponse getCandidateDetailForHr(Long userId, UserPrincipal principal);

    ContactRequestResponse createContactRequest(
            Long userId, UserPrincipal principal, CreateContactRequestPayload payload);

    PageResponse<ContactRequestResponse> listContactRequestsForStaff(
            ContactRequestStatus status, int page, int size);

    ContactRequestResponse approveContactRequest(Long requestId, UserPrincipal principal);

    ContactRequestResponse rejectContactRequest(
            Long requestId, UserPrincipal principal, RejectContactRequestPayload payload);

    CandidateContactResponse revealCandidateContact(Long userId, UserPrincipal principal);

    PageResponse<StaffContactAccessLogResponse> listContactAccessLogsForStaff(
            Long companyId,
            Long userId,
            OffsetDateTime from,
            OffsetDateTime to,
            int page,
            int size);

    PageResponse<CandidateContactAccessLogResponse> listMyContactAccessLogs(
            UserPrincipal principal, int page, int size);
}
