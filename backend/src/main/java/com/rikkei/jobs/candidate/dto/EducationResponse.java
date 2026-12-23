package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Education entry returned by the HS-02 profile API. */
public record EducationResponse(
        Long id,
        String school,
        String major,
        LocalDate fromDate,
        LocalDate toDate,
        BigDecimal gpa,
        String note) {}
