package com.rikkei.jobs.company.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.request.CreateJobRequest;
import com.rikkei.jobs.company.dto.request.JobSkillRequest;
import com.rikkei.jobs.company.dto.request.UpdateJobRequest;
import com.rikkei.jobs.company.mapper.JobMapper;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.CompanyStatus;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.model.JobSkill;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.UserPrincipal;
import java.math.BigDecimal;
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
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
@DisplayName("HrJobManagementServiceImpl Unit Tests (DN-02)")
class HrJobManagementServiceImplTest {

    // 2026-11-25T10:00:00+07:00 = 2026-11-25T03:00:00Z
    private static final Instant NOW_INSTANT = Instant.parse("2026-11-25T03:00:00Z");
    private static final OffsetDateTime NOW_VN =
            OffsetDateTime.ofInstant(NOW_INSTANT, ZoneOffset.ofHours(7));

    @Mock private JobRepository jobRepository;
    @Mock private JobSkillRepository jobSkillRepository;
    @Mock private CompanyRepository companyRepository;
    @Mock private SkillCatalogService skillCatalogService;

    private MutableClock clock;
    private HrJobManagementServiceImpl service;
    private UserPrincipal hrPrincipal;
    private Company company;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW_INSTANT, ZoneOffset.UTC);
        service =
                new HrJobManagementServiceImpl(
                        jobRepository,
                        jobSkillRepository,
                        companyRepository,
                        skillCatalogService,
                        new JobMapper(),
                        clock);
        hrPrincipal = new UserPrincipal(4L, "hr1@rikkeijobs.test", "HR", 1L, false);
        company = new Company();
        company.setId(1L);
        company.setName("Rikkeisoft");
        company.setStatus(CompanyStatus.ACTIVE);
    }

    @Test
    @DisplayName(
            "createDraft clears preferredBatch/durationWeeks when non-INTERNSHIP and sets DRAFT metadata")
    void createDraftClearsInternshipFieldsForFulltime() {
        when(companyRepository.findById(1L)).thenReturn(Optional.of(company));
        when(jobRepository.saveAndFlush(any(Job.class)))
                .thenAnswer(
                        inv -> {
                            Job saved = inv.getArgument(0);
                            saved.setId(101L);
                            return saved;
                        });

        CreateJobRequest request =
                new CreateJobRequest(
                        "  Senior Java Engineer  ",
                        "Java Developer",
                        "senior",
                        "fulltime",
                        "IOC-SHOULD-BE-CLEARED",
                        12,
                        2,
                        "Hà Nội",
                        "Phạm Hùng",
                        "hybrid",
                        BigDecimal.valueOf(20_000_000),
                        BigDecimal.valueOf(35_000_000),
                        "20 - 35 triệu",
                        NOW_VN.plusHours(5),
                        "Mô tả",
                        "Yêu cầu",
                        "Phúc lợi");

        JobDetailDto dto = service.createDraft(hrPrincipal, request);
        assertEquals(101L, dto.id());
        assertEquals("DRAFT", dto.status());
        assertEquals("FULLTIME", dto.type());
        assertEquals("SENIOR", dto.level());
        assertEquals("HYBRID", dto.workMode());
        assertEquals(4L, dto.createdBy());
        assertNull(dto.preferredBatch());
        assertNull(dto.durationWeeks());
    }

    @Test
    @DisplayName(
            "createDraft validates INTERNSHIP fields, VN deadline boundary, salary bounds, and quantity")
    void createDraftValidatesInvariants() {
        when(companyRepository.findById(1L)).thenReturn(Optional.of(company));

        // Missing preferredBatch on INTERNSHIP -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "INTERNSHIP",
                                        "  ",
                                        12,
                                        1,
                                        BigDecimal.TEN,
                                        BigDecimal.valueOf(20),
                                        NOW_VN.plusDays(3))));

        // durationWeeks <= 0 on INTERNSHIP -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "INTERNSHIP",
                                        "IOC-2026",
                                        0,
                                        1,
                                        BigDecimal.TEN,
                                        BigDecimal.valueOf(20),
                                        NOW_VN.plusDays(3))));

        // Reject legacy RECRUITMENT on creation
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "RECRUITMENT",
                                        null,
                                        null,
                                        1,
                                        BigDecimal.TEN,
                                        BigDecimal.valueOf(20),
                                        NOW_VN.plusDays(3))));

        // Same VN date but earlier than now -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "FULLTIME",
                                        null,
                                        null,
                                        1,
                                        BigDecimal.TEN,
                                        BigDecimal.valueOf(20),
                                        NOW_VN.minusMinutes(1))));

        // Exact now -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "FULLTIME",
                                        null,
                                        null,
                                        1,
                                        BigDecimal.TEN,
                                        BigDecimal.valueOf(20),
                                        NOW_VN)));

        // Yesterday in VN -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "FULLTIME",
                                        null,
                                        null,
                                        1,
                                        BigDecimal.TEN,
                                        BigDecimal.valueOf(20),
                                        NOW_VN.minusDays(1))));

        // salaryMin > salaryMax -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "FULLTIME",
                                        null,
                                        null,
                                        1,
                                        BigDecimal.valueOf(30),
                                        BigDecimal.valueOf(20),
                                        NOW_VN.plusDays(2))));

        // quantity < 1 -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.createDraft(
                                hrPrincipal,
                                request(
                                        "FULLTIME",
                                        null,
                                        null,
                                        0,
                                        BigDecimal.TEN,
                                        BigDecimal.valueOf(20),
                                        NOW_VN.plusDays(2))));
    }

    @Test
    @DisplayName(
            "updateJob enforces 404 anti-IDOR, 409 on PENDING/CLOSED, keeps REJECTED reason, and re-validates APPROVED -> PENDING")
    void updateJobHandlesStatusTransitionsAndOwnership() {
        Job otherCompanyJob = job(15L, 2L, "DRAFT", NOW_VN.plusDays(10));
        when(jobRepository.findByIdForUpdate(15L)).thenReturn(Optional.of(otherCompanyJob));
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.updateJob(hrPrincipal, 15L, updateReq(NOW_VN.plusDays(5))));

        assertThrows(
                ValidationException.class,
                () -> service.updateJob(hrPrincipal, 0L, updateReq(NOW_VN.plusDays(5))));

        Job pendingJob = job(16L, 1L, "PENDING", NOW_VN.plusDays(10));
        when(jobRepository.findByIdForUpdate(16L)).thenReturn(Optional.of(pendingJob));
        assertThrows(
                ConflictException.class,
                () -> service.updateJob(hrPrincipal, 16L, updateReq(NOW_VN.plusDays(5))));

        Job closedJob = job(17L, 1L, "CLOSED", NOW_VN.plusDays(10));
        when(jobRepository.findByIdForUpdate(17L)).thenReturn(Optional.of(closedJob));
        assertThrows(
                ConflictException.class,
                () -> service.updateJob(hrPrincipal, 17L, updateReq(NOW_VN.plusDays(5))));

        Job rejectedJob = job(18L, 1L, "REJECTED", NOW_VN.plusDays(10));
        rejectedJob.setRejectionReason("Cần làm rõ yêu cầu SQL");
        when(jobRepository.findByIdForUpdate(18L)).thenReturn(Optional.of(rejectedJob));
        when(jobSkillRepository.findByJobId(18L)).thenReturn(List.of());
        when(jobRepository.saveAndFlush(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));
        JobDetailDto updatedRejected =
                service.updateJob(hrPrincipal, 18L, updateReq(NOW_VN.plusDays(15)));
        assertEquals("REJECTED", updatedRejected.status());
        assertEquals("Cần làm rõ yêu cầu SQL", updatedRejected.rejectionReason());

        // APPROVED without required=true skill fails 400 and does NOT transition to PENDING
        Job approvedNoRequired = job(19L, 1L, "APPROVED", NOW_VN.plusDays(10));
        approvedNoRequired.setRejectionReason("Lý do cũ");
        when(jobRepository.findByIdForUpdate(19L)).thenReturn(Optional.of(approvedNoRequired));
        when(jobSkillRepository.findByJobId(19L))
                .thenReturn(List.of(new JobSkill(19L, 1, "JAVA", 70, false)));
        assertThrows(
                ValidationException.class,
                () -> service.updateJob(hrPrincipal, 19L, updateReq(NOW_VN.plusDays(12))));
        verify(jobRepository, never()).saveAndFlush(approvedNoRequired);
        assertEquals("APPROVED", approvedNoRequired.getStatus());

        // APPROVED with required=true skill transitions to PENDING and clears rejectionReason
        Job approvedValid = job(20L, 1L, "APPROVED", NOW_VN.plusDays(10));
        approvedValid.setRejectionReason("Lý do cũ");
        when(jobRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(approvedValid));
        when(jobSkillRepository.findByJobId(20L))
                .thenReturn(List.of(new JobSkill(20L, 1, "JAVA", 70, true)));
        when(skillCatalogService.findByCodes(anyCollection()))
                .thenReturn(
                        Map.of("JAVA", new SkillDto(1, "JAVA", "Lập trình Java", "PROGRAMMING")));
        when(jobRepository.saveAndFlush(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));
        JobDetailDto movedToPending =
                service.updateJob(hrPrincipal, 20L, updateReq(NOW_VN.plusDays(12)));
        assertEquals("PENDING", movedToPending.status());
        assertNull(movedToPending.rejectionReason());
    }

    @Test
    @DisplayName(
            "replaceJobSkills validates duplicates, unknown IDs, scores, and transitions APPROVED -> PENDING")
    void replaceJobSkillsValidatesAndTransitions() {
        Job approved = job(21L, 1L, "APPROVED", NOW_VN.plusDays(10));
        approved.setRejectionReason("Reason");
        when(jobRepository.findByIdForUpdate(21L)).thenReturn(Optional.of(approved));

        // Duplicate skillId -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.replaceJobSkills(
                                hrPrincipal,
                                21L,
                                List.of(
                                        new JobSkillRequest(1, true, 70),
                                        new JobSkillRequest(1, false, 50))));

        // Score > 100 -> 400
        assertThrows(
                ValidationException.class,
                () ->
                        service.replaceJobSkills(
                                hrPrincipal, 21L, List.of(new JobSkillRequest(1, true, 101))));

        // Unknown skillId -> 400
        when(skillCatalogService.findByIds(anyCollection())).thenReturn(Map.of());
        assertThrows(
                ValidationException.class,
                () ->
                        service.replaceJobSkills(
                                hrPrincipal, 21L, List.of(new JobSkillRequest(999, true, 70))));

        // APPROVED with no required=true skill -> 400 and does NOT delete existing skills
        when(skillCatalogService.findByIds(anyCollection()))
                .thenReturn(Map.of(1, new SkillDto(1, "JAVA", "Lập trình Java", "PROGRAMMING")));
        assertThrows(
                ValidationException.class,
                () ->
                        service.replaceJobSkills(
                                hrPrincipal, 21L, List.of(new JobSkillRequest(1, false, 70))));
        verify(jobSkillRepository, never()).deleteByJobId(21L);

        // APPROVED with required=true skill -> PENDING and clears rejectionReason
        when(jobSkillRepository.saveAll(any()))
                .thenReturn(List.of(new JobSkill(21L, 1, "JAVA", 80, true)));
        when(jobRepository.saveAndFlush(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));
        JobDetailDto result =
                service.replaceJobSkills(
                        hrPrincipal, 21L, List.of(new JobSkillRequest(1, true, 80)));
        assertEquals("PENDING", result.status());
        assertNull(result.rejectionReason());
        assertEquals(1, result.skills().size());
        assertEquals(1, result.skills().get(0).skillId());
        assertEquals("JAVA", result.skills().get(0).skillCode());
        assertTrue(result.skills().get(0).required());
        assertEquals(80, result.skills().get(0).minScore());
    }

    @Test
    @DisplayName("submitForApproval and closeJob enforce state machine and skill/deadline checks")
    void submitAndCloseEnforceStateMachine() {
        Job draftNoRequiredSkill = job(22L, 1L, "DRAFT", NOW_VN.plusDays(5));
        when(jobRepository.findByIdForUpdate(22L)).thenReturn(Optional.of(draftNoRequiredSkill));
        when(jobSkillRepository.findByJobId(22L))
                .thenReturn(List.of(new JobSkill(22L, 1, "JAVA", 50, false)));
        assertThrows(ValidationException.class, () -> service.submitForApproval(hrPrincipal, 22L));

        Job rejected = job(23L, 1L, "REJECTED", NOW_VN.plusDays(5));
        rejected.setRejectionReason("Thiếu chi tiết");
        when(jobRepository.findByIdForUpdate(23L)).thenReturn(Optional.of(rejected));
        when(jobSkillRepository.findByJobId(23L))
                .thenReturn(List.of(new JobSkill(23L, 1, "JAVA", 70, true)));
        when(skillCatalogService.findByCodes(anyCollection()))
                .thenReturn(
                        Map.of("JAVA", new SkillDto(1, "JAVA", "Lập trình Java", "PROGRAMMING")));
        when(jobRepository.saveAndFlush(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        JobDetailDto submitted = service.submitForApproval(hrPrincipal, 23L);
        assertEquals("PENDING", submitted.status());
        assertNull(submitted.rejectionReason());

        // Cannot submit again from PENDING -> 409
        assertThrows(ConflictException.class, () -> service.submitForApproval(hrPrincipal, 23L));

        // Close succeeds once, second close -> 409
        JobDetailDto closed = service.closeJob(hrPrincipal, 23L);
        assertEquals("CLOSED", closed.status());
        assertThrows(ConflictException.class, () -> service.closeJob(hrPrincipal, 23L));
    }

    @Test
    @DisplayName("listCompanyJobs routes status filters and rejects invalid status/pagination")
    void listCompanyJobsFiltersAndValidates() {
        assertThrows(
                ValidationException.class,
                () -> service.listCompanyJobs(hrPrincipal, "UNKNOWN", 1, 20));
        assertThrows(
                ValidationException.class, () -> service.listCompanyJobs(hrPrincipal, "", 0, 20));
        assertThrows(
                ValidationException.class, () -> service.listCompanyJobs(hrPrincipal, "", 1, 101));

        Job expiredJob = job(24L, 1L, "APPROVED", NOW_VN.minusDays(1));
        when(jobRepository.findExpiredByCompanyId(eq(1L), any(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(expiredJob)));
        when(jobSkillRepository.findByJobIdIn(List.of(24L))).thenReturn(List.of());

        PageResponse<CompanyJobItemDto> expiredPage =
                service.listCompanyJobs(hrPrincipal, "expired", 1, 20);
        assertEquals(1, expiredPage.items().size());
        assertEquals("EXPIRED", expiredPage.items().get(0).effectiveStatus());
        assertTrue(expiredPage.items().get(0).expired());
    }

    @Test
    @DisplayName(
            "updateJob atomically updates APPROVED job fields and skills in 1 call (rejecting 0 required skills before mutating DB)")
    void updateJobAtomicallyReplacesSkillsOnApprovedJob() {
        Job approved = job(25L, 1L, "APPROVED", NOW_VN.plusDays(10));
        approved.setRejectionReason("Lý do cũ");
        when(jobRepository.findByIdForUpdate(25L)).thenReturn(Optional.of(approved));
        when(skillCatalogService.findByIds(Set.of(1)))
                .thenReturn(Map.of(1, new SkillDto(1, "JAVA", "Lập trình Java", "PROGRAMMING")));
        when(skillCatalogService.findByIds(Set.of(5)))
                .thenReturn(Map.of(5, new SkillDto(5, "SQL", "SQL & CSDL", "BACKEND")));

        UpdateJobRequest noRequiredSkills =
                new UpdateJobRequest(
                        "Updated Title",
                        "Backend",
                        "MIDDLE",
                        "FULLTIME",
                        null,
                        null,
                        2,
                        "Hà Nội",
                        "Phạm Hùng",
                        "HYBRID",
                        BigDecimal.valueOf(18_000_000),
                        BigDecimal.valueOf(28_000_000),
                        "18 - 28 triệu",
                        NOW_VN.plusDays(12),
                        "Mô tả mới",
                        "Yêu cầu mới",
                        "Phúc lợi mới",
                        List.of(new JobSkillRequest(1, false, 70)));
        assertThrows(
                ValidationException.class,
                () -> service.updateJob(hrPrincipal, 25L, noRequiredSkills));
        verify(jobSkillRepository, never()).deleteByJobId(25L);
        assertEquals("APPROVED", approved.getStatus());

        when(jobSkillRepository.saveAll(any()))
                .thenReturn(List.of(new JobSkill(25L, 5, "SQL", 85, true)));
        when(jobRepository.saveAndFlush(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateJobRequest withSkills =
                new UpdateJobRequest(
                        "Updated Title",
                        "Backend",
                        "MIDDLE",
                        "FULLTIME",
                        null,
                        null,
                        2,
                        "Hà Nội",
                        "Phạm Hùng",
                        "HYBRID",
                        BigDecimal.valueOf(18_000_000),
                        BigDecimal.valueOf(28_000_000),
                        "18 - 28 triệu",
                        NOW_VN.plusDays(12),
                        "Mô tả mới",
                        "Yêu cầu mới",
                        "Phúc lợi mới",
                        List.of(new JobSkillRequest(5, true, 85)));
        JobDetailDto result = service.updateJob(hrPrincipal, 25L, withSkills);
        assertEquals("PENDING", result.status());
        assertNull(result.rejectionReason());
        assertEquals(1, result.skills().size());
        assertEquals(5, result.skills().get(0).skillId());
        assertEquals("SQL", result.skills().get(0).skillCode());
        assertEquals(85, result.skills().get(0).minScore());
    }

    private static Job job(Long id, Long companyId, String status, OffsetDateTime deadline) {
        Job job =
                new Job(
                        id,
                        "Java Engineer",
                        companyId,
                        "Rikkeisoft",
                        "Hà Nội",
                        "15 - 25 triệu",
                        status,
                        deadline,
                        "Mô tả");
        job.setType("FULLTIME");
        job.setQuantity(2);
        return job;
    }

    private static CreateJobRequest request(
            String type,
            String preferredBatch,
            Integer durationWeeks,
            Integer quantity,
            BigDecimal salaryMin,
            BigDecimal salaryMax,
            OffsetDateTime deadline) {
        return new CreateJobRequest(
                "Java Developer",
                "Java Backend",
                "JUNIOR",
                type,
                preferredBatch,
                durationWeeks,
                quantity,
                "Hà Nội",
                "Phạm Hùng",
                "ONSITE",
                salaryMin,
                salaryMax,
                "10 - 20 triệu",
                deadline,
                "Mô tả",
                "Yêu cầu",
                "Phúc lợi");
    }

    private static UpdateJobRequest updateReq(OffsetDateTime deadline) {
        return new UpdateJobRequest(
                "Updated Title",
                "Backend",
                "MIDDLE",
                "FULLTIME",
                null,
                null,
                2,
                "Hà Nội",
                "Phạm Hùng",
                "HYBRID",
                BigDecimal.valueOf(18_000_000),
                BigDecimal.valueOf(28_000_000),
                "18 - 28 triệu",
                deadline,
                "Mô tả mới",
                "Yêu cầu mới",
                "Phúc lợi mới");
    }
}
