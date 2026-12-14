package com.rikkei.jobs.candidate.dto;

/**
 * Immutable domain event published when a candidate selects or switches their DT-01 target (Rule
 * 14).
 */
public record CandidateTargetChangedEvent(Long userId, String targetType, Long targetId) {}
