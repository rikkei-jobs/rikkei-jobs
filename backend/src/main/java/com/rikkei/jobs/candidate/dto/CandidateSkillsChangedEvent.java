package com.rikkei.jobs.candidate.dto;

/**
 * Immutable domain event published when a candidate's verified skill scores change (sync,
 * evaluation recompute, or manual admin adjustment), enabling synchronous cache invalidation (Rule
 * 14).
 */
public record CandidateSkillsChangedEvent(Long userId) {}
