package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.recruitment.dto.JobMatchResponse;

/**
 * Shared DN-06 verified-skill match score contract for downstream consumers ({@code DN-03}, {@code
 * DN-04}, {@code AI-01}, {@code DT-01}).
 */
public interface JobMatchPublicService {

    JobMatchResponse getOrComputeMatch(Long jobId, Long userId);
}
