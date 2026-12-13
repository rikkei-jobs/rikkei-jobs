package com.rikkei.jobs.internship.dto;

public record CompanyInternshipDetailResponse(
        Long placementId,
        Long jobId,
        String jobTitle,
        String batchId,
        InternshipDetailResponse internship) {}
