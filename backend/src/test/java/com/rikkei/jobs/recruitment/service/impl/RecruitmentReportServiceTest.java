package com.rikkei.jobs.recruitment.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.ReportJobMetadataDto;
import com.rikkei.jobs.company.dto.response.CompanyPublicSummaryDto;
import com.rikkei.jobs.company.service.CompanyService;
import com.rikkei.jobs.company.service.JobViewQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportResponse;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.service.RecruitmentReportService.ExcelExportPayload;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT-05 RecruitmentReportServiceImpl & ExcelExporter Unit Tests")
class RecruitmentReportServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-17T03:00:00Z");

    @Mock private ApplicationRepository applicationRepository;
    @Mock private ApplicationStatusHistoryRepository applicationStatusHistoryRepository;
    @Mock private JobViewQueryService jobViewQueryService;
    @Mock private CompanyService companyService;
    @Mock private CandidatePublicService candidatePublicService;

    private RecruitmentReportServiceImpl service;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
        service =
                new RecruitmentReportServiceImpl(
                        applicationRepository,
                        applicationStatusHistoryRepository,
                        jobViewQueryService,
                        companyService,
                        candidatePublicService,
                        new RecruitmentReportExcelExporter(),
                        clock);
    }

    @Test
    @DisplayName(
            "Known counts (10 views, 5 applied, 3 interview, 1 offer, 1 hired) produce exact funnel"
                    + " rates and valid 3-sheet .xlsx")
    void computesExactFunnelRatesAndExportsThreeSheetWorkbook() throws Exception {
        LocalDate from = LocalDate.of(2026, 12, 10);
        LocalDate to = LocalDate.of(2026, 12, 17);
        UserPrincipal staff = principalWithRole(7L, "STAFF", null);

        List<ReportJobMetadataDto> jobs =
                List.of(
                        new ReportJobMetadataDto(
                                1L, "=Backend Java", 1L, "Nam Phuong Tech", "APPROVED"));
        when(jobViewQueryService.findJobsForReport(null, null)).thenReturn(jobs);
        when(companyService.findCompanySummariesByIds(Set.of(1L)))
                .thenReturn(Map.of(1L, new CompanyPublicSummaryDto(1L, "Nam Phuong Tech", null)));
        when(candidatePublicService.findDistinctCourseNames()).thenReturn(List.of("K25"));

        when(jobViewQueryService.aggregateJobViewsByJob(eq(Set.of(1L)), any(), any()))
                .thenReturn(Map.of(1L, 10L));
        when(jobViewQueryService.aggregateJobViewsByDay(
                        eq(Set.of(1L)), any(), any(), eq("Asia/Ho_Chi_Minh")))
                .thenReturn(Map.of(LocalDate.of(2026, 12, 16), 10L));

        when(applicationRepository.countCreatedByJobBetween(eq(Set.of(1L)), any(), any()))
                .thenReturn(List.<Object[]>of(new Object[] {1L, 5L}));
        when(applicationStatusHistoryRepository.countDistinctStageByJobBetween(
                        eq(Set.of(1L)), any(), any()))
                .thenReturn(
                        List.of(
                                new Object[] {1L, "INTERVIEW", 3L},
                                new Object[] {1L, "OFFER", 1L},
                                new Object[] {1L, "HIRED", 1L}));
        when(applicationRepository.countCreatedByDayBetween(
                        eq(Set.of(1L)), any(), any(), eq("Asia/Ho_Chi_Minh")))
                .thenReturn(List.<Object[]>of(new Object[] {LocalDate.of(2026, 12, 16), 5L}));
        when(applicationStatusHistoryRepository.countDistinctStageByDayBetween(
                        eq(Set.of(1L)), any(), any(), eq("Asia/Ho_Chi_Minh")))
                .thenReturn(
                        List.of(
                                new Object[] {LocalDate.of(2026, 12, 16), "INTERVIEW", 3L},
                                new Object[] {LocalDate.of(2026, 12, 17), "OFFER", 1L},
                                new Object[] {LocalDate.of(2026, 12, 17), "HIRED", 1L}));

        RecruitmentReportResponse report =
                service.getRecruitmentReport(from, to, null, null, null, staff);

        assertEquals(10L, report.totals().views());
        assertEquals(5L, report.totals().applied());
        assertEquals(3L, report.totals().interview());
        assertEquals(1L, report.totals().offer());
        assertEquals(1L, report.totals().hired());
        assertEquals(50.0, report.totals().viewToApplyRate());
        assertEquals(60.0, report.totals().applyToInterviewRate());
        assertEquals(33.33, report.totals().interviewToOfferRate());
        assertEquals(100.0, report.totals().offerToHiredRate());
        assertEquals(10.0, report.totals().overallConversionRate());
        assertEquals(8, report.byDay().size());
        assertEquals(5, report.funnel().size());
        assertEquals(1, report.byJob().size());
        assertEquals(1, report.byCompany().size());

        ExcelExportPayload excel =
                service.exportRecruitmentReport(from, to, null, null, null, staff);
        assertEquals("bao-cao-tuyen-dung-2026-12-10-den-2026-12-17.xlsx", excel.filename());

        Map<String, String> entries = unzipEntries(excel.bytes());
        assertTrue(entries.containsKey("xl/workbook.xml"));
        String workbookXml = entries.get("xl/workbook.xml");
        assertTrue(workbookXml.contains("Tổng quan"));
        assertTrue(workbookXml.contains("Theo JD"));
        assertTrue(workbookXml.contains("Theo doanh nghiệp"));
        String sheet2Xml = entries.get("xl/worksheets/sheet2.xml");
        assertTrue(sheet2Xml.contains("&apos;=Backend Java"), "Formula prefix must be neutralized");
        assertTrue(sheet2Xml.contains("<v>10</v>"));
    }

    @Test
    @DisplayName("HR is pinned to own companyId even when caller passes another companyId")
    void hrIgnoresCallerCompanyIdAndHidesCourses() {
        UserPrincipal hr1 = principalWithRole(4L, "HR", 1L);
        when(jobViewQueryService.findJobsForReport(1L, null))
                .thenReturn(
                        List.of(
                                new ReportJobMetadataDto(
                                        1L, "Java Dev", 1L, "Company A", "APPROVED")));
        when(companyService.findCompanySummariesByIds(Set.of(1L)))
                .thenReturn(Map.of(1L, new CompanyPublicSummaryDto(1L, "Company A", null)));

        RecruitmentReportResponse report =
                service.getRecruitmentReport(
                        LocalDate.of(2026, 12, 1),
                        LocalDate.of(2026, 12, 10),
                        2L,
                        null,
                        "K25",
                        hr1);

        verify(jobViewQueryService).findJobsForReport(1L, null);
        assertTrue(report.availableCourses().isEmpty());
        assertEquals(1, report.availableCompanies().size());
        assertEquals(1L, report.availableCompanies().get(0).id());
        verifyNoInteractions(candidatePublicService);
    }

    @Test
    @DisplayName("Empty date range and unmatched course produce zeroes without NaN/errors")
    void handlesEmptyDataAndUnmatchedCourseSafely() {
        UserPrincipal staff = principalWithRole(7L, "STAFF", null);
        when(jobViewQueryService.findJobsForReport(null, null)).thenReturn(List.of());
        when(candidatePublicService.findDistinctCourseNames()).thenReturn(List.of("K25"));

        RecruitmentReportResponse report =
                service.getRecruitmentReport(
                        LocalDate.of(2099, 1, 1),
                        LocalDate.of(2099, 1, 3),
                        null,
                        null,
                        "UNKNOWN_COURSE",
                        staff);

        assertEquals(0L, report.totals().views());
        assertEquals(0.0, report.totals().viewToApplyRate());
        assertEquals(3, report.byDay().size());
        assertTrue(report.byJob().isEmpty());
    }

    @Test
    @DisplayName("Rejects from > to and excessive range > 366 days with ValidationException")
    void validatesDateRangeBounds() {
        UserPrincipal staff = principalWithRole(7L, "STAFF", null);
        assertThrows(
                ValidationException.class,
                () ->
                        service.getRecruitmentReport(
                                LocalDate.of(2026, 12, 20),
                                LocalDate.of(2026, 12, 10),
                                null,
                                null,
                                null,
                                staff));
        assertThrows(
                ValidationException.class,
                () ->
                        service.getRecruitmentReport(
                                LocalDate.of(2025, 1, 1),
                                LocalDate.of(2026, 12, 10),
                                null,
                                null,
                                null,
                                staff));
        assertThrows(
                ValidationException.class,
                () ->
                        service.getRecruitmentReport(
                                LocalDate.of(2026, 12, 1),
                                LocalDate.of(2026, 12, 10),
                                null,
                                null,
                                "K25\u0000",
                                staff));
        assertThrows(
                ValidationException.class,
                () ->
                        service.getRecruitmentReport(
                                LocalDate.of(2026, 12, 1),
                                LocalDate.of(2026, 12, 10),
                                null,
                                null,
                                "K".repeat(121),
                                staff));
        verifyNoInteractions(candidatePublicService);
    }

    @Test
    @DisplayName(
            "HR passing foreign jobId receives 0 metrics without metadata leak, and formula exporter neutralizes whitespace/newline prefixes")
    void hrForeignJobIdReturnsEmptyAndFormulaNeutralizesLeadingWhitespace() throws Exception {
        LocalDate from = LocalDate.of(2026, 12, 1);
        LocalDate to = LocalDate.of(2026, 12, 10);
        UserPrincipal hr1 = principalWithRole(4L, "HR", 1L);

        when(jobViewQueryService.findJobsForReport(1L, null))
                .thenReturn(
                        List.of(
                                new ReportJobMetadataDto(
                                        1L, " =CMD(\"calc\")", 1L, "Company A", "APPROVED"),
                                new ReportJobMetadataDto(
                                        6L, "\n=1+1", 1L, "  +Company A", "APPROVED")));
        when(companyService.findCompanySummariesByIds(Set.of(1L)))
                .thenReturn(Map.of(1L, new CompanyPublicSummaryDto(1L, "  +Company A", null)));

        RecruitmentReportResponse foreignJobReport =
                service.getRecruitmentReport(from, to, 2L, 999L, null, hr1);
        assertEquals(0L, foreignJobReport.totals().views());
        assertEquals(0L, foreignJobReport.totals().applied());
        assertTrue(foreignJobReport.byJob().isEmpty());
        assertTrue(foreignJobReport.byCompany().isEmpty());

        when(jobViewQueryService.aggregateJobViewsByJob(eq(Set.of(1L, 6L)), any(), any()))
                .thenReturn(Map.of(1L, 2L, 6L, 1L));
        when(jobViewQueryService.aggregateJobViewsByDay(
                        eq(Set.of(1L, 6L)), any(), any(), eq("Asia/Ho_Chi_Minh")))
                .thenReturn(Map.of());
        when(applicationRepository.countCreatedByJobBetween(eq(Set.of(1L, 6L)), any(), any()))
                .thenReturn(List.of());
        when(applicationStatusHistoryRepository.countDistinctStageByJobBetween(
                        eq(Set.of(1L, 6L)), any(), any()))
                .thenReturn(List.of());
        when(applicationRepository.countCreatedByDayBetween(
                        eq(Set.of(1L, 6L)), any(), any(), eq("Asia/Ho_Chi_Minh")))
                .thenReturn(List.of());
        when(applicationStatusHistoryRepository.countDistinctStageByDayBetween(
                        eq(Set.of(1L, 6L)), any(), any(), eq("Asia/Ho_Chi_Minh")))
                .thenReturn(List.of());

        ExcelExportPayload payload =
                service.exportRecruitmentReport(from, to, null, null, null, hr1);
        Map<String, String> entries = unzipEntries(payload.bytes());
        String sheet2Xml = entries.get("xl/worksheets/sheet2.xml");
        String sheet3Xml = entries.get("xl/worksheets/sheet3.xml");
        assertTrue(sheet2Xml.contains("&apos; =CMD(&quot;calc&quot;)"));
        assertTrue(sheet2Xml.contains("&apos;\n=1+1"));
        assertTrue(sheet3Xml.contains("&apos;  +Company A"));
    }

    @Test
    @DisplayName(
            "Uses half-open [from@00:00+07, (to+1)@00:00+07) bounds to prevent PostgreSQL sub-microsecond rounding")
    void passesHalfOpenMidnightBoundsInHoChiMinhTimezone() {
        LocalDate from = LocalDate.of(2026, 12, 10);
        LocalDate to = LocalDate.of(2026, 12, 10);
        ZoneId reportZone = ZoneId.of("Asia/Ho_Chi_Minh");
        OffsetDateTime expectedFrom = from.atStartOfDay(reportZone).toOffsetDateTime();
        OffsetDateTime expectedTo = to.plusDays(1).atStartOfDay(reportZone).toOffsetDateTime();
        UserPrincipal staff = principalWithRole(7L, "STAFF", null);

        when(jobViewQueryService.findJobsForReport(null, null))
                .thenReturn(
                        List.of(
                                new ReportJobMetadataDto(
                                        1L, "Java Dev", 1L, "Company A", "APPROVED")));
        when(companyService.findCompanySummariesByIds(Set.of(1L)))
                .thenReturn(Map.of(1L, new CompanyPublicSummaryDto(1L, "Company A", null)));
        when(candidatePublicService.findDistinctCourseNames()).thenReturn(List.of());
        when(jobViewQueryService.aggregateJobViewsByJob(Set.of(1L), expectedFrom, expectedTo))
                .thenReturn(Map.of(1L, 1L));
        when(jobViewQueryService.aggregateJobViewsByDay(
                        Set.of(1L), expectedFrom, expectedTo, "Asia/Ho_Chi_Minh"))
                .thenReturn(Map.of(from, 1L));
        when(applicationRepository.countCreatedByJobBetween(Set.of(1L), expectedFrom, expectedTo))
                .thenReturn(List.of());
        when(applicationStatusHistoryRepository.countDistinctStageByJobBetween(
                        Set.of(1L), expectedFrom, expectedTo))
                .thenReturn(List.of());
        when(applicationRepository.countCreatedByDayBetween(
                        Set.of(1L), expectedFrom, expectedTo, "Asia/Ho_Chi_Minh"))
                .thenReturn(List.of());
        when(applicationStatusHistoryRepository.countDistinctStageByDayBetween(
                        Set.of(1L), expectedFrom, expectedTo, "Asia/Ho_Chi_Minh"))
                .thenReturn(List.of());

        RecruitmentReportResponse response =
                service.getRecruitmentReport(from, to, null, null, null, staff);

        assertEquals(1L, response.totals().views());
        verify(jobViewQueryService).aggregateJobViewsByJob(Set.of(1L), expectedFrom, expectedTo);
        verify(applicationRepository)
                .countCreatedByJobBetween(Set.of(1L), expectedFrom, expectedTo);
        verify(applicationStatusHistoryRepository)
                .countDistinctStageByJobBetween(Set.of(1L), expectedFrom, expectedTo);
    }

    private static UserPrincipal principalWithRole(Long id, String role, Long companyId) {
        return new UserPrincipal(
                id, role.toLowerCase() + "@rikkeijobs.test", role, companyId, false);
    }

    private static Map<String, String> unzipEntries(byte[] bytes) throws Exception {
        Map<String, String> entries = new HashMap<>();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                entries.put(
                        entry.getName(), new String(zis.readAllBytes(), StandardCharsets.UTF_8));
            }
        }
        return entries;
    }
}
