package com.rikkei.jobs.internship.dto;

import java.time.OffsetDateTime;

public record InternshipDemandResponse(
        Long jobId,
        String title,
        Long companyId,
        String companyName,
        String preferredBatch,
        Integer durationWeeks,
        OffsetDateTime deadline,
        long hiredWaitingPlacement) {}
