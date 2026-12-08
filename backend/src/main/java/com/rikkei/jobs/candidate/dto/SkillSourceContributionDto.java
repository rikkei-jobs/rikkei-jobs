package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;

public record SkillSourceContributionDto(
    String source,
    BigDecimal score,
    BigDecimal weight,
    BigDecimal contribution
) {}
