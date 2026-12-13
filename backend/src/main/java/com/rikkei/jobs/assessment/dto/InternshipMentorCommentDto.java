package com.rikkei.jobs.assessment.dto;

import java.time.OffsetDateTime;

public record InternshipMentorCommentDto(
        Long mentorId, String overallComment, OffsetDateTime submittedAt) {}
