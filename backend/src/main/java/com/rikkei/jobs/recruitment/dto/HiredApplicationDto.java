package com.rikkei.jobs.recruitment.dto;

/**
 * Immutable hired application summary exposed by the recruitment module for internship placement
 * matching (Rule 14).
 */
public record HiredApplicationDto(Long applicationId, Long jobId, Long userId) {}
