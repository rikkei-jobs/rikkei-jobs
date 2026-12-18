package com.rikkei.jobs.company.dto.response;

/**
 * Minimal read-only company summary shared across module boundaries (Rule 14) for displaying
 * company names/cities in candidate and staff logs without exposing full company entities.
 */
public record CompanyPublicSummaryDto(Long id, String name, String city) {}
