package com.rikkei.jobs.candidate.dto.response;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;

/** Structured JSON rule describing eligibility criteria for a badge (DG-03). */
@JsonIgnoreProperties(ignoreUnknown = true)
public record BadgeRuleDto(
        String type,
        String skillCode,
        BigDecimal minScore,
        Integer minSources,
        String sourceCodePrefix) {}
