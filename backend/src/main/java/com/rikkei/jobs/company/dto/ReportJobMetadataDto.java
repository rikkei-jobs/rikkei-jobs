package com.rikkei.jobs.company.dto;

/**
 * Lightweight job metadata record exposed across module boundaries for UT-05 recruitment reporting.
 */
public record ReportJobMetadataDto(
        Long id, String title, Long companyId, String companyName, String status) {}
