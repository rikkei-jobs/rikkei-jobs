package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Immutable view of a verified IOC internship batch used by CV export, public page, and badges. */
public record CandidateInternshipView(
        String batchId,
        String batchName,
        String groupName,
        String topicName,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal finalScore) {

    public CandidateInternshipView(
            String batchId,
            String batchName,
            String groupName,
            String topicName,
            LocalDate startDate,
            LocalDate endDate) {
        this(batchId, batchName, groupName, topicName, startDate, endDate, null);
    }
}
