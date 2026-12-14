package com.rikkei.jobs.candidate.dto;

/** Immutable lookup key for a candidate target ({@code POSITION} or {@code JOB}). */
public record TargetKey(String targetType, Long targetId) {}
