package com.rikkei.jobs.company.dto;

import java.util.List;

/** Raw, not yet validated filters of the job listing (DN-04). */
public record PublicJobFilter(
        String q,
        String location,
        List<String> skillCodes,
        List<Integer> skillIds,
        String position,
        String level,
        String type) {}
