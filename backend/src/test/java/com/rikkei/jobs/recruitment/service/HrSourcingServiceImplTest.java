package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.dto.PublicCandidateSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.dto.OwnedJobSummaryDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CandidateContactStatusDto;
import com.rikkei.jobs.recruitment.dto.ContactRequestResponse;
import com.rikkei.jobs.recruitment.dto.HrJobApplicationSummaryDto;
import com.rikkei.jobs.recruitment.dto.JobInvitationDto;
import com.rikkei.jobs.recruitment.dto.JobMatchResponse;
import com.rikkei.jobs.recruitment.dto.SendJobInvitationRequest;
import com.rikkei.jobs.recruitment.dto.ShortlistCandidateDto;
import com.rikkei.jobs.recruitment.dto.ShortlistNoteRequest;
import com.rikkei.jobs.recruitment.dto.SourcedCandidateDto;
import com.rikkei.jobs.recruitment.integration.JobInvitationSentEvent;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import com.rikkei.jobs.recruitment.model.JobInvitation;
import com.rikkei.jobs.recruitment.model.Shortlist;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.JobInvitationRepository;
import com.rikkei.jobs.recruitment.repository.ShortlistRepository;
import com.rikkei.jobs.recruitment.service.HrSourcingService.UpsertShortlistResult;
import com.rikkei.jobs.recruitment.service.impl.HrSourcingServiceImpl;
import com.rikkei.jobs.recruitment.service.impl.JobMatchTxService;
import java.math.BigDecimal;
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
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
@DisplayName("HrSourcingServiceImpl Unit Tests")
class HrSourcingServiceImplTest {

    private static final Instant NOW_INSTANT = Instant.parse("2026-10-15T08:00:00Z");
    private static final OffsetDateTime NOW = OffsetDateTime.ofInstant(NOW_INSTANT, ZoneOffset.UTC);

    @Mock private JobQueryService jobQueryService;
    @Mock private CandidatePublicService candidatePublicService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private ShortlistRepository shortlistRepository;
    @Mock private JobInvitationRepository jobInvitationRepository;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private ContactAccessService contactAccessService;
    @Mock private JobMatchTxService jobMatchTxService;

    private HrSourcingServiceImpl service;
    private UserPrincipal hrPrincipal;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(NOW_INSTANT, ZoneOffset.UTC);
        service =
                new HrSourcingServiceImpl(
                        jobQueryService,
                        candidatePublicService,
                        identityPublicService,
                        applicationRepository,
                        shortlistRepository,
                        jobInvitationRepository,
                        eventPublisher,
                        clock,
                        null,
                        null,
                        jobMatchTxService);
        hrPrincipal = new UserPrincipal(4L, "hr1@rikkeijobs.test", "HR", 1L, false);
    }

    @Test
    @DisplayName("listCompanyJobsSummary aggregates pipeline counts and shortlist counts in O(1)")
    void testListCompanyJobsSummaryAggregatesCounts() {
        CompanyJobItemDto jd =
                new CompanyJobItemDto(
                        1L,
                        "Java Backend",
                        1L,
                        "RikkeiSoft",
                        "Backend Engineer",
                        "JUNIOR",
                        "FULLTIME",
                        null,
                        null,
                        3,
                        "Hà Nội",
                        "Tòa A",
                        "Hà Nội",
                        "ONSITE",
                        BigDecimal.valueOf(15000000L),
                        BigDecimal.valueOf(25000000L),
                        "15-25M",
                        NOW.plusDays(10),
                        "APPROVED",
                        "APPROVED",
                        false,
                        null,
                        NOW.minusDays(5),
                        NOW.minusDays(1),
                        List.of());
        when(jobQueryService.findCompanyJobsSummaryBase(1L, "APPROVED", 1, 20, NOW))
                .thenReturn(new PageResponse<>(List.of(jd), 1, 20, 1L, 1));
        when(applicationRepository.countByJobIdInAndStatusInGrouped(eq(Set.of(1L)), any()))
                .thenReturn(
                        List.<Object[]>of(
                                new Object[] {1L, ApplicationStatus.SUBMITTED, 2L},
                                new Object[] {1L, ApplicationStatus.SCREENING, 1L},
                                new Object[] {1L, ApplicationStatus.HIRED, 1L}));
        when(shortlistRepository.countByJobIdIn(Set.of(1L)))
                .thenReturn(List.<Object[]>of(new Object[] {1L, 3L}));

        PageResponse<HrJobApplicationSummaryDto> response =
                service.listCompanyJobsSummary(hrPrincipal, "APPROVED", 1, 20);

        assertEquals(1, response.items().size());
        HrJobApplicationSummaryDto item = response.items().get(0);
        assertEquals(2L, item.statusCounts().submitted());
        assertEquals(1L, item.statusCounts().screening());
        assertEquals(0L, item.statusCounts().interview());
        assertEquals(1L, item.statusCounts().hired());
        assertEquals(4L, item.totalApplications());
        assertEquals(3L, item.shortlistCount());
    }

    @Test
    @DisplayName("listCompanyJobsSummary rejects HR principal without companyId with 404")
    void testListCompanyJobsSummaryWithoutCompanyThrows404() {
        UserPrincipal noCompany = new UserPrincipal(99L, "hr@rikkeijobs.test", "HR", null, false);
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.listCompanyJobsSummary(noCompany, null, 1, 20));
        verifyNoInteractions(jobQueryService);
    }

    @Test
    @DisplayName(
            "searchCandidatesForJob filters by minScore & verified skillIds, sorts DESC, and sets shortlist/invitation state")
    void testSearchCandidatesForJobFiltersSortsAndDecorates() {
        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(7), false)));
        when(jobQueryService.resolveSkillCodesByIds(Set.of(10))).thenReturn(Map.of(10, "JAVA"));

        PublicCandidateSummaryDto cand2 =
                new PublicCandidateSummaryDto(
                        2L, "Tran B", "KS25", "Java", "Backend Dev", "/a2.png");
        PublicCandidateSummaryDto cand3 =
                new PublicCandidateSummaryDto(
                        3L, "Le C", "KS25", "Java", "Fullstack Dev", "/a3.png");
        when(candidatePublicService.findPublicCandidateIds()).thenReturn(Set.of(2L, 3L, 4L));
        when(candidatePublicService.filterUserIdsWithVerifiedSkills(Set.of(2L, 3L, 4L), Set.of(10)))
                .thenReturn(Set.of(2L, 3L));
        when(jobMatchTxService.findRanked(eq(1L), eq(Set.of(2L, 3L)), eq(80), any()))
                .thenReturn(new PageImpl<>(List.of(match(3L, 100), match(2L, 90))));
        when(candidatePublicService.findPublicCandidatesByUserIds(Set.of(2L, 3L)))
                .thenReturn(Map.of(2L, cand2, 3L, cand3));
        when(shortlistRepository.findUserIdsByJobIdAndUserIdIn(1L, Set.of(2L, 3L)))
                .thenReturn(Set.of(2L));
        JobInvitation sentInv = new JobInvitation(1L, 3L, "Moi ung tuyen", 4L, NOW.minusHours(1));
        when(jobInvitationRepository.findByJobIdAndUserIdIn(1L, Set.of(2L, 3L)))
                .thenReturn(List.of(sentInv));

        PageResponse<SourcedCandidateDto> page =
                service.searchCandidatesForJob(hrPrincipal, 1L, 80, List.of(10), 1, 10);

        verify(jobMatchTxService).refreshStaleIfNeeded(1L, Set.of(2L, 3L));
        assertEquals(2L, page.totalItems());
        assertEquals(3L, page.items().get(0).userId());
        assertEquals(100, page.items().get(0).matchScore());
        assertFalse(page.items().get(0).shortlisted());
        assertEquals("SENT", page.items().get(0).invitationStatus());

        assertEquals(2L, page.items().get(1).userId());
        assertEquals(90, page.items().get(1).matchScore());
        assertTrue(page.items().get(1).shortlisted());
    }

    @Test
    @DisplayName("searchCandidatesForJob rejects invalid minScore, skillId, page, or size with 400")
    void testSearchCandidatesForJobValidation() {
        assertThrows(
                ValidationException.class,
                () -> service.searchCandidatesForJob(hrPrincipal, 1L, 101, null, 1, 20));
        assertThrows(
                ValidationException.class,
                () -> service.searchCandidatesForJob(hrPrincipal, 1L, -1, null, 1, 20));
        assertThrows(
                ValidationException.class,
                () -> service.searchCandidatesForJob(hrPrincipal, 1L, null, null, 0, 20));
        assertThrows(
                ValidationException.class,
                () -> service.searchCandidatesForJob(hrPrincipal, 1L, null, null, 1, 51));
        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(5), false)));
        assertThrows(
                ValidationException.class,
                () -> service.searchCandidatesForJob(hrPrincipal, 1L, null, List.of(0), 1, 20));
    }

    @Test
    @DisplayName("getShortlist omits candidates whose profile is no longer PUBLIC")
    void testGetShortlistReFiltersNonPublicProfiles() {
        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(7), false)));
        Shortlist publicRow = new Shortlist(1L, 2L, "Uu tien phong van", 4L, NOW.minusHours(2));
        Shortlist privateRow = new Shortlist(1L, 9L, "Da an ho so", 4L, NOW.minusHours(1));
        when(shortlistRepository.findByJobIdOrderByCreatedAtDescIdDesc(1L))
                .thenReturn(List.of(publicRow, privateRow));
        when(candidatePublicService.findPublicCandidatesByUserIds(Set.of(2L, 9L)))
                .thenReturn(
                        Map.of(
                                2L,
                                new PublicCandidateSummaryDto(
                                        2L, "Tran B", "KS25", "Java", "Dev", null)));
        when(candidatePublicService.getVerifiedSkillScoresByUserIds(Set.of(2L)))
                .thenReturn(Map.of(2L, List.of(new CandidateSkillScoreDto("JAVA", 85))));
        when(jobQueryService.getJobRequiredSkills(1L))
                .thenReturn(List.of(new JobSkillRequirementDto("JAVA", "Java", 80, true)));
        when(jobInvitationRepository.findByJobIdAndUserIdIn(1L, Set.of(2L))).thenReturn(List.of());

        List<ShortlistCandidateDto> shortlist = service.getShortlist(hrPrincipal, 1L);

        assertEquals(1, shortlist.size());
        assertEquals(2L, shortlist.get(0).userId());
        assertEquals("Uu tien phong van", shortlist.get(0).note());
    }

    @Test
    @DisplayName(
            "upsertShortlist creates new row and falls back cleanly on concurrent insert conflict")
    void testUpsertShortlistCreateAndRaceFallback() {
        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(7), false)));
        when(identityPublicService.getActiveCandidateIds(Set.of(2L))).thenReturn(Set.of(2L));
        when(candidatePublicService.isProfilePublic(2L)).thenReturn(true);

        Shortlist raced = new Shortlist(1L, 2L, "Note moi", 4L, NOW);
        ReflectionTestUtils.setField(raced, "id", 50L);
        when(shortlistRepository.findByJobIdAndUserId(1L, 2L))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(raced));
        when(shortlistRepository.saveAndFlush(any(Shortlist.class)))
                .thenThrow(new DataIntegrityViolationException("uq_shortlists_job_user"))
                .thenReturn(raced);

        UpsertShortlistResult result =
                service.upsertShortlist(
                        hrPrincipal, 1L, 2L, new ShortlistNoteRequest(" Note moi "));

        assertFalse(result.created());
        assertEquals(50L, result.entry().id());
        assertEquals("Note moi", result.entry().note());
    }

    @Test
    @DisplayName("removeShortlist deletes existing entry and throws 404 when absent")
    void testRemoveShortlist() {
        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(7), false)));
        when(shortlistRepository.deleteByJobIdAndUserId(1L, 2L)).thenReturn(1L, 0L);

        service.removeShortlist(hrPrincipal, 1L, 2L);
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.removeShortlist(hrPrincipal, 1L, 2L));
    }

    @Test
    @DisplayName(
            "inviteCandidate saves invitation, publishes email event, and blocks duplicates with 409")
    void testInviteCandidateSuccessAndDuplicateConflict() {
        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(7), false)));
        when(identityPublicService.getActiveCandidateIds(Set.of(2L))).thenReturn(Set.of(2L));
        when(candidatePublicService.isProfilePublic(2L)).thenReturn(true);
        when(identityPublicService.findActiveUserSummary(2L))
                .thenReturn(Optional.of(new UserSummaryDto(2L, "Tran B", "cand2@rikkeijobs.test")));
        when(jobInvitationRepository.existsByJobIdAndUserId(1L, 2L)).thenReturn(false, false, true);

        JobInvitation saved = new JobInvitation(1L, 2L, "Moi ban ung tuyen", 4L, NOW);
        ReflectionTestUtils.setField(saved, "id", 77L);
        when(jobInvitationRepository.saveAndFlush(any(JobInvitation.class))).thenReturn(saved);

        JobInvitationDto dto =
                service.inviteCandidate(
                        hrPrincipal, 1L, 2L, new SendJobInvitationRequest("  Moi ban ung tuyen  "));

        assertEquals(77L, dto.id());
        assertEquals("SENT", dto.status());
        assertEquals("Moi ban ung tuyen", dto.message());

        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        JobInvitationSentEvent event = (JobInvitationSentEvent) eventCaptor.getValue();
        assertEquals(77L, event.invitationId());
        assertEquals("cand2@rikkeijobs.test", event.candidateEmail());

        ConflictException duplicate =
                assertThrows(
                        ConflictException.class,
                        () ->
                                service.inviteCandidate(
                                        hrPrincipal,
                                        1L,
                                        2L,
                                        new SendJobInvitationRequest("Lan 2")));
        assertEquals("DUPLICATE_JOB_INVITATION", duplicate.getCode());
    }

    @Test
    @DisplayName("inviteCandidate rejects DRAFT, expired, or company-locked JDs with 409")
    void testInviteCandidateRejectsNonOpenJobs() {
        when(jobQueryService.findOwnedJob(11L, 1L))
                .thenReturn(Optional.of(ownedJob(11L, "DRAFT", NOW.plusDays(7), false)));
        when(jobQueryService.findOwnedJob(12L, 1L))
                .thenReturn(Optional.of(ownedJob(12L, "APPROVED", NOW.minusMinutes(1), false)));
        when(jobQueryService.findOwnedJob(13L, 1L))
                .thenReturn(Optional.of(ownedJob(13L, "APPROVED", NOW.plusDays(7), true)));

        SendJobInvitationRequest req = new SendJobInvitationRequest("Moi ban");
        assertEquals(
                "JOB_NOT_ELIGIBLE",
                assertThrows(
                                ConflictException.class,
                                () -> service.inviteCandidate(hrPrincipal, 11L, 2L, req))
                        .getCode());
        assertEquals(
                "JOB_NOT_ELIGIBLE",
                assertThrows(
                                ConflictException.class,
                                () -> service.inviteCandidate(hrPrincipal, 12L, 2L, req))
                        .getCode());
        assertEquals(
                "JOB_NOT_ELIGIBLE",
                assertThrows(
                                ConflictException.class,
                                () -> service.inviteCandidate(hrPrincipal, 13L, 2L, req))
                        .getCode());
    }

    @Test
    @DisplayName("inviteCandidate hides non-public or unowned candidate/job behind 404")
    void testInviteCandidateAntiIdor404() {
        when(jobQueryService.findOwnedJob(2L, 1L)).thenReturn(Optional.empty());
        assertThrows(
                ResourceNotFoundException.class,
                () ->
                        service.inviteCandidate(
                                hrPrincipal, 2L, 2L, new SendJobInvitationRequest("Hi")));

        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(7), false)));
        when(identityPublicService.getActiveCandidateIds(Set.of(1L))).thenReturn(Set.of(1L));
        when(candidatePublicService.isProfilePublic(1L)).thenReturn(false);

        assertThrows(
                ResourceNotFoundException.class,
                () ->
                        service.inviteCandidate(
                                hrPrincipal, 1L, 1L, new SendJobInvitationRequest("Hi")));
    }

    @Test
    @DisplayName(
            "10-arg constructor decorates sourced & shortlisted candidates with UT-03 canSeeContact/accessVia/latestContactRequest in O(1)")
    void testDecoratesSourcedAndShortlistedWithContactStatus() {
        HrSourcingServiceImpl unifiedService =
                new HrSourcingServiceImpl(
                        jobQueryService,
                        candidatePublicService,
                        identityPublicService,
                        applicationRepository,
                        shortlistRepository,
                        jobInvitationRepository,
                        eventPublisher,
                        Clock.fixed(NOW_INSTANT, ZoneOffset.UTC),
                        null,
                        contactAccessService,
                        jobMatchTxService);
        when(jobQueryService.findOwnedJob(1L, 1L))
                .thenReturn(Optional.of(ownedJob(1L, "APPROVED", NOW.plusDays(7), false)));
        PublicCandidateSummaryDto cand2 =
                new PublicCandidateSummaryDto(2L, "Tran B", "KS25", "Java", "Backend Dev", null);
        when(candidatePublicService.findPublicCandidateIds()).thenReturn(Set.of(2L));
        when(jobMatchTxService.findRanked(eq(1L), eq(Set.of(2L)), eq(0), any()))
                .thenReturn(new PageImpl<>(List.of(match(2L, 100))));
        when(candidatePublicService.findPublicCandidatesByUserIds(Set.of(2L)))
                .thenReturn(Map.of(2L, cand2));
        when(shortlistRepository.findUserIdsByJobIdAndUserIdIn(1L, Set.of(2L)))
                .thenReturn(Set.of(2L));
        when(jobInvitationRepository.findByJobIdAndUserIdIn(1L, Set.of(2L))).thenReturn(List.of());
        ContactRequestResponse reqDto =
                new ContactRequestResponse(
                        1L,
                        1L,
                        "RikkeiSoft",
                        2L,
                        "Tran B",
                        1L,
                        "Java Backend",
                        4L,
                        "HR",
                        "Moi PV",
                        ContactRequestStatus.APPROVED,
                        null,
                        7L,
                        "Staff",
                        NOW.minusHours(1),
                        NOW.minusHours(2),
                        NOW.minusHours(1));
        when(contactAccessService.getCandidateContactStatuses(1L, Set.of(2L)))
                .thenReturn(
                        Map.of(
                                2L,
                                new CandidateContactStatusDto(
                                        true, ContactAccessVia.APPROVED_REQUEST, reqDto)));

        PageResponse<SourcedCandidateDto> sourced =
                unifiedService.searchCandidatesForJob(hrPrincipal, 1L, null, null, 1, 20);
        assertEquals(1, sourced.items().size());
        assertTrue(sourced.items().getFirst().canSeeContact());
        assertEquals(ContactAccessVia.APPROVED_REQUEST, sourced.items().getFirst().accessVia());
        assertEquals(1L, sourced.items().getFirst().latestContactRequest().id());

        when(candidatePublicService.getVerifiedSkillScoresByUserIds(Set.of(2L)))
                .thenReturn(Map.of(2L, List.of(new CandidateSkillScoreDto("JAVA", 90))));
        when(jobQueryService.getJobRequiredSkills(1L))
                .thenReturn(List.of(new JobSkillRequirementDto("JAVA", "Java", 80, true)));
        Shortlist sl = new Shortlist(1L, 2L, "Uu tien", 4L, NOW.minusHours(1));
        when(shortlistRepository.findByJobIdOrderByCreatedAtDescIdDesc(1L)).thenReturn(List.of(sl));
        when(candidatePublicService.findPublicCandidatesByUserIds(Set.of(2L)))
                .thenReturn(Map.of(2L, cand2));
        List<ShortlistCandidateDto> shortlisted = unifiedService.getShortlist(hrPrincipal, 1L);
        assertEquals(1, shortlisted.size());
        assertTrue(shortlisted.getFirst().canSeeContact());
        assertEquals(ContactAccessVia.APPROVED_REQUEST, shortlisted.getFirst().accessVia());
        assertEquals(1L, shortlisted.getFirst().latestContactRequest().id());
    }

    private static JobMatchResponse match(Long userId, int score) {
        return new JobMatchResponse(1L, userId, score, false, List.of(), List.of(), NOW);
    }

    private static OwnedJobSummaryDto ownedJob(
            Long id, String status, OffsetDateTime deadline, boolean companyLocked) {
        return new OwnedJobSummaryDto(
                id, 1L, "RikkeiSoft", "Java Backend", status, deadline, companyLocked);
    }
}
