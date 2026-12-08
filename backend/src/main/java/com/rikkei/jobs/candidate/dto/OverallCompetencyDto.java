package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;

public record OverallCompetencyDto(
    BigDecimal score,
    String level
) {}
