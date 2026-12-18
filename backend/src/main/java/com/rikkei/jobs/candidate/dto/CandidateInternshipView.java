package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/** Immutable view of a verified IOC internship batch used by CV export, public page, and badges. */
public record CandidateInternshipView(
        Long id,
        String batchId,
        String batchName,
        String groupName,
        String topicName,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal finalScore,
        String mentorDisplay,
        BigDecimal averageAcceptedScore,
        int acceptedTaskCount,
        boolean inProgress,
        List<WeeklyAcceptedTaskView> weeklyAcceptedTasks,
        List<AcceptedTaskView> tasks,
        List<MentorCommentView> mentorComments) {

    public CandidateInternshipView {
        weeklyAcceptedTasks =
                weeklyAcceptedTasks == null ? List.of() : List.copyOf(weeklyAcceptedTasks);
        tasks = tasks == null ? List.of() : List.copyOf(tasks);
        mentorComments = mentorComments == null ? List.of() : List.copyOf(mentorComments);
    }

    public CandidateInternshipView(
            String batchId,
            String batchName,
            String groupName,
            String topicName,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal finalScore) {
        this(
                null,
                batchId,
                batchName,
                groupName,
                topicName,
                startDate,
                endDate,
                finalScore,
                null,
                null,
                0,
                finalScore == null,
                List.of(),
                List.of(),
                List.of());
    }

    public CandidateInternshipView(
            String batchId,
            String batchName,
            String groupName,
            String topicName,
            LocalDate startDate,
            LocalDate endDate) {
        this(batchId, batchName, groupName, topicName, startDate, endDate, null);
    }

    public record WeeklyAcceptedTaskView(String weekStart, String weekLabel, int acceptedCount) {}

    public record AcceptedTaskView(
            Long id, String title, BigDecimal acceptedScore, OffsetDateTime acceptedAt) {}

    public record MentorCommentView(
            Long evaluationId,
            Long mentorId,
            String mentorName,
            String batchId,
            String overallComment,
            OffsetDateTime submittedAt) {}
}
