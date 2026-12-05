package com.rikkei.jobs.candidate.dto;

import java.time.OffsetDateTime;
import java.util.List;

/** HS-04 CV summary returned by the list and mutation endpoints. */
public record CvResponse(
        Long id,
        String name,
        String targetPosition,
        String template,
        String publicToken,
        String publicPath,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt,
        List<CvSectionResponse> sections) {

    public CvResponse {
        sections = sections == null ? List.of() : List.copyOf(sections);
    }
}
