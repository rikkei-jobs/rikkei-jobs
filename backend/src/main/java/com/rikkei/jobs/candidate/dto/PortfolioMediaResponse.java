package com.rikkei.jobs.candidate.dto;

/** One portfolio attachment. */
public record PortfolioMediaResponse(
        Long id, String type, String url, String caption, int sortOrder) {}
