package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.ReportJobMetadataDto;
import com.rikkei.jobs.company.dto.response.CompanyPublicSummaryDto;
import com.rikkei.jobs.company.service.CompanyService;
import com.rikkei.jobs.company.service.JobViewQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.RecruitmentFunnelStepDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportCompanyOptionDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportCompanyRowDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportDayRowDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportJobOptionDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportJobRowDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportResponse;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportTotalsDto;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.service.RecruitmentReportService;
import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UT-05 recruitment analytics service aggregating job views, application submissions, and status
 * transitions via SQL {@code GROUP BY} queries while enforcing strict HR vs STAFF scoping.
 */
@Service
@Transactional(readOnly = true)
public class RecruitmentReportServiceImpl implements RecruitmentReportService {

    private static final String REPORT_ZONE_ID = "Asia/Ho_Chi_Minh";
    private static final ZoneId REPORT_ZONE = ZoneId.of(REPORT_ZONE_ID);
    private static final int DEFAULT_RANGE_DAYS = 30;
    private static final int MAX_RANGE_DAYS = 366;
    private static final int MAX_COURSE_NAME_LENGTH = 120;

    private final ApplicationRepository applicationRepository;
    private final ApplicationStatusHistoryRepository applicationStatusHistoryRepository;
    private final JobViewQueryService jobViewQueryService;
    private final CompanyService companyService;
    private final CandidatePublicService candidatePublicService;
    private final RecruitmentReportExcelExporter excelExporter;
    private final Clock clock;

    public RecruitmentReportServiceImpl(
            ApplicationRepository applicationRepository,
            ApplicationStatusHistoryRepository applicationStatusHistoryRepository,
            JobViewQueryService jobViewQueryService,
            CompanyService companyService,
            CandidatePublicService candidatePublicService,
            RecruitmentReportExcelExporter excelExporter,
            Clock clock) {
        this.applicationRepository = applicationRepository;
        this.applicationStatusHistoryRepository = applicationStatusHistoryRepository;
        this.jobViewQueryService = jobViewQueryService;
        this.companyService = companyService;
        this.candidatePublicService = candidatePublicService;
        this.excelExporter = excelExporter;
        this.clock = clock;
    }

    @Override
    public RecruitmentReportResponse getRecruitmentReport(
            LocalDate from,
            LocalDate to,
            Long companyId,
            Long jobId,
            String courseName,
            UserPrincipal principal) {
        if (principal == null) {
            throw new ResourceNotFoundException("Không tìm thấy thông tin tài khoản đăng nhập.");
        }

        boolean isStaff = "STAFF".equalsIgnoreCase(principal.getRoleName());
        Long effectiveCompanyId;
        if (isStaff) {
            if (companyId != null && companyId <= 0) {
                throw new ValidationException("ID doanh nghiệp phải là số nguyên dương.");
            }
            effectiveCompanyId = companyId;
        } else {
            // HR is strictly pinned to their own company; ignore any caller-supplied companyId.
            effectiveCompanyId = principal.getCompanyId();
            if (effectiveCompanyId == null || effectiveCompanyId <= 0) {
                throw new ResourceNotFoundException("Tài khoản HR chưa được gán doanh nghiệp.");
            }
        }

        if (jobId != null && jobId <= 0) {
            throw new ValidationException("ID tin tuyển dụng phải là số nguyên dương.");
        }
        String normalizedCourse = validateAndNormalizeCourseName(courseName);

        LocalDate today = LocalDate.now(clock.withZone(REPORT_ZONE));
        LocalDate resolvedTo = to != null ? to : today;
        LocalDate resolvedFrom = from != null ? from : resolvedTo.minusDays(DEFAULT_RANGE_DAYS - 1);

        if (resolvedFrom.isAfter(resolvedTo)) {
            throw new ValidationException("Ngày bắt đầu không được lớn hơn ngày kết thúc báo cáo.");
        }
        long inclusiveDays = ChronoUnit.DAYS.between(resolvedFrom, resolvedTo) + 1;
        if (inclusiveDays > MAX_RANGE_DAYS) {
            throw new ValidationException(
                    "Khoảng thời gian báo cáo tối đa " + MAX_RANGE_DAYS + " ngày.");
        }

        String effectiveCourse = isStaff ? normalizedCourse : null;
        List<ReportJobMetadataDto> optionJobs =
                jobViewQueryService.findJobsForReport(effectiveCompanyId, null);
        List<ReportJobMetadataDto> scopedJobs =
                jobId == null
                        ? optionJobs
                        : optionJobs.stream().filter(j -> jobId.equals(j.id())).toList();

        // Build company name map combining authoritative CompanyService records and job snapshots.
        List<ReportJobMetadataDto> allVisibleJobsForCompanyNames =
                isStaff ? jobViewQueryService.findJobsForReport(null, null) : optionJobs;
        Map<Long, String> resolvedCompanyNames = resolveCompanyNames(allVisibleJobsForCompanyNames);

        List<RecruitmentReportCompanyOptionDto> availableCompanies =
                buildCompanyOptions(allVisibleJobsForCompanyNames, resolvedCompanyNames);
        List<RecruitmentReportJobOptionDto> availableJobs =
                optionJobs.stream()
                        .map(
                                job ->
                                        new RecruitmentReportJobOptionDto(
                                                job.id(),
                                                job.title(),
                                                job.companyId(),
                                                companyDisplayName(
                                                        job.companyId(),
                                                        job.companyName(),
                                                        resolvedCompanyNames)))
                        .toList();
        List<String> availableCourses =
                isStaff ? candidatePublicService.findDistinctCourseNames() : List.of();

        // Use half-open [fromTs, toTs) with strict '< :toTs' so sub-microsecond rounding in
        // PostgreSQL TIMESTAMPTZ never pulls 00:00:00 of (to + 1) into the current day range.
        OffsetDateTime fromTs = resolvedFrom.atStartOfDay(REPORT_ZONE).toOffsetDateTime();
        OffsetDateTime toTs = resolvedTo.plusDays(1).atStartOfDay(REPORT_ZONE).toOffsetDateTime();

        Set<Long> scopedJobIds =
                scopedJobs.stream().map(ReportJobMetadataDto::id).collect(Collectors.toSet());

        if (scopedJobIds.isEmpty()) {
            return buildEmptyReport(
                    resolvedFrom, resolvedTo, availableJobs, availableCompanies, availableCourses);
        }

        boolean filterByCourseUsers = effectiveCourse != null;
        Set<Long> matchingCourseUserIds =
                filterByCourseUsers
                        ? candidatePublicService.findUserIdsByCourseName(effectiveCourse)
                        : Set.of();

        Map<Long, Long> viewsByJob =
                jobViewQueryService.aggregateJobViewsByJob(scopedJobIds, fromTs, toTs);
        Map<LocalDate, Long> viewsByDay =
                jobViewQueryService.aggregateJobViewsByDay(
                        scopedJobIds, fromTs, toTs, REPORT_ZONE_ID);

        Map<Long, Long> appliedByJob = new HashMap<>();
        Map<Long, Long> interviewByJob = new HashMap<>();
        Map<Long, Long> offerByJob = new HashMap<>();
        Map<Long, Long> hiredByJob = new HashMap<>();

        Map<LocalDate, Long> appliedByDay = new LinkedHashMap<>();
        Map<LocalDate, Long> interviewByDay = new LinkedHashMap<>();
        Map<LocalDate, Long> offerByDay = new LinkedHashMap<>();
        Map<LocalDate, Long> hiredByDay = new LinkedHashMap<>();

        if (!filterByCourseUsers || !matchingCourseUserIds.isEmpty()) {
            List<Object[]> appliedJobRows =
                    filterByCourseUsers
                            ? applicationRepository.countCreatedByJobAndUsersBetween(
                                    scopedJobIds, matchingCourseUserIds, fromTs, toTs)
                            : applicationRepository.countCreatedByJobBetween(
                                    scopedJobIds, fromTs, toTs);
            for (Object[] row : appliedJobRows) {
                appliedByJob.put(toLong(row[0]), toLong(row[1]));
            }

            List<Object[]> stageJobRows =
                    filterByCourseUsers
                            ? applicationStatusHistoryRepository
                                    .countDistinctStageByJobAndUsersBetween(
                                            scopedJobIds, matchingCourseUserIds, fromTs, toTs)
                            : applicationStatusHistoryRepository.countDistinctStageByJobBetween(
                                    scopedJobIds, fromTs, toTs);
            for (Object[] row : stageJobRows) {
                long rowJobId = toLong(row[0]);
                String stage = String.valueOf(row[1]);
                long count = toLong(row[2]);
                switch (stage) {
                    case "INTERVIEW" -> interviewByJob.merge(rowJobId, count, Long::sum);
                    case "OFFER" -> offerByJob.merge(rowJobId, count, Long::sum);
                    case "HIRED" -> hiredByJob.merge(rowJobId, count, Long::sum);
                    default -> {
                        // Other lifecycle transitions excluded from report funnel stages.
                    }
                }
            }

            List<Object[]> appliedDayRows =
                    filterByCourseUsers
                            ? applicationRepository.countCreatedByDayAndUsersBetween(
                                    scopedJobIds,
                                    matchingCourseUserIds,
                                    fromTs,
                                    toTs,
                                    REPORT_ZONE_ID)
                            : applicationRepository.countCreatedByDayBetween(
                                    scopedJobIds, fromTs, toTs, REPORT_ZONE_ID);
            for (Object[] row : appliedDayRows) {
                appliedByDay.put(toLocalDate(row[0]), toLong(row[1]));
            }

            List<Object[]> stageDayRows =
                    filterByCourseUsers
                            ? applicationStatusHistoryRepository
                                    .countDistinctStageByDayAndUsersBetween(
                                            scopedJobIds,
                                            matchingCourseUserIds,
                                            fromTs,
                                            toTs,
                                            REPORT_ZONE_ID)
                            : applicationStatusHistoryRepository.countDistinctStageByDayBetween(
                                    scopedJobIds, fromTs, toTs, REPORT_ZONE_ID);
            for (Object[] row : stageDayRows) {
                LocalDate day = toLocalDate(row[0]);
                String stage = String.valueOf(row[1]);
                long count = toLong(row[2]);
                switch (stage) {
                    case "INTERVIEW" -> interviewByDay.merge(day, count, Long::sum);
                    case "OFFER" -> offerByDay.merge(day, count, Long::sum);
                    case "HIRED" -> hiredByDay.merge(day, count, Long::sum);
                    default -> {
                        // Other lifecycle transitions excluded from report daily series.
                    }
                }
            }
        }

        List<RecruitmentReportJobRowDto> byJob = new ArrayList<>();
        Map<Long, CompanyAccumulator> companyAccumulators = new LinkedHashMap<>();

        long totalViews = 0L;
        long totalApplied = 0L;
        long totalInterview = 0L;
        long totalOffer = 0L;
        long totalHired = 0L;

        for (ReportJobMetadataDto job : scopedJobs) {
            long views = viewsByJob.getOrDefault(job.id(), 0L);
            long applied = appliedByJob.getOrDefault(job.id(), 0L);
            long interview = interviewByJob.getOrDefault(job.id(), 0L);
            long offer = offerByJob.getOrDefault(job.id(), 0L);
            long hired = hiredByJob.getOrDefault(job.id(), 0L);

            totalViews += views;
            totalApplied += applied;
            totalInterview += interview;
            totalOffer += offer;
            totalHired += hired;

            String companyDisplay =
                    companyDisplayName(job.companyId(), job.companyName(), resolvedCompanyNames);

            if (views > 0 || applied > 0 || interview > 0 || offer > 0 || hired > 0) {
                byJob.add(
                        new RecruitmentReportJobRowDto(
                                job.id(),
                                job.title(),
                                job.companyId(),
                                companyDisplay,
                                job.status(),
                                views,
                                applied,
                                interview,
                                offer,
                                hired,
                                computeRate(applied, views),
                                computeRate(hired, applied)));

                if (job.companyId() != null) {
                    CompanyAccumulator acc =
                            companyAccumulators.computeIfAbsent(
                                    job.companyId(),
                                    id -> new CompanyAccumulator(id, companyDisplay));
                    acc.views += views;
                    acc.applied += applied;
                    acc.interview += interview;
                    acc.offer += offer;
                    acc.hired += hired;
                }
            }
        }

        byJob.sort(
                Comparator.comparingLong(RecruitmentReportJobRowDto::views)
                        .reversed()
                        .thenComparing(
                                Comparator.comparingLong(RecruitmentReportJobRowDto::applied)
                                        .reversed())
                        .thenComparingLong(RecruitmentReportJobRowDto::jobId));

        List<RecruitmentReportCompanyRowDto> byCompany =
                companyAccumulators.values().stream()
                        .map(
                                acc ->
                                        new RecruitmentReportCompanyRowDto(
                                                acc.companyId,
                                                acc.companyName,
                                                acc.views,
                                                acc.applied,
                                                acc.interview,
                                                acc.offer,
                                                acc.hired,
                                                computeRate(acc.applied, acc.views),
                                                computeRate(acc.hired, acc.applied)))
                        .sorted(
                                Comparator.comparingLong(RecruitmentReportCompanyRowDto::views)
                                        .reversed()
                                        .thenComparing(
                                                Comparator.comparingLong(
                                                                RecruitmentReportCompanyRowDto
                                                                        ::applied)
                                                        .reversed())
                                        .thenComparingLong(
                                                RecruitmentReportCompanyRowDto::companyId))
                        .toList();

        RecruitmentReportTotalsDto totals =
                buildTotals(totalViews, totalApplied, totalInterview, totalOffer, totalHired);
        List<RecruitmentFunnelStepDto> funnel =
                buildFunnel(totalViews, totalApplied, totalInterview, totalOffer, totalHired);
        List<RecruitmentReportDayRowDto> byDay =
                buildByDay(
                        resolvedFrom,
                        resolvedTo,
                        viewsByDay,
                        appliedByDay,
                        interviewByDay,
                        offerByDay,
                        hiredByDay);

        return new RecruitmentReportResponse(
                resolvedFrom,
                resolvedTo,
                totals,
                funnel,
                byJob,
                byCompany,
                byDay,
                availableJobs,
                availableCompanies,
                availableCourses);
    }

    @Override
    public ExcelExportPayload exportRecruitmentReport(
            LocalDate from,
            LocalDate to,
            Long companyId,
            Long jobId,
            String courseName,
            UserPrincipal principal) {
        RecruitmentReportResponse report =
                getRecruitmentReport(from, to, companyId, jobId, courseName, principal);
        byte[] bytes = excelExporter.exportWorkbook(report);
        String filename =
                String.format("bao-cao-tuyen-dung-%s-den-%s.xlsx", report.from(), report.to());
        return new ExcelExportPayload(bytes, filename);
    }

    private RecruitmentReportResponse buildEmptyReport(
            LocalDate from,
            LocalDate to,
            List<RecruitmentReportJobOptionDto> availableJobs,
            List<RecruitmentReportCompanyOptionDto> availableCompanies,
            List<String> availableCourses) {
        return new RecruitmentReportResponse(
                from,
                to,
                buildTotals(0L, 0L, 0L, 0L, 0L),
                buildFunnel(0L, 0L, 0L, 0L, 0L),
                List.of(),
                List.of(),
                buildByDay(from, to, Map.of(), Map.of(), Map.of(), Map.of(), Map.of()),
                availableJobs,
                availableCompanies,
                availableCourses);
    }

    private Map<Long, String> resolveCompanyNames(List<ReportJobMetadataDto> jobs) {
        Set<Long> companyIds =
                jobs.stream()
                        .map(ReportJobMetadataDto::companyId)
                        .filter(id -> id != null && id > 0)
                        .collect(Collectors.toSet());
        if (companyIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, String> names = new LinkedHashMap<>();
        Map<Long, CompanyPublicSummaryDto> summaries =
                companyService.findCompanySummariesByIds(companyIds);
        for (Map.Entry<Long, CompanyPublicSummaryDto> entry : summaries.entrySet()) {
            if (entry.getValue() != null && entry.getValue().name() != null) {
                names.put(entry.getKey(), entry.getValue().name());
            }
        }
        for (ReportJobMetadataDto job : jobs) {
            if (job.companyId() != null
                    && !names.containsKey(job.companyId())
                    && job.companyName() != null
                    && !job.companyName().isBlank()) {
                names.put(job.companyId(), job.companyName().trim());
            }
        }
        return names;
    }

    private static List<RecruitmentReportCompanyOptionDto> buildCompanyOptions(
            List<ReportJobMetadataDto> jobs, Map<Long, String> companyNames) {
        Map<Long, String> ordered = new LinkedHashMap<>();
        for (ReportJobMetadataDto job : jobs) {
            if (job.companyId() != null && !ordered.containsKey(job.companyId())) {
                ordered.put(
                        job.companyId(),
                        companyDisplayName(job.companyId(), job.companyName(), companyNames));
            }
        }
        return ordered.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(
                        entry ->
                                new RecruitmentReportCompanyOptionDto(
                                        entry.getKey(), entry.getValue()))
                .toList();
    }

    private static String companyDisplayName(
            Long companyId, String fallbackName, Map<Long, String> companyNames) {
        if (companyId != null && companyNames.containsKey(companyId)) {
            return companyNames.get(companyId);
        }
        if (fallbackName != null && !fallbackName.isBlank()) {
            return fallbackName.trim();
        }
        return companyId != null ? "Doanh nghiệp #" + companyId : "Không xác định";
    }

    private static RecruitmentReportTotalsDto buildTotals(
            long views, long applied, long interview, long offer, long hired) {
        return new RecruitmentReportTotalsDto(
                views,
                applied,
                interview,
                offer,
                hired,
                computeRate(applied, views),
                computeRate(interview, applied),
                computeRate(offer, interview),
                computeRate(hired, offer),
                computeRate(hired, views));
    }

    private static List<RecruitmentFunnelStepDto> buildFunnel(
            long views, long applied, long interview, long offer, long hired) {
        return List.of(
                new RecruitmentFunnelStepDto(
                        "VIEWS", "Lượt xem JD", views, views > 0 ? 100.0 : 0.0),
                new RecruitmentFunnelStepDto(
                        "APPLIED", "Ứng tuyển", applied, computeRate(applied, views)),
                new RecruitmentFunnelStepDto(
                        "INTERVIEW", "Phỏng vấn", interview, computeRate(interview, applied)),
                new RecruitmentFunnelStepDto(
                        "OFFER", "Offer", offer, computeRate(offer, interview)),
                new RecruitmentFunnelStepDto(
                        "HIRED", "Nhận việc", hired, computeRate(hired, offer)));
    }

    private static List<RecruitmentReportDayRowDto> buildByDay(
            LocalDate from,
            LocalDate to,
            Map<LocalDate, Long> viewsByDay,
            Map<LocalDate, Long> appliedByDay,
            Map<LocalDate, Long> interviewByDay,
            Map<LocalDate, Long> offerByDay,
            Map<LocalDate, Long> hiredByDay) {
        List<RecruitmentReportDayRowDto> rows = new ArrayList<>();
        for (LocalDate day = from; !day.isAfter(to); day = day.plusDays(1)) {
            rows.add(
                    new RecruitmentReportDayRowDto(
                            day,
                            viewsByDay.getOrDefault(day, 0L),
                            appliedByDay.getOrDefault(day, 0L),
                            interviewByDay.getOrDefault(day, 0L),
                            offerByDay.getOrDefault(day, 0L),
                            hiredByDay.getOrDefault(day, 0L)));
        }
        return rows;
    }

    private static double computeRate(long numerator, long denominator) {
        if (denominator <= 0L || numerator <= 0L) {
            return 0.0;
        }
        return Math.round((numerator * 10000.0) / denominator) / 100.0;
    }

    private static long toLong(Object value) {
        if (value instanceof Number number) {
            return number.longValue();
        }
        return Long.parseLong(String.valueOf(value));
    }

    private static LocalDate toLocalDate(Object value) {
        if (value instanceof LocalDate localDate) {
            return localDate;
        }
        if (value instanceof Date sqlDate) {
            return sqlDate.toLocalDate();
        }
        return LocalDate.parse(String.valueOf(value));
    }

    private static String validateAndNormalizeCourseName(String courseName) {
        if (courseName == null) {
            return null;
        }
        for (int i = 0; i < courseName.length(); i++) {
            char ch = courseName.charAt(i);
            if (Character.isISOControl(ch)
                    || (Character.isWhitespace(ch) && ch != ' ')
                    || Character.getType(ch) == Character.FORMAT
                    || Character.getType(ch) == Character.LINE_SEPARATOR
                    || Character.getType(ch) == Character.PARAGRAPH_SEPARATOR) {
                throw new ValidationException("Tên khóa học chứa ký tự điều khiển không hợp lệ.");
            }
        }
        String trimmed = courseName.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_COURSE_NAME_LENGTH) {
            throw new ValidationException(
                    "Tên khóa học không được vượt quá " + MAX_COURSE_NAME_LENGTH + " ký tự.");
        }
        return trimmed;
    }

    private static final class CompanyAccumulator {
        private final Long companyId;
        private final String companyName;
        private long views;
        private long applied;
        private long interview;
        private long offer;
        private long hired;

        private CompanyAccumulator(Long companyId, String companyName) {
            this.companyId = companyId;
            this.companyName = companyName;
        }
    }
}
