package com.rikkei.jobs.company.dto;

import java.time.OffsetDateTime;

/** One entry of a company's staff action history (DN-07). */
public record CompanyActionDto(
        Long id,
        String action,
        Long targetId,
        String targetTitle,
        String reason,
        Long staffId,
        String staffName,
        OffsetDateTime createdAt) {}
