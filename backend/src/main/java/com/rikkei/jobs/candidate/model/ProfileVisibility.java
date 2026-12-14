package com.rikkei.jobs.candidate.model;

/**
 * Review gate of a candidate profile (HS-05). Independent from {@code is_public}, which records the
 * candidate's own intent: a recruiter sees a profile only when both are satisfied.
 */
public enum ProfileVisibility {
    PRIVATE,
    PENDING,
    PUBLIC,
    REJECTED
}
