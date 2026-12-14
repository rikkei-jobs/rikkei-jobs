package com.rikkei.jobs.candidate.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/** HS-02 profile view. LMS-derived fields are returned read-only. */
public record CandidateProfileResponse(
        Long userId,
        String fullName,
        LocalDate dob,
        String gender,
        String phone,
        String email,
        String address,
        String avatarUrl,
        String headline,
        String summary,
        String program,
        String classCode,
        String courseName,
        boolean publicProfile,
        OffsetDateTime updatedAt) {}
