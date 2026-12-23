package com.rikkei.jobs.company.dto;

import java.time.OffsetDateTime;

/** One row of the staff JD moderation queue (DN-07). */
public record StaffJobItemDto(
        Long id,
        String title,
        Long companyId,
        String companyName,
        String type,
        String level,
        String city,
        OffsetDateTime deadline,
        String status,
        OffsetDateTime submittedAt,
        OffsetDateTime reviewedAt,
        String rejectionReason) {}
