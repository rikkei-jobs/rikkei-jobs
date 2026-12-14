package com.rikkei.jobs.recruitment.dto;

import java.time.OffsetDateTime;

/** Immutable public DTO representing an interview round assigned to a mentor (Rule 14). */
public record MentorInterviewRoundDto(
        Long roundId,
        Long candidateUserId,
        Integer roundNo,
        String roundName,
        OffsetDateTime scheduledAt) {}
