package com.rikkei.jobs.company.dto;

import java.time.OffsetDateTime;

/**
 * Public read-only projection of a job description for the recruitment module (Rule 14 boundary).
 */
public record JobRecruitmentInfoDto(
        Long id,
        String title,
        Long companyId,
        String companyName,
        String location,
        String salaryRange,
        String status,
        OffsetDateTime deadline) {}
