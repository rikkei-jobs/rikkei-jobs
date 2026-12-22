package com.rikkei.jobs.company.service;

import com.rikkei.jobs.company.dto.ReportJobMetadataDto;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.repository.JobViewRepository;
import java.sql.Date;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Rule 14 read-only contract of the company module providing JD metadata and SQL {@code GROUP BY}
 * job-view aggregations for UT-05 recruitment reporting.
 */
@Service
@Transactional(readOnly = true)
public class JobViewQueryService {

    private final JobRepository jobRepository;
    private final JobViewRepository jobViewRepository;

    public JobViewQueryService(JobRepository jobRepository, JobViewRepository jobViewRepository) {
        this.jobRepository = jobRepository;
        this.jobViewRepository = jobViewRepository;
    }

    /** Returns report job metadata scoped by optional {@code companyId} and {@code jobId}. */
    public List<ReportJobMetadataDto> findJobsForReport(Long companyId, Long jobId) {
        return jobRepository.findReportJobs(companyId, jobId);
    }

    /** Returns aggregated view counts keyed by job ID using a single {@code GROUP BY} query. */
    public Map<Long, Long> aggregateJobViewsByJob(
            Set<Long> jobIds, OffsetDateTime fromTs, OffsetDateTime toTs) {
        if (jobIds == null || jobIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : jobViewRepository.countViewsByJobBetween(jobIds, fromTs, toTs)) {
            Long jobId = ((Number) row[0]).longValue();
            long viewCount = ((Number) row[1]).longValue();
            counts.put(jobId, viewCount);
        }
        return counts;
    }

    /**
     * Returns aggregated view counts keyed by calendar day in {@code zoneId} using SQL {@code GROUP
     * BY}.
     */
    public Map<LocalDate, Long> aggregateJobViewsByDay(
            Set<Long> jobIds, OffsetDateTime fromTs, OffsetDateTime toTs, String zoneId) {
        if (jobIds == null || jobIds.isEmpty()) {
            return Map.of();
        }
        Map<LocalDate, Long> counts = new LinkedHashMap<>();
        for (Object[] row :
                jobViewRepository.countViewsByDayBetween(jobIds, fromTs, toTs, zoneId)) {
            LocalDate day = toLocalDate(row[0]);
            long viewCount = ((Number) row[1]).longValue();
            counts.put(day, viewCount);
        }
        return counts;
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
}
