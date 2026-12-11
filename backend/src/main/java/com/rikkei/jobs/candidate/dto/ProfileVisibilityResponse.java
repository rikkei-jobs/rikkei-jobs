package com.rikkei.jobs.candidate.dto;

/** HS-05 publication state shown in the candidate's "Công khai hồ sơ" block. */
public record ProfileVisibilityResponse(
        String visibility,
        boolean publicProfile,
        boolean visibleToRecruiters,
        String lastRejectionReason,
        java.time.OffsetDateTime consentAt,
        java.time.OffsetDateTime consentWithdrawnAt) {}
