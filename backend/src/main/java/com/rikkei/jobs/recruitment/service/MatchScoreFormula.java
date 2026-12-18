package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.recruitment.dto.JobMatchSkillItemDto;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Pure canonical DN-06 70/30 skill match formula operating exclusively on verified candidate
 * competency scores (self-declared skills never contribute).
 */
public final class MatchScoreFormula {

    private static final double REQUIRED_WEIGHT = 70.0;
    private static final double PREFERRED_WEIGHT = 30.0;
    private static final double SINGLE_GROUP_WEIGHT = 100.0;

    private static final Comparator<JobMatchSkillItemDto> MET_ORDER =
            Comparator.comparing(JobMatchSkillItemDto::required)
                    .reversed()
                    .thenComparing(
                            JobMatchSkillItemDto::skillCode,
                            Comparator.nullsLast(String::compareTo));

    private static final Comparator<JobMatchSkillItemDto> MISSING_ORDER =
            Comparator.comparing(JobMatchSkillItemDto::required)
                    .reversed()
                    .thenComparing(Comparator.comparingInt(JobMatchSkillItemDto::gap).reversed())
                    .thenComparing(
                            JobMatchSkillItemDto::skillCode,
                            Comparator.nullsLast(String::compareTo));

    private MatchScoreFormula() {}

    /** Computed match payload before attaching job/user IDs and cache timestamp. */
    public record ComputedMatch(
            int score,
            boolean belowMinimum,
            List<JobMatchSkillItemDto> met,
            List<JobMatchSkillItemDto> missing) {

        public ComputedMatch {
            met = met == null ? List.of() : List.copyOf(met);
            missing = missing == null ? List.of() : List.copyOf(missing);
        }
    }

    public static ComputedMatch compute(
            List<JobSkillRequirementDto> requirements,
            List<CandidateSkillScoreDto> verifiedScores) {
        if (requirements == null || requirements.isEmpty()) {
            return new ComputedMatch(0, false, List.of(), List.of());
        }

        Map<String, Integer> candidateSkillMap =
                verifiedScores == null || verifiedScores.isEmpty()
                        ? Map.of()
                        : verifiedScores.stream()
                                .filter(
                                        score ->
                                                score != null
                                                        && score.skillCode() != null
                                                        && score.score() != null)
                                .collect(
                                        Collectors.toMap(
                                                CandidateSkillScoreDto::skillCode,
                                                score -> Math.max(0, score.score()),
                                                Math::max));

        double requiredRatioSum = 0.0;
        int requiredCount = 0;
        double preferredRatioSum = 0.0;
        int preferredCount = 0;
        boolean belowMinimum = false;

        List<JobMatchSkillItemDto> met = new ArrayList<>();
        List<JobMatchSkillItemDto> missing = new ArrayList<>();

        for (JobSkillRequirementDto requirement : requirements) {
            if (requirement == null || requirement.skillCode() == null) {
                continue;
            }
            boolean required = Boolean.TRUE.equals(requirement.mandatory());
            int minScore =
                    requirement.requiredLevel() != null
                            ? Math.max(0, requirement.requiredLevel())
                            : 0;
            int candidateScore =
                    Math.max(0, candidateSkillMap.getOrDefault(requirement.skillCode(), 0));
            String skillName =
                    requirement.skillName() != null && !requirement.skillName().isBlank()
                            ? requirement.skillName()
                            : requirement.skillCode();

            double ratio =
                    minScore <= 0
                            ? 1.0
                            : Math.min((double) candidateScore / (double) minScore, 1.0);

            if (required) {
                requiredRatioSum += ratio;
                requiredCount++;
                if (minScore > 0 && candidateScore * 2L < (long) minScore) {
                    belowMinimum = true;
                }
            } else {
                preferredRatioSum += ratio;
                preferredCount++;
            }

            if (candidateScore >= minScore) {
                met.add(
                        new JobMatchSkillItemDto(
                                skillName,
                                requirement.skillCode(),
                                required,
                                minScore,
                                candidateScore,
                                0));
            } else {
                missing.add(
                        new JobMatchSkillItemDto(
                                skillName,
                                requirement.skillCode(),
                                required,
                                minScore,
                                candidateScore,
                                minScore - candidateScore));
            }
        }

        double rawScore;
        if (requiredCount > 0 && preferredCount > 0) {
            double avgRequired = requiredRatioSum / requiredCount;
            double avgPreferred = preferredRatioSum / preferredCount;
            rawScore = REQUIRED_WEIGHT * avgRequired + PREFERRED_WEIGHT * avgPreferred;
        } else if (requiredCount > 0) {
            rawScore = SINGLE_GROUP_WEIGHT * (requiredRatioSum / requiredCount);
        } else if (preferredCount > 0) {
            rawScore = SINGLE_GROUP_WEIGHT * (preferredRatioSum / preferredCount);
        } else {
            return new ComputedMatch(0, false, List.of(), List.of());
        }

        int score = (int) Math.max(0L, Math.min(100L, Math.round(rawScore)));
        met.sort(MET_ORDER);
        missing.sort(MISSING_ORDER);
        return new ComputedMatch(score, belowMinimum, met, missing);
    }
}
