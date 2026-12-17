package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.dto.CandidateContactInfoDto;
import com.rikkei.jobs.candidate.dto.CandidatePublicSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.response.CompanyPublicSummaryDto;
import com.rikkei.jobs.company.service.CompanyService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CandidateContactResponse;
import com.rikkei.jobs.recruitment.dto.CandidateContactStatusDto;
import com.rikkei.jobs.recruitment.dto.ContactRequestResponse;
import com.rikkei.jobs.recruitment.dto.CreateContactRequestPayload;
import com.rikkei.jobs.recruitment.dto.HrCandidateSummaryResponse;
import com.rikkei.jobs.recruitment.dto.RejectContactRequestPayload;
import com.rikkei.jobs.recruitment.exception.ContactLockedException;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.model.ContactAccessLog;
import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import com.rikkei.jobs.recruitment.model.ContactRequest;
import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ContactAccessLogRepository;
import com.rikkei.jobs.recruitment.repository.ContactRequestRepository;
import com.rikkei.jobs.recruitment.service.impl.ContactAccessServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT-03 ContactAccessService Unit Tests")
class ContactAccessServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-10T09:00:00Z");

    @Mock private ApplicationRepository applicationRepository;
    @Mock private ContactRequestRepository contactRequestRepository;
    @Mock private ContactAccessLogRepository contactAccessLogRepository;
    @Mock private JobVerificationClient jobVerificationClient;
    @Mock private CompanyService companyService;
    @Mock private CandidatePublicService candidatePublicService;
    @Mock private IdentityPublicService identityPublicService;

    private Clock fixedClock;
    private ContactAccessServiceImpl service;
    private UserPrincipal hr1;
    private UserPrincipal hr2;
    private UserPrincipal staff1;
    private UserPrincipal candidate2;

    @BeforeEach
    void setUp() {
        fixedClock = Clock.fixed(NOW, ZoneOffset.UTC);
        service =
                new ContactAccessServiceImpl(
                        applicationRepository,
                        contactRequestRepository,
                        contactAccessLogRepository,
                        jobVerificationClient,
                        companyService,
                        candidatePublicService,
                        identityPublicService,
                        fixedClock);
        hr1 = new UserPrincipal(4L, "hr1@rikkeijobs.test", "HR", 1L, false);
        hr2 = new UserPrincipal(5L, "hr2@rikkeijobs.test", "HR", 2L, false);
        staff1 = new UserPrincipal(7L, "staff1@rikkeijobs.test", "STAFF", null, false);
        candidate2 = new UserPrincipal(2L, "candidate2@rikkeijobs.test", "CANDIDATE", null, false);
    }

    @Test
    @DisplayName("canSeeContact allows access via application or approved request only")
    void canSeeContactChecksBothRulesAndCompanyBoundary() {
        when(jobVerificationClient.findJobIdsByCompanyId(1L)).thenReturn(Set.of(1L, 6L));
        when(applicationRepository.existsByUserIdAndJobIdIn(1L, Set.of(1L, 6L))).thenReturn(true);
        assertTrue(service.canSeeContact(1L, 1L));
        assertEquals(
                Optional.of(ContactAccessVia.APPLICATION), service.resolveContactAccessVia(1L, 1L));

        when(jobVerificationClient.findJobIdsByCompanyId(2L)).thenReturn(Set.of(2L, 8L));
        when(applicationRepository.existsByUserIdAndJobIdIn(2L, Set.of(2L, 8L))).thenReturn(false);
        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 2L, ContactRequestStatus.APPROVED))
                .thenReturn(false);
        assertFalse(service.canSeeContact(2L, 2L));

        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 2L, ContactRequestStatus.APPROVED))
                .thenReturn(true);
        assertTrue(service.canSeeContact(2L, 2L));
        assertEquals(
                Optional.of(ContactAccessVia.APPROVED_REQUEST),
                service.resolveContactAccessVia(2L, 2L));
    }

    @Test
    @DisplayName("searchCandidatesForHr strictly masks email and phone to null")
    void searchCandidatesStrictlyMasksContactFields() {
        CandidatePublicSummaryDto pub =
                new CandidatePublicSummaryDto(
                        2L,
                        "Trần Thị Bình",
                        "Frontend Developer",
                        "Tóm tắt",
                        "KS",
                        "KS25",
                        "K25",
                        null,
                        true);
        when(candidatePublicService.searchPublicCandidates("Bình", 1, 20))
                .thenReturn(new PageResponse<>(List.of(pub), 1, 20, 1L, 1));
        when(jobVerificationClient.findJobIdsByCompanyId(2L)).thenReturn(Set.of(2L));
        when(applicationRepository.findDistinctUserIdsByUserIdInAndJobIdIn(Set.of(2L), Set.of(2L)))
                .thenReturn(List.of());
        when(contactRequestRepository.findByCompanyIdAndUserIdInOrderByCreatedAtDescIdDesc(
                        2L, Set.of(2L)))
                .thenReturn(List.of());
        when(candidatePublicService.getVerifiedSkillScoresByUserIds(Set.of(2L)))
                .thenReturn(Map.of());

        PageResponse<HrCandidateSummaryResponse> page =
                service.searchCandidatesForHr(hr2, "Bình", 1, 20);
        assertEquals(1, page.items().size());
        HrCandidateSummaryResponse item = page.items().getFirst();
        assertNull(item.email());
        assertNull(item.phone());
        assertFalse(item.canSeeContact());
    }

    @Test
    @DisplayName(
            "revealCandidateContact throws 403 CONTACT_LOCKED when unauthorized and writes log when authorized")
    void revealCandidateContactEnforcesLockAndWritesLog() {
        when(identityPublicService.getActiveCandidateIds(Set.of(2L))).thenReturn(Set.of(2L));
        when(jobVerificationClient.findJobIdsByCompanyId(2L)).thenReturn(Set.of(2L));
        when(applicationRepository.existsByUserIdAndJobIdIn(2L, Set.of(2L))).thenReturn(false);
        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 2L, ContactRequestStatus.APPROVED))
                .thenReturn(false);

        ContactLockedException lockedEx =
                assertThrows(
                        ContactLockedException.class,
                        () -> service.revealCandidateContact(2L, hr2));
        assertEquals("CONTACT_LOCKED", lockedEx.getCode());
        verify(contactAccessLogRepository, never()).saveAndFlush(any());

        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 2L, ContactRequestStatus.APPROVED))
                .thenReturn(true);
        when(candidatePublicService.getCandidateContactInfo(2L))
                .thenReturn(
                        Optional.of(
                                new CandidateContactInfoDto(
                                        2L, "candidate2@rikkeijobs.test", "0912345678")));
        when(identityPublicService.getUserById(2L))
                .thenReturn(new UserSummaryDto(2L, "Trần Thị Bình", "candidate2@rikkeijobs.test"));
        when(contactAccessLogRepository.saveAndFlush(any(ContactAccessLog.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        CandidateContactResponse revealed = service.revealCandidateContact(2L, hr2);
        assertEquals("candidate2@rikkeijobs.test", revealed.email());
        assertEquals("0912345678", revealed.phone());
        assertEquals(ContactAccessVia.APPROVED_REQUEST, revealed.via());

        ArgumentCaptor<ContactAccessLog> captor = ArgumentCaptor.forClass(ContactAccessLog.class);
        verify(contactAccessLogRepository).saveAndFlush(captor.capture());
        assertEquals(2L, captor.getValue().getCompanyId());
        assertEquals(5L, captor.getValue().getHrId());
        assertEquals(2L, captor.getValue().getUserId());
        assertEquals(ContactAccessVia.APPROVED_REQUEST, captor.getValue().getVia());
    }

    @Test
    @DisplayName(
            "createContactRequest, approveContactRequest and rejectContactRequest enforce ownership & state invariants")
    void contactRequestLifecycleValidationAndConflicts() {
        when(identityPublicService.getActiveCandidateIds(Set.of(2L))).thenReturn(Set.of(2L));
        when(candidatePublicService.isProfilePublic(2L)).thenReturn(true);
        when(jobVerificationClient.isOwnedByCompany(99L, 2L)).thenReturn(false);
        assertThrows(
                ResourceNotFoundException.class,
                () ->
                        service.createContactRequest(
                                2L, hr2, new CreateContactRequestPayload(99L, "Lý do")));

        when(jobVerificationClient.isOwnedByCompany(2L, 2L)).thenReturn(true);
        when(jobVerificationClient.findJobIdsByCompanyId(2L)).thenReturn(Set.of(2L));
        when(applicationRepository.existsByUserIdAndJobIdIn(2L, Set.of(2L))).thenReturn(false);
        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 2L, ContactRequestStatus.APPROVED))
                .thenReturn(false);
        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 2L, ContactRequestStatus.PENDING))
                .thenReturn(true);
        assertThrows(
                ConflictException.class,
                () ->
                        service.createContactRequest(
                                2L, hr2, new CreateContactRequestPayload(2L, "Lý do hợp lệ")));

        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 2L, ContactRequestStatus.PENDING))
                .thenReturn(false);
        OffsetDateTime now = OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC);
        when(contactRequestRepository.saveAndFlush(any(ContactRequest.class)))
                .thenAnswer(
                        inv -> {
                            ContactRequest req = inv.getArgument(0);
                            ReflectionTestUtils.setField(req, "id", 10L);
                            return req;
                        });
        when(companyService.findCompanySummariesByIds(Set.of(2L)))
                .thenReturn(
                        Map.of(2L, new CompanyPublicSummaryDto(2L, "Công ty B", "Hồ Chí Minh")));
        when(jobVerificationClient.getJobSummaries(Set.of(2L)))
                .thenReturn(
                        Map.of(
                                2L,
                                new JobSummaryDto(
                                        2L,
                                        "Fresher Java",
                                        2L,
                                        "Công ty B",
                                        "APPROVED",
                                        now.plusDays(10))));
        when(identityPublicService.getUsersByIds(eq(Set.of(2L, 5L))))
                .thenReturn(
                        Map.of(
                                2L, new UserSummaryDto(2L, "Trần Thị Bình", null),
                                5L, new UserSummaryDto(5L, "HR B", null)));

        ContactRequestResponse created =
                service.createContactRequest(
                        2L, hr2, new CreateContactRequestPayload(2L, "  Mời phỏng vấn  "));
        assertEquals(ContactRequestStatus.PENDING, created.status());
        assertEquals("Mời phỏng vấn", created.reason());
        assertEquals("Công ty B", created.companyName());

        ContactRequest pendingEntity = new ContactRequest(2L, 2L, 2L, 5L, "Lý do", now);
        ReflectionTestUtils.setField(pendingEntity, "id", 10L);
        when(contactRequestRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.of(pendingEntity));
        assertThrows(
                ValidationException.class,
                () ->
                        service.rejectContactRequest(
                                10L, staff1, new RejectContactRequestPayload("   ")));

        when(identityPublicService.getUsersByIds(eq(Set.of(2L, 5L, 7L))))
                .thenReturn(
                        Map.of(
                                2L, new UserSummaryDto(2L, "Trần Thị Bình", null),
                                5L, new UserSummaryDto(5L, "HR B", null),
                                7L, new UserSummaryDto(7L, "Staff Hà", null)));
        ContactRequestResponse rejected =
                service.rejectContactRequest(
                        10L, staff1, new RejectContactRequestPayload("Chưa phù hợp"));
        assertEquals(ContactRequestStatus.REJECTED, rejected.status());
        assertEquals("Chưa phù hợp", rejected.rejectReason());
        assertNotNull(rejected.reviewedAt());

        assertThrows(ConflictException.class, () -> service.approveContactRequest(10L, staff1));
    }

    @Test
    @DisplayName(
            "listContactAccessLogsForStaff validates time bounds and listMyContactAccessLogs uses principal id")
    void accessLogQueriesValidateAndScope() {
        OffsetDateTime from = OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC);
        OffsetDateTime to = from.minusHours(1);
        assertThrows(
                ValidationException.class,
                () -> service.listContactAccessLogsForStaff(null, null, from, to, 1, 20));

        assertThrows(
                ValidationException.class,
                () -> service.listMyContactAccessLogs(candidate2, 0, 20));
    }

    @Test
    @DisplayName(
            "Blocks LOCKED candidate, non-PUBLIC profile without application, LOCKED company, control-char keyword, and invalid staff log IDs")
    void enforcesLockedAndPrivacyGuards() {
        // LOCKED / non-candidate -> 404 on create, detail, reveal
        when(identityPublicService.getActiveCandidateIds(Set.of(99L))).thenReturn(Set.of());
        assertThrows(
                ResourceNotFoundException.class,
                () ->
                        service.createContactRequest(
                                99L, hr2, new CreateContactRequestPayload(2L, "Lý do")));
        assertThrows(
                ResourceNotFoundException.class, () -> service.getCandidateDetailForHr(99L, hr2));
        assertThrows(
                ResourceNotFoundException.class, () -> service.revealCandidateContact(99L, hr2));

        // PRIVATE / REJECTED profile without existing application -> 404 on createContactRequest
        when(identityPublicService.getActiveCandidateIds(Set.of(3L))).thenReturn(Set.of(3L));
        when(jobVerificationClient.isOwnedByCompany(2L, 2L)).thenReturn(true);
        when(jobVerificationClient.isCompanyLocked(2L)).thenReturn(false);
        when(jobVerificationClient.findJobIdsByCompanyId(2L)).thenReturn(Set.of(2L));
        when(applicationRepository.existsByUserIdAndJobIdIn(3L, Set.of(2L))).thenReturn(false);
        when(contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                        2L, 3L, ContactRequestStatus.APPROVED))
                .thenReturn(false);
        when(candidatePublicService.isProfilePublic(3L)).thenReturn(false);
        assertThrows(
                ResourceNotFoundException.class,
                () ->
                        service.createContactRequest(
                                3L, hr2, new CreateContactRequestPayload(2L, "Lý do")));

        // LOCKED company -> 409 ConflictException on createContactRequest
        when(jobVerificationClient.isCompanyLocked(2L)).thenReturn(true);
        assertThrows(
                ConflictException.class,
                () ->
                        service.createContactRequest(
                                3L, hr2, new CreateContactRequestPayload(2L, "Lý do")));

        // Control chars in keyword -> 400 ValidationException
        assertThrows(
                ValidationException.class,
                () -> service.searchCandidatesForHr(hr2, "java\u0000", 1, 20));

        // Negative companyId / userId in staff logs -> 400 ValidationException
        assertThrows(
                ValidationException.class,
                () -> service.listContactAccessLogsForStaff(0L, null, null, null, 1, 20));
        assertThrows(
                ValidationException.class,
                () -> service.listContactAccessLogsForStaff(null, -1L, null, null, 1, 20));
    }

    @Test
    @DisplayName(
            "getCandidateContactStatuses computes APPLICATION, APPROVED_REQUEST, and latest request in O(1)")
    void getCandidateContactStatusesComputesBatchState() {
        OffsetDateTime now = OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC);
        ContactRequest req2 = new ContactRequest(1L, 2L, 1L, 4L, "Xin mở liên hệ", now);
        ReflectionTestUtils.setField(req2, "id", 10L);
        when(jobVerificationClient.findJobIdsByCompanyId(1L)).thenReturn(Set.of(1L));
        when(applicationRepository.findDistinctUserIdsByUserIdInAndJobIdIn(
                        Set.of(1L, 2L, 3L), Set.of(1L)))
                .thenReturn(List.of(1L));
        when(contactRequestRepository.findByCompanyIdAndUserIdInOrderByCreatedAtDescIdDesc(
                        1L, Set.of(1L, 2L, 3L)))
                .thenReturn(List.of(req2));
        when(companyService.findCompanySummariesByIds(Set.of(1L)))
                .thenReturn(Map.of(1L, new CompanyPublicSummaryDto(1L, "Công ty A", "Hà Nội")));
        when(jobVerificationClient.getJobSummaries(Set.of(1L)))
                .thenReturn(
                        Map.of(
                                1L,
                                new JobSummaryDto(
                                        1L,
                                        "Java Dev",
                                        1L,
                                        "Công ty A",
                                        "APPROVED",
                                        now.plusDays(1))));
        when(identityPublicService.getUsersByIds(Set.of(2L, 4L)))
                .thenReturn(
                        Map.of(
                                2L, new UserSummaryDto(2L, "Bình", null),
                                4L, new UserSummaryDto(4L, "HR A", null)));

        Map<Long, CandidateContactStatusDto> statuses =
                service.getCandidateContactStatuses(1L, Set.of(1L, 2L, 3L));
        assertTrue(statuses.get(1L).canSeeContact());
        assertEquals(ContactAccessVia.APPLICATION, statuses.get(1L).accessVia());
        assertFalse(statuses.get(2L).canSeeContact());
        assertEquals(
                ContactRequestStatus.PENDING, statuses.get(2L).latestContactRequest().status());
        assertFalse(statuses.get(3L).canSeeContact());
        assertNull(statuses.get(3L).latestContactRequest());
    }
}
