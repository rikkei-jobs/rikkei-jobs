package com.rikkei.jobs.internship.dto;

import com.rikkei.jobs.internship.model.InternshipPlacementStatus;
import java.time.OffsetDateTime;

public record InternshipPlacementResponse(
        Long id,
        Long jobId,
        Long userId,
        Long applicationId,
        String batchId,
        InternshipPlacementStatus status,
        Long placedBy,
        OffsetDateTime placedAt) {}
