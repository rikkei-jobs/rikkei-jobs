package com.rikkei.jobs.candidate.dto;

import java.time.LocalDate;

/** Immutable view of a verified IOC internship batch used by CV export and the public page. */
public record CandidateInternshipView(
        String batchId,
        String batchName,
        String groupName,
        String topicName,
        LocalDate startDate,
        LocalDate endDate) {}
