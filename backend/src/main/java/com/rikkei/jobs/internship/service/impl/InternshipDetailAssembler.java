package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.assessment.dto.ProfileEvaluationDto;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.internship.dto.InternshipMentorCommentResponse;
import com.rikkei.jobs.internship.dto.InternshipTaskResponse;
import com.rikkei.jobs.internship.dto.WeeklyAcceptedTaskResponse;
import com.rikkei.jobs.internship.model.InternshipTask;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Shared pure computation helpers for TT-03 internship task aggregation, ISO-week bucketing in
 * Asia/Ho_Chi_Minh, and deterministic DG-01 SUBMITTED mentor comment matching.
 */
final class InternshipDetailAssembler {

    static final ZoneId HO_CHI_MINH_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String CONTEXT_INTERNSHIP = "INTERNSHIP";
    private static final DateTimeFormatter WEEK_LABEL_FORMATTER =
            DateTimeFormatter.ofPattern("dd/MM");
    private static final Pattern NUMERIC_ONLY_PATTERN = Pattern.compile("^\\d+$");

    record TaskMetrics(
            List<InternshipTaskResponse> acceptedTasks,
            int acceptedTaskCount,
            BigDecimal averageAcceptedScore,
            List<WeeklyAcceptedTaskResponse> weeklyAcceptedTasks) {

        static final TaskMetrics EMPTY = new TaskMetrics(List.of(), 0, null, List.of());
    }

    private InternshipDetailAssembler() {}

    static TaskMetrics computeTaskMetricsFromEntities(
            Collection<InternshipTask> tasks, ZoneId zoneId) {
        if (tasks == null || tasks.isEmpty()) {
            return TaskMetrics.EMPTY;
        }
        List<InternshipTaskResponse> responses =
                tasks.stream()
                        .filter(Objects::nonNull)
                        .map(
                                t ->
                                        new InternshipTaskResponse(
                                                t.getId(),
                                                t.getTitle(),
                                                t.getAcceptedScore(),
                                                t.getAcceptedAt()))
                        .toList();
        return computeTaskMetrics(responses, zoneId);
    }

    static TaskMetrics computeTaskMetrics(Collection<InternshipTaskResponse> tasks, ZoneId zoneId) {
        if (tasks == null || tasks.isEmpty()) {
            return TaskMetrics.EMPTY;
        }

        ZoneId targetZone = zoneId != null ? zoneId : HO_CHI_MINH_ZONE;

        List<InternshipTaskResponse> accepted =
                tasks.stream()
                        .filter(Objects::nonNull)
                        .filter(task -> task.acceptedAt() != null)
                        .sorted(
                                Comparator.comparing(InternshipTaskResponse::acceptedAt)
                                        .thenComparing(
                                                InternshipTaskResponse::id,
                                                Comparator.nullsLast(Comparator.naturalOrder())))
                        .toList();

        if (accepted.isEmpty()) {
            return TaskMetrics.EMPTY;
        }

        List<BigDecimal> scores =
                accepted.stream()
                        .map(InternshipTaskResponse::acceptedScore)
                        .filter(Objects::nonNull)
                        .toList();
        BigDecimal averageScore = null;
        if (!scores.isEmpty()) {
            BigDecimal sum = scores.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
            averageScore = sum.divide(BigDecimal.valueOf(scores.size()), 2, RoundingMode.HALF_UP);
        }

        Map<LocalDate, Integer> weeklyCounts = new TreeMap<>();
        for (InternshipTaskResponse task : accepted) {
            LocalDate localDate = task.acceptedAt().atZoneSameInstant(targetZone).toLocalDate();
            LocalDate weekMonday =
                    localDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            weeklyCounts.merge(weekMonday, 1, Integer::sum);
        }

        List<WeeklyAcceptedTaskResponse> weekly =
                weeklyCounts.entrySet().stream()
                        .map(
                                entry ->
                                        new WeeklyAcceptedTaskResponse(
                                                entry.getKey().toString(),
                                                WEEK_LABEL_FORMATTER.format(entry.getKey()),
                                                entry.getValue()))
                        .toList();

        return new TaskMetrics(accepted, accepted.size(), averageScore, weekly);
    }

    static Set<Long> extractInternshipMentorIds(List<ProfileEvaluationDto> submittedEvaluations) {
        if (submittedEvaluations == null || submittedEvaluations.isEmpty()) {
            return Set.of();
        }
        return submittedEvaluations.stream()
                .filter(eval -> CONTEXT_INTERNSHIP.equalsIgnoreCase(eval.context()))
                .map(ProfileEvaluationDto::mentorId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    static List<InternshipMentorCommentResponse> matchMentorComments(
            String targetBatchId,
            Set<String> allUserBatchIds,
            List<ProfileEvaluationDto> submittedEvaluations,
            Map<Long, UserSummaryDto> usersById) {
        if (submittedEvaluations == null || submittedEvaluations.isEmpty()) {
            return List.of();
        }

        String normalizedTarget = targetBatchId == null ? "" : targetBatchId.trim();
        List<ProfileEvaluationDto> internshipEvals =
                submittedEvaluations.stream()
                        .filter(eval -> CONTEXT_INTERNSHIP.equalsIgnoreCase(eval.context()))
                        .toList();
        if (internshipEvals.isEmpty()) {
            return List.of();
        }

        List<ProfileEvaluationDto> exactMatches =
                internshipEvals.stream()
                        .filter(
                                eval ->
                                        eval.batchId() != null
                                                && !normalizedTarget.isEmpty()
                                                && eval.batchId().trim().equals(normalizedTarget))
                        .toList();

        List<ProfileEvaluationDto> selected;
        if (!exactMatches.isEmpty()) {
            selected = exactMatches;
        } else {
            Set<String> otherBatchIds =
                    allUserBatchIds == null
                            ? Set.of()
                            : allUserBatchIds.stream()
                                    .filter(Objects::nonNull)
                                    .map(String::trim)
                                    .filter(b -> !b.isEmpty() && !b.equals(normalizedTarget))
                                    .collect(Collectors.toSet());

            selected =
                    internshipEvals.stream()
                            .filter(
                                    eval -> {
                                        String evalBatch =
                                                eval.batchId() == null
                                                        ? null
                                                        : eval.batchId().trim();
                                        if (evalBatch == null || evalBatch.isEmpty()) {
                                            return true;
                                        }
                                        return NUMERIC_ONLY_PATTERN.matcher(evalBatch).matches()
                                                && !otherBatchIds.contains(evalBatch);
                                    })
                            .toList();
        }

        return selected.stream()
                .sorted(
                        Comparator.comparing(
                                        (ProfileEvaluationDto eval) ->
                                                eval.submittedAt() != null
                                                        ? eval.submittedAt()
                                                        : OffsetDateTime.MIN,
                                        Comparator.reverseOrder())
                                .thenComparing(
                                        ProfileEvaluationDto::id,
                                        Comparator.nullsLast(Comparator.reverseOrder())))
                .map(
                        eval -> {
                            UserSummaryDto mentor =
                                    eval.mentorId() != null && usersById != null
                                            ? usersById.get(eval.mentorId())
                                            : null;
                            String mentorName = mentor != null ? mentor.fullName() : null;
                            return new InternshipMentorCommentResponse(
                                    eval.id(),
                                    eval.mentorId(),
                                    mentorName,
                                    eval.batchId(),
                                    eval.overallComment(),
                                    eval.submittedAt());
                        })
                .toList();
    }

    static String resolveSafeMentorDisplay(
            String mentorEmail,
            List<InternshipMentorCommentResponse> matchedComments,
            Map<Long, UserSummaryDto> usersById) {
        if (mentorEmail != null && !mentorEmail.isBlank() && usersById != null) {
            String trimmedEmail = mentorEmail.trim();
            for (UserSummaryDto user : usersById.values()) {
                if (user.email() != null
                        && user.email().trim().equalsIgnoreCase(trimmedEmail)
                        && isSafeDisplayName(user.fullName())) {
                    return user.fullName().trim();
                }
            }
        }
        if (matchedComments != null) {
            for (InternshipMentorCommentResponse comment : matchedComments) {
                if (isSafeDisplayName(comment.mentorName())) {
                    return comment.mentorName().trim();
                }
            }
        }
        return "Mentor IOC";
    }

    private static boolean isSafeDisplayName(String candidate) {
        return candidate != null && !candidate.isBlank() && !candidate.contains("@");
    }
}
