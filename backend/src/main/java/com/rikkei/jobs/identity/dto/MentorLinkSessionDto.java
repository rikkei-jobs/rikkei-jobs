package com.rikkei.jobs.identity.dto;

public record MentorLinkSessionDto(
        String accessToken,
        Long userId,
        String email,
        String fullName,
        String role,
        Long companyId,
        String status,
        boolean mustChangePassword) {}
