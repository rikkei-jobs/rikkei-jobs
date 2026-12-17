package com.rikkei.jobs.company.dto;

import java.time.OffsetDateTime;

/**
 * Company-owned job summary exposed across module boundaries for HR sourcing and invites (DN-03).
 */
public record OwnedJobSummaryDto(
        Long id,
        Long companyId,
        String companyName,
        String title,
        String status,
        OffsetDateTime deadline,
        boolean companyLocked) {}
