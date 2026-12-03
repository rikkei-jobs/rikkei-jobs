package com.rikkei.jobs.company.service;

import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Public read contract of the company module exposed to the recruitment module (Rule 14 boundary).
 */
@Service
@Transactional(readOnly = true)
public class JobRecruitmentQueryService {

    private final JobRepository jobRepository;
    private final CompanyRepository companyRepository;

    public JobRecruitmentQueryService(
            JobRepository jobRepository, CompanyRepository companyRepository) {
        this.jobRepository = jobRepository;
        this.companyRepository = companyRepository;
    }

    public JobRecruitmentInfoDto getJobById(Long jobId) {
        Job job =
                jobRepository
                        .findById(jobId)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy tin tuyển dụng với ID: " + jobId));
        return toDto(job);
    }

    public Optional<JobRecruitmentInfoDto> findJobById(Long jobId) {
        return jobRepository.findById(jobId).map(this::toDto);
    }

    public Map<Long, JobRecruitmentInfoDto> getJobsByIds(Collection<Long> jobIds) {
        if (jobIds == null || jobIds.isEmpty()) {
            return Collections.emptyMap();
        }
        return jobRepository.findAllById(jobIds).stream()
                .map(this::toDto)
                .collect(Collectors.toMap(JobRecruitmentInfoDto::id, Function.identity()));
    }

    public List<Long> getJobIdsByCompanyId(Long companyId) {
        if (companyId == null) {
            return List.of();
        }
        return jobRepository.findIdsByCompanyId(companyId);
    }

    public Map<Long, String> getCompanyNamesByIds(Collection<Long> companyIds) {
        if (companyIds == null || companyIds.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<Long, String> result = new HashMap<>();
        for (Company company : companyRepository.findAllById(companyIds)) {
            result.put(company.getId(), company.getName());
        }
        return result;
    }

    private JobRecruitmentInfoDto toDto(Job job) {
        return new JobRecruitmentInfoDto(
                job.getId(),
                job.getTitle(),
                job.getCompanyId(),
                job.getCompanyName(),
                job.getLocation(),
                job.getSalaryRange(),
                job.getStatus(),
                job.getDeadline());
    }
}
