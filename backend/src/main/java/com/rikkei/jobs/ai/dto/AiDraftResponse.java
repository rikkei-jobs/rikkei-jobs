package com.rikkei.jobs.ai.dto;

import java.time.OffsetDateTime;
import java.util.List;

/** One AI draft returned to the compare dialog and the history list. */
public record AiDraftResponse(
        Long id,
        Long cvId,
        String section,
        Long projectId,
        Long targetJobId,
        String output,
        List<AiDraftWarning> warnings,
        String status,
        OffsetDateTime createdAt,
        String currentText) {

    public AiDraftResponse {
        warnings = warnings == null ? List.of() : List.copyOf(warnings);
    }
}
