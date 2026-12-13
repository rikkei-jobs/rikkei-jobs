package com.rikkei.jobs.internship.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public record CompanyInternResponse(
        Long placementId,
        Long userId,
        String fullName,
        String email,
        Long jobId,
        String jobTitle,
        String batchId,
        String batchName,
        String mentorEmail,
        String groupName,
        String topicName,
        LocalDate startDate,
        LocalDate endDate,
        long acceptedTaskCount,
        BigDecimal progressScore,
        BigDecimal finalScore,
        OffsetDateTime placedAt) {}
