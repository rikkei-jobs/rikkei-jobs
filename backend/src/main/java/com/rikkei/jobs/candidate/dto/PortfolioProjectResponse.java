package com.rikkei.jobs.candidate.dto;

import java.time.LocalDate;
import java.util.List;

/** Portfolio project returned by the HS-03 API. */
public record PortfolioProjectResponse(
        Long id,
        String source,
        Long internshipId,
        String name,
        String role,
        String description,
        String techStack,
        String repoUrl,
        String demoUrl,
        LocalDate startDate,
        LocalDate endDate,
        boolean visible,
        int sortOrder,
        boolean verified,
        boolean editable,
        boolean deletable,
        List<PortfolioMediaResponse> media) {

    public PortfolioProjectResponse {
        media = media == null ? List.of() : List.copyOf(media);
    }
}
