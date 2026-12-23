package com.rikkei.jobs.candidate.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * HS-06 staff preview: exactly what a recruiter sees once the profile is approved. Email and phone
 * are always masked (UT-03 contact-hiding rule, applied here until UT-03 lands); address is private
 * contact detail and is omitted entirely.
 */
public record StaffProfilePreviewResponse(
        Long userId,
        String fullName,
        LocalDate dob,
        String gender,
        String headline,
        String summary,
        String program,
        String classCode,
        String courseName,
        String avatarUrl,
        String visibility,
        boolean visibleToRecruiters,
        OffsetDateTime submittedAt,
        long rejectedTimes,
        List<SkillProfileItemDto> skills,
        List<EducationResponse> educations,
        List<CertificateResponse> certificates,
        List<ProfileEditResponse> edits) {}
