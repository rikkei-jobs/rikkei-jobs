package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** One evidence behind a skill: where it came from, its score and when it was recorded. */
public record EvidenceDto(
        @Schema(description = "ID bằng chứng (dùng cho báo dữ liệu sai NT-12)", example = "42")
                Long id,
        String source,
        String title,
        BigDecimal score,
        OffsetDateTime recordedAt,
        boolean verified) {}
