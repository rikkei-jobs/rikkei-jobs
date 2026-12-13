package com.rikkei.jobs.internship.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public record InternshipDetailResponse(
        Long id,
        String batchId,
        String batchName,
        String groupName,
        String topicName,
        String mentorEmail,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal finalScore,
        OffsetDateTime syncedAt,
        long acceptedTaskCount,
        BigDecimal averageAcceptedScore,
        List<InternshipTaskResponse> acceptedTasks,
        List<WeeklyAcceptedTaskResponse> weeklyAcceptedTasks,
        InternshipMentorCommentResponse mentorComment) {

    public InternshipDetailResponse {
        acceptedTasks = acceptedTasks == null ? List.of() : List.copyOf(acceptedTasks);
        weeklyAcceptedTasks =
                weeklyAcceptedTasks == null ? List.of() : List.copyOf(weeklyAcceptedTasks);
    }
}
