package com.rikkei.jobs.candidate.dto;

import java.time.OffsetDateTime;

/** One staff correction (HS-06) shown in the preview audit trail. */
public record ProfileEditResponse(
        Long id,
        String field,
        String oldValue,
        String newValue,
        String reason,
        Long staffId,
        String staffName,
        OffsetDateTime createdAt) {}
