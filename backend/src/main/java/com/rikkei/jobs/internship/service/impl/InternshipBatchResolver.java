package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.internship.model.Internship;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Shared DRY resolver for exact vs legacy numeric/blank internship batch matching and canonical
 * batch resolution across TT-03 and TT-04.
 */
final class InternshipBatchResolver {

    private static final Pattern NUMERIC_ONLY_PATTERN = Pattern.compile("^\\d+$");

    private InternshipBatchResolver() {}

    static boolean isLegacyNumericOrBlank(String rawBatchId) {
        if (rawBatchId == null || rawBatchId.isBlank()) {
            return true;
        }
        return NUMERIC_ONLY_PATTERN.matcher(rawBatchId.trim()).matches();
    }

    static boolean isExactMatch(String rawBatchId, String targetBatchId) {
        if (rawBatchId == null || targetBatchId == null) {
            return false;
        }
        String normalizedTarget = targetBatchId.trim();
        return !normalizedTarget.isEmpty() && rawBatchId.trim().equals(normalizedTarget);
    }

    static boolean matchesLegacyOrExactBatch(
            String rawBatchId, String targetBatchId, Collection<String> allCandidateBatchIds) {
        if (isExactMatch(rawBatchId, targetBatchId)) {
            return true;
        }
        String normalizedTarget = targetBatchId == null ? "" : targetBatchId.trim();
        Set<String> otherBatchIds =
                allCandidateBatchIds == null
                        ? Set.of()
                        : allCandidateBatchIds.stream()
                                .filter(Objects::nonNull)
                                .map(String::trim)
                                .filter(b -> !b.isEmpty() && !b.equals(normalizedTarget))
                                .collect(Collectors.toSet());

        String evalBatch = rawBatchId == null ? null : rawBatchId.trim();
        if (evalBatch == null || evalBatch.isEmpty()) {
            return true;
        }
        return NUMERIC_ONLY_PATTERN.matcher(evalBatch).matches()
                && !otherBatchIds.contains(evalBatch);
    }

    static String resolveCanonicalBatchId(
            List<Internship> candidateInternships, String rawBatchId, String mentorEmail) {
        String trimmedRaw = rawBatchId == null ? null : rawBatchId.trim();
        if (trimmedRaw != null && !trimmedRaw.isEmpty() && !isLegacyNumericOrBlank(trimmedRaw)) {
            return trimmedRaw;
        }
        if (candidateInternships == null || candidateInternships.isEmpty()) {
            return rawBatchId;
        }
        if (trimmedRaw != null && !trimmedRaw.isEmpty()) {
            boolean hasExactCandidateBatch =
                    candidateInternships.stream()
                            .map(Internship::getBatchId)
                            .filter(Objects::nonNull)
                            .map(String::trim)
                            .anyMatch(b -> b.equals(trimmedRaw));
            if (hasExactCandidateBatch) {
                return trimmedRaw;
            }
        }
        if (mentorEmail == null || mentorEmail.isBlank()) {
            return rawBatchId;
        }
        String normalizedMentor = mentorEmail.trim();
        return candidateInternships.stream()
                .filter(
                        i ->
                                i.getMentorEmail() != null
                                        && i.getMentorEmail()
                                                .trim()
                                                .equalsIgnoreCase(normalizedMentor)
                                        && i.getBatchId() != null
                                        && !i.getBatchId().isBlank())
                .map(i -> i.getBatchId().trim())
                .findFirst()
                .orElse(rawBatchId);
    }

    static Optional<String> resolveUnambiguousLegacyBatch(
            String rawEvalBatchId, Collection<String> candidateAssignedBatches) {
        Set<String> assignedBatches =
                candidateAssignedBatches == null
                        ? Set.of()
                        : candidateAssignedBatches.stream()
                                .filter(Objects::nonNull)
                                .map(String::trim)
                                .filter(b -> !b.isEmpty())
                                .collect(Collectors.toSet());

        String trimmed = rawEvalBatchId == null ? "" : rawEvalBatchId.trim();
        if (!trimmed.isEmpty() && assignedBatches.contains(trimmed)) {
            return Optional.of(trimmed);
        }
        if (isLegacyNumericOrBlank(trimmed)) {
            return assignedBatches.size() == 1
                    ? Optional.of(assignedBatches.iterator().next())
                    : Optional.empty();
        }
        return Optional.of(trimmed);
    }
}
