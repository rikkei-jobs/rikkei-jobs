package com.rikkei.jobs.assessment.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Candidate skill & internship task summary returned to an assigned mentor (K14). Intentionally
 * excludes PII such as email or phone number.
 */
public record MentorCandidateSummaryResponse(
        Long userId,
        List<MentorCandidateSkillSummary> skills,
        List<MentorInternshipTaskSummary> internshipTasks) {

    public record MentorCandidateSkillSummary(
            Integer skillId,
            String skillCode,
            String skillName,
            BigDecimal verifiedScore,
            BigDecimal selfScore,
            String level) {}

    public record MentorInternshipTaskSummary(
            Long id, String title, BigDecimal acceptedScore, OffsetDateTime acceptedAt) {}
}
