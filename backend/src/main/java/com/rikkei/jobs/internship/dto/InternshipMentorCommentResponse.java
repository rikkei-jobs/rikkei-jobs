package com.rikkei.jobs.internship.dto;

import java.time.OffsetDateTime;

public record InternshipMentorCommentResponse(
        Long mentorId, String overallComment, OffsetDateTime submittedAt) {}
