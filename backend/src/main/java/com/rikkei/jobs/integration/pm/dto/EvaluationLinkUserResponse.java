package com.rikkei.jobs.integration.pm.dto;

public record EvaluationLinkUserResponse(
        Long id,
        String email,
        String fullName,
        String role,
        Long companyId,
        String status,
        boolean mustChangePassword) {}
