package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.company.dto.JobMatchBreakdownDto;
import com.rikkei.jobs.company.service.JobMatchPort;
import com.rikkei.jobs.recruitment.dto.JobMatchResponse;
import com.rikkei.jobs.recruitment.dto.JobMatchSkillItemDto;
import java.util.List;
import org.springframework.stereotype.Component;

/** Serves the job listing and detail (DN-04) with cached DN-06 scores. */
@Component
public class CompanyJobMatchAdapter implements JobMatchPort {

    private final JobMatchPublicService jobMatchPublicService;

    public CompanyJobMatchAdapter(JobMatchPublicService jobMatchPublicService) {
        this.jobMatchPublicService = jobMatchPublicService;
    }

    @Override
    public JobMatchBreakdownDto match(Long jobId, Long candidateId) {
        JobMatchResponse match = jobMatchPublicService.getOrComputeMatch(jobId, candidateId);
        return new JobMatchBreakdownDto(
                match.score(),
                match.belowMinimum(),
                toItems(match.met()),
                toItems(match.missing()));
    }

    private static List<JobMatchBreakdownDto.Item> toItems(List<JobMatchSkillItemDto> items) {
        return items.stream()
                .map(
                        item ->
                                new JobMatchBreakdownDto.Item(
                                        item.skill(),
                                        item.skillCode(),
                                        item.required(),
                                        item.minScore(),
                                        item.candidateScore(),
                                        item.gap()))
                .toList();
    }
}
