package com.rikkei.jobs.company.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.PublicJobDetailDto;
import com.rikkei.jobs.company.dto.PublicJobFacetsDto;
import com.rikkei.jobs.company.dto.PublicJobSummaryDto;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.CompanyStatus;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.model.JobSkill;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import com.rikkei.jobs.identity.MutableClock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.ArgumentMatchers;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

@ExtendWith(MockitoExtension.class)
@DisplayName(
        "PublicJobService Unit Tests (Clock Boundaries, LOCKED Exclusion & Name-Mismatch Rule)")
class PublicJobServiceTest {

    private static final Instant NOW_INSTANT = Instant.parse("2026-12-01T10:00:00Z");
    private static final OffsetDateTime NOW_UTC =
            OffsetDateTime.ofInstant(NOW_INSTANT, ZoneOffset.UTC);

    @Mock private JobRepository jobRepository;
    @Mock private JobSkillRepository jobSkillRepository;
    @Mock private CompanyRepository companyRepository;
    @Mock private SkillCatalogService skillCatalogService;

    private MutableClock clock;
    private PublicJobService service;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW_INSTANT, ZoneOffset.UTC);
        service =
                new PublicJobService(
                        jobRepository,
                        jobSkillRepository,
                        companyRepository,
                        skillCatalogService,
                        clock);
    }

    @Test
    @DisplayName(
            "searchJobs validates page >= 1 and 1 <= size <= 50 and converts to 0-based Pageable")
    void searchJobsValidatesPaginationAndSort() {
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "newest", 0, 20));
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "newest", 1, 0));
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "newest", 1, 51));
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "invalid_sort", 1, 20));
        verifyNoInteractions(jobRepository);

        Job matchingJob = job(101L, "Java Engineer", 10L, "Nam Phuong Tech", NOW_UTC.plusDays(10));
        Company matchingCompany =
                company(
                        10L,
                        "nam phuong tech",
                        CompanyStatus.ACTIVE,
                        "https://cdn.example/logo.png");
        when(jobRepository.findAll(ArgumentMatchers.<Specification<Job>>any(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(matchingJob)));
        when(companyRepository.findAllById(anyCollection())).thenReturn(List.of(matchingCompany));
        when(jobSkillRepository.findByJobIdIn(List.of(101L)))
                .thenReturn(List.of(new JobSkill(101L, "JAVA", 80, true)));
        when(skillCatalogService.findByCodes(anyCollection()))
                .thenReturn(Map.of("JAVA", new SkillDto(1, "JAVA", "Lập trình Java", "BACKEND")));

        PageResponse<PublicJobSummaryDto> pageResponse =
                service.searchJobs("java", null, null, "deadline_asc", 2, 20);

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        org.mockito.Mockito.verify(jobRepository)
                .findAll(ArgumentMatchers.<Specification<Job>>any(), pageableCaptor.capture());
        Pageable usedPageable = pageableCaptor.getValue();
        assertEquals(1, usedPageable.getPageNumber());
        assertEquals(20, usedPageable.getPageSize());
        assertEquals(
                List.of("deadline:ASC", "id:ASC"),
                usedPageable.getSort().stream()
                        .map(order -> order.getProperty() + ":" + order.getDirection())
                        .toList());

        assertEquals(1, pageResponse.items().size());
        PublicJobSummaryDto dto = pageResponse.items().get(0);
        assertEquals("https://cdn.example/logo.png", dto.companyLogoUrl());
        assertEquals("Lập trình Java", dto.requiredSkills().get(0).skillName());
    }

    @Test
    @DisplayName(
            "searchJobs enforces 32-bit int offset boundary ((long)(page - 1) * size <= Integer.MAX_VALUE)")
    void searchJobsEnforcesIntegerMaxOffsetBoundary() {
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "newest", 42_949_674, 50));
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "newest", Integer.MAX_VALUE, 50));
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "newest", 200_000_000, 20));
        assertThrows(
                ValidationException.class,
                () -> service.searchJobs(null, null, null, "newest", 300_000_000, 10));
        verifyNoInteractions(jobRepository);

        when(jobRepository.findAll(ArgumentMatchers.<Specification<Job>>any(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        ArgumentCaptor<Pageable> newestCaptor = ArgumentCaptor.forClass(Pageable.class);
        PageResponse<PublicJobSummaryDto> maxBoundaryResponse =
                service.searchJobs(null, null, null, "newest", 42_949_673, 50);
        org.mockito.Mockito.verify(jobRepository)
                .findAll(ArgumentMatchers.<Specification<Job>>any(), newestCaptor.capture());
        assertEquals(
                List.of("createdAt:DESC", "id:DESC"),
                newestCaptor.getValue().getSort().stream()
                        .map(order -> order.getProperty() + ":" + order.getDirection())
                        .toList());
        assertEquals(42_949_673, maxBoundaryResponse.page());
        assertEquals(50, maxBoundaryResponse.size());
        assertEquals(0, maxBoundaryResponse.items().size());

        PageResponse<PublicJobSummaryDto> size10ValidResponse =
                service.searchJobs(null, null, null, "newest", 200_000_000, 10);
        assertEquals(200_000_000, size10ValidResponse.page());
        assertEquals(10, size10ValidResponse.size());
        assertEquals(0, size10ValidResponse.items().size());
    }

    @Test
    @DisplayName("getJobDetail rejects non-positive or hidden IDs with identical 404 NOT_FOUND")
    void getJobDetailRejectsNonPositiveAndHiddenJobsWithIdentical404() {
        ResourceNotFoundException nullEx =
                assertThrows(ResourceNotFoundException.class, () -> service.getJobDetail(null));
        ResourceNotFoundException zeroEx =
                assertThrows(ResourceNotFoundException.class, () -> service.getJobDetail(0L));
        ResourceNotFoundException negativeEx =
                assertThrows(ResourceNotFoundException.class, () -> service.getJobDetail(-5L));
        verifyNoInteractions(jobRepository);

        when(jobRepository.findOpenPublicJobById(eq(999L), eq(NOW_UTC)))
                .thenReturn(Optional.empty());
        ResourceNotFoundException missingEx =
                assertThrows(ResourceNotFoundException.class, () -> service.getJobDetail(999L));

        assertEquals(nullEx.getCode(), zeroEx.getCode());
        assertEquals(nullEx.getCode(), negativeEx.getCode());
        assertEquals(nullEx.getCode(), missingEx.getCode());
        assertEquals(nullEx.getMessage(), zeroEx.getMessage());
        assertEquals(nullEx.getMessage(), negativeEx.getMessage());
        assertEquals(nullEx.getMessage(), missingEx.getMessage());
    }

    @Test
    @DisplayName(
            "getJobDetail populates company & companyLogoUrl only when ACTIVE and name matches, hiding them on mismatch or missing company")
    void getJobDetailAppliesCompanyNameMatchAndMismatchRules() {
        // Case 1: ACTIVE company with matching name (case + whitespace + NFC) -> populated
        Job jobMatch = job(101L, "Java Dev", 10L, "  Công ty Nam Phương  ", NOW_UTC.plusDays(15));
        Company companyMatch =
                company(
                        10L,
                        "CÔNG TY NAM PHƯƠNG",
                        CompanyStatus.ACTIVE,
                        "https://res.cloudinary.com/demo/namphuong.png");

        when(jobRepository.findOpenPublicJobById(101L, NOW_UTC)).thenReturn(Optional.of(jobMatch));
        when(jobSkillRepository.findByJobId(101L))
                .thenReturn(List.of(new JobSkill(101L, "JAVA", 75, true)));
        when(jobRepository.findRelatedPublicJobs(
                        eq(101L),
                        eq(NOW_UTC),
                        anyBoolean(),
                        any(),
                        anyBoolean(),
                        anyCollection(),
                        any(Pageable.class)))
                .thenReturn(List.of());
        when(companyRepository.findAllById(anyCollection())).thenReturn(List.of(companyMatch));
        when(skillCatalogService.findByCodes(anyCollection()))
                .thenReturn(Map.of("JAVA", new SkillDto(1, "JAVA", "Lập trình Java", "BACKEND")));

        PublicJobDetailDto matchDto = service.getJobDetail(101L);
        assertEquals("https://res.cloudinary.com/demo/namphuong.png", matchDto.companyLogoUrl());
        assertNotNull(matchDto.company());
        assertEquals("CÔNG TY NAM PHƯƠNG", matchDto.company().name());
        assertEquals("https://res.cloudinary.com/demo/namphuong.png", matchDto.company().logoUrl());

        // Case 2: ACTIVE company with different name -> company = null, companyLogoUrl = null
        Job jobMismatch = job(1L, "Java Backend", 1L, "Rikkeisoft", NOW_UTC.plusDays(15));
        Company companyMismatch =
                company(
                        1L,
                        "Công ty Cổ phần Công nghệ Nam Phương",
                        CompanyStatus.ACTIVE,
                        "https://res.cloudinary.com/demo/namphuong.png");
        Job relatedMissingCompany = job(3L, "Spring Boot", 3L, "VTI Group", NOW_UTC.plusDays(10));

        when(jobRepository.findOpenPublicJobById(1L, NOW_UTC)).thenReturn(Optional.of(jobMismatch));
        when(jobSkillRepository.findByJobId(1L))
                .thenReturn(List.of(new JobSkill(1L, "JAVA", 75, true)));
        when(jobRepository.findRelatedPublicJobs(
                        eq(1L),
                        eq(NOW_UTC),
                        anyBoolean(),
                        any(),
                        anyBoolean(),
                        anyCollection(),
                        any(Pageable.class)))
                .thenReturn(List.of(relatedMissingCompany));
        when(companyRepository.findAllById(anyCollection())).thenReturn(List.of(companyMismatch));
        when(jobSkillRepository.findByJobIdIn(anyCollection()))
                .thenReturn(
                        List.of(
                                new JobSkill(1L, "JAVA", 75, true),
                                new JobSkill(3L, "JAVA", 80, true)));

        PublicJobDetailDto mismatchDto = service.getJobDetail(1L);
        assertEquals("Rikkeisoft", mismatchDto.companyName());
        assertNull(mismatchDto.companyLogoUrl());
        assertNull(mismatchDto.company());
        assertEquals(1, mismatchDto.relatedJobs().size());
        assertEquals("VTI Group", mismatchDto.relatedJobs().get(0).companyName());
        assertNull(mismatchDto.relatedJobs().get(0).companyLogoUrl());
    }

    @Test
    @DisplayName(
            "getFacets uses injected Clock for open & 7-day closingSoon counts and enriches skills")
    void getFacetsUsesInjectedClockAndEnrichesSkills() {
        when(jobRepository.countOpenPublicJobs(NOW_UTC)).thenReturn(10L);
        when(jobRepository.countClosingSoonPublicJobs(NOW_UTC, NOW_UTC.plusDays(7))).thenReturn(2L);
        when(jobRepository.findPublicLocationFacets(NOW_UTC))
                .thenReturn(
                        List.<Object[]>of(
                                new Object[] {"Hà Nội", 6L}, new Object[] {"Đà Nẵng", 4L}));
        when(jobRepository.findPublicSkillFacets(NOW_UTC))
                .thenReturn(List.<Object[]>of(new Object[] {"JAVA", 7L}));
        when(skillCatalogService.findByCodes(List.of("JAVA")))
                .thenReturn(Map.of("JAVA", new SkillDto(1, "JAVA", "Lập trình Java", "BACKEND")));

        PublicJobFacetsDto facets = service.getFacets();
        assertEquals(10L, facets.totalOpenJobs());
        assertEquals(2L, facets.closingSoonCount());
        assertEquals(2, facets.locations().size());
        assertEquals("Hà Nội", facets.locations().get(0).location());
        assertEquals(6L, facets.locations().get(0).jobCount());
        assertEquals(1, facets.skills().size());
        assertEquals("Lập trình Java", facets.skills().get(0).skillName());
        assertEquals("BACKEND", facets.skills().get(0).skillGroup());
    }

    private static Job job(
            Long id, String title, Long companyId, String companyName, OffsetDateTime deadline) {
        Job job =
                new Job(
                        id,
                        title,
                        companyId,
                        companyName,
                        "Hà Nội",
                        "15 - 25 triệu",
                        "APPROVED",
                        deadline,
                        "Mô tả JD");
        job.setCreatedAt(NOW_UTC.minusDays(5));
        return job;
    }

    private static Company company(Long id, String name, CompanyStatus status, String logoUrl) {
        Company c = new Company();
        c.setId(id);
        c.setName(name);
        c.setStatus(status);
        c.setLogoUrl(logoUrl);
        c.setIndustry("Công nghệ thông tin");
        c.setSize("51-200");
        c.setCity("Hà Nội");
        c.setAddress("Tòa nhà Sông Đà");
        c.setWebsite("https://example.test");
        c.setDescription("Giới thiệu công ty");
        return c;
    }
}
