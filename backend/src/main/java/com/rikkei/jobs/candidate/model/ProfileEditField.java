package com.rikkei.jobs.candidate.model;

/**
 * Self-declared fields STAFF may correct during review (HS-06). Mirrors the {@code
 * profile_edits.field} column; anything outside this set (notably verified scores) is rejected.
 */
public enum ProfileEditField {
    HEADLINE,
    SUMMARY,
    SELF_SKILL
}
