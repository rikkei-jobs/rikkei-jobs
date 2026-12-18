package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/** Public profile page data reached by scanning the QR code on an exported CV (HS-04). */
public record PublicProfileResponse(
        boolean publicVisible,
        String fullName,
        String headline,
        String summary,
        List<VerifiedSkillItem> verifiedSkills,
        List<InternshipItem> internships) {

    public PublicProfileResponse {
        verifiedSkills = verifiedSkills == null ? List.of() : List.copyOf(verifiedSkills);
        internships = internships == null ? List.of() : List.copyOf(internships);
    }

    /** Only skills with a verified score are exposed on the public page. */
    public record VerifiedSkillItem(String code, String name, int score, String level) {}

    /** Verified internship batches synced from PM (strictly sanitized without email PII). */
    public record InternshipItem(
            Long id,
            String batchId,
            String batchName,
            String topicName,
            String groupName,
            String period,
            String mentorDisplay,
            BigDecimal finalScore,
            BigDecimal averageAcceptedScore,
            int acceptedTaskCount,
            boolean inProgress,
            List<WeeklyAcceptedTaskView> weeklyAcceptedTasks,
            List<AcceptedTaskView> tasks,
            List<MentorCommentView> mentorComments) {

        public InternshipItem {
            weeklyAcceptedTasks =
                    weeklyAcceptedTasks == null ? List.of() : List.copyOf(weeklyAcceptedTasks);
            tasks = tasks == null ? List.of() : List.copyOf(tasks);
            mentorComments = mentorComments == null ? List.of() : List.copyOf(mentorComments);
        }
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
