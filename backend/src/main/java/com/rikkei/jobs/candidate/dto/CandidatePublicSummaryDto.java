package com.rikkei.jobs.candidate.dto;

/**
 * Contact-free summary of a candidate profile shared across module boundaries (Rule 14 & UT-03).
 * Never carries email, phone, or home address.
 */
public record CandidatePublicSummaryDto(
        Long userId,
        String fullName,
        String headline,
        String summary,
        String program,
        String classCode,
        String courseName,
        String avatarUrl,
        boolean visibleToRecruiters) {}
