package com.rikkei.jobs.company.dto;

/**
 * Immutable domain event published when required or preferred skills of a JD change, enabling
 * synchronous cache invalidation in dependent modules (Rule 14).
 */
public record JobSkillsChangedEvent(Long jobId) {}
