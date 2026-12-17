package com.rikkei.jobs.identity.dto;

import java.time.OffsetDateTime;

/** Public boundary summary of a company HR account exposed by the identity module (Rule 14). */
public record HrAccountSummaryDto(
        Long id,
        Long companyId,
        String email,
        String fullName,
        String role,
        String status,
        boolean mustChangePassword,
        String lockedReason,
        OffsetDateTime lockedAt,
        OffsetDateTime createdAt) {}
