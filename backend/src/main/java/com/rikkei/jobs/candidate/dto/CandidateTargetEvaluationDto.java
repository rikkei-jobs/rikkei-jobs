package com.rikkei.jobs.candidate.dto;

import java.util.List;

/**
 * Full skill-by-skill evaluation of one candidate against a specific target ({@code POSITION} or
 * {@code JOB}), independent of whether {@code candidate_targets} currently points to it.
 */
public record CandidateTargetEvaluationDto(
        GapTargetDto target, int readiness, List<CandidateTargetSkillDto> skills) {}
