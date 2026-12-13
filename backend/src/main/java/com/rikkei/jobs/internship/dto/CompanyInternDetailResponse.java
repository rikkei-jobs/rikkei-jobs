package com.rikkei.jobs.internship.dto;

import java.util.List;

public record CompanyInternDetailResponse(
        Long userId,
        String fullName,
        String email,
        List<CompanyInternshipDetailResponse> internships) {

    public CompanyInternDetailResponse {
        internships = internships == null ? List.of() : List.copyOf(internships);
    }
}
