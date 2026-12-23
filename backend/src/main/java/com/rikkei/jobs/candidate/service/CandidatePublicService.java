package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.CandidateContactInfoDto;
import com.rikkei.jobs.candidate.dto.CandidateCvSnapshotDto;
import com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto;
import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.dto.CandidatePublicSummaryDto;
import com.rikkei.jobs.candidate.dto.CandidateSelfVerifiedScoreDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillSummaryDto;
import com.rikkei.jobs.candidate.dto.CandidateTargetEvaluationDto;
import com.rikkei.jobs.candidate.dto.MentorSkillEvidenceDto;
import com.rikkei.jobs.candidate.dto.PmInternshipResultCommand;
import com.rikkei.jobs.candidate.dto.PublicCandidateSummaryDto;
import com.rikkei.jobs.candidate.dto.SelfSkillScoreCommand;
import com.rikkei.jobs.candidate.dto.TargetKey;
import com.rikkei.jobs.candidate.dto.TargetSummaryDto;
import com.rikkei.jobs.common.dto.PageResponse;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Public service interface for candidate module, exposed to other modules according to Rule 14
 * boundaries.
 */
public interface CandidatePublicService {

    void acquireCandidateSkillLock(Long candidateUserId);

    void recordMentorEvidences(Long candidateUserId, List<MentorSkillEvidenceDto> evidences);

    /**
     * Records PM internship results idempotently by {@code (candidateUserId, PM, batchId)} and
     * recomputes candidate skill scores. Previously synced records omitted from {@code results} are
     * retained locally so verified skill history is preserved.
     */
    void recordPmInternshipResults(Long candidateUserId, List<PmInternshipResultCommand> results);

    void recomputeCandidateSkills(Long candidateUserId);

    /**
     * Shared recruiter-visibility rule (HS-05) for DN-03, DN-06 and UT-03: the candidate opted into
     * being public AND a reviewer approved the profile.
     */
    boolean isProfilePublic(Long candidateUserId);

    /** Verified skill scores (HS-01 skill_scores) keyed by skill code, 0-100 scale. */
    List<CandidateSkillScoreDto> getVerifiedSkillScores(Long candidateUserId);

    /**
     * Batch-fetches verified skill scores keyed by candidate user ID (prevents N+1 queries across
     * module boundaries).
     */
    Map<Long, List<CandidateSkillScoreDto>> getVerifiedSkillScoresByUserIds(
            Set<Long> candidateUserIds);

    /** Latest update timestamp of the candidate verified scores, or null when none exist. */
    OffsetDateTime getSkillsUpdatedAt(Long candidateUserId);

    /**
     * Full skill summary (verified score, self score, level) for mentor evaluation context (K14).
     */
    List<CandidateSkillSummaryDto> getCandidateSkillSummaries(Long candidateUserId);

    /**
     * Returns the display name of the candidate's currently selected target position (DT-01), or
     * empty when no target position is selected.
     */
    Optional<String> getTargetPositionName(Long candidateUserId);

    /**
     * Returns verified and self-assessed scores for all skills where the candidate has at least one
     * of the two scores.
     */
    List<CandidateSelfVerifiedScoreDto> getSelfAndVerifiedScores(Long candidateUserId);

    /**
     * Persists DG-02 self-assessment skill evidences (source=SELF) under the candidate skill lock
     * and recomputes skill_scores via {@code SkillRecomputeService}.
     */
    void recordSelfAssessmentScores(Long candidateUserId, List<SelfSkillScoreCommand> scores);

    /**
     * DT-02: deficits of the candidate saved target (position or JD), each with the current
     * proficiency band. Empty when the candidate has no target or no deficit.
     */
    List<CandidateMissingSkillDto> getMissingSkills(Long candidateUserId);

    /**
     * DT-03: snapshot of the saved DT-01 target — effective target, current readiness, missing
     * skills (mandatory first) and every required skill id — so the learning module can generate a
     * roadmap and compare readiness against the same target later.
     */
    CandidateGapSnapshotDto getGapSnapshot(Long candidateUserId);

    /**
     * DT-03: current readiness against one specific target (POSITION id or JOB id). Used to compare
     * a stored path against itself even after the candidate saved target changed.
     */
    int getReadinessForTarget(Long candidateUserId, String targetType, Long targetId);

    /**
     * DT-03: evaluates one candidate directly against a specific target ({@code POSITION} or {@code
     * JOB}) without requiring {@code candidate_targets} to exist. Returns empty if the target no
     * longer exists or is closed.
     */
    Optional<CandidateTargetEvaluationDto> getTargetEvaluation(
            Long candidateUserId, String targetType, Long targetId);

    /**
     * DT-03: batch-resolves display code/name for archived learning path targets without N+1
     * queries. Deleted or closed targets fall back to {@code targetType + " #" + targetId}.
     */
    Map<TargetKey, TargetSummaryDto> getTargetSummaries(Collection<TargetKey> targets);

    /**
     * DT-02: records an LMS course completion as verified LMS evidence scaled from a 0-10 raw score
     * to the 0-100 platform scale, then recomputes candidate skill scores. Used when the daily or
     * on-demand enrollment refresh observes a completed LMS course.
     */
    void recordLmsCourseCompletion(
            Long candidateUserId,
            String lmsCourseId,
            String courseName,
            BigDecimal rawScore,
            OffsetDateTime recordedAt);

    /**
     * UT-03 / HS-05: paginated search of public, review-approved, active candidate profiles without
     * exposing contact fields (email, phone, address). Never searches on email or phone.
     */
    PageResponse<CandidatePublicSummaryDto> searchPublicCandidates(
            String keyword, int page, int size);

    /** UT-03: reads non-contact summary info of one candidate profile across module boundaries. */
    Optional<CandidatePublicSummaryDto> getCandidateSummary(Long candidateUserId);

    /**
     * UT-03: reads email and phone for {@code candidateUserId}; callers MUST verify {@code
     * canSeeContact(companyId, candidateUserId)} before invoking or returning these values.
     */
    Optional<CandidateContactInfoDto> getCandidateContactInfo(Long candidateUserId);

    /**
     * UT-05: returns user IDs whose {@code candidate_profiles.course_name} matches {@code
     * courseName} (trimmed, case-insensitive).
     */
    Set<Long> findUserIdsByCourseName(String courseName);

    /** UT-05: returns sorted distinct non-blank candidate course names for STAFF report filters. */
    List<String> findDistinctCourseNames();

    Optional<CandidateCvSnapshotDto> getOwnedCvSnapshot(Long cvId, Long candidateUserId);

    /**
     * DT-04: contact-free summaries of every candidate in a class/course cohort (exact,
     * case-insensitive; {@code null} unconstrained), ordered by user id. Internal STAFF monitoring
     * only — unlike {@link #searchPublicCandidates} there is no public-visibility gate, but the
     * summaries still never carry email/phone/address.
     */
    List<CandidatePublicSummaryDto> findCandidateSummariesByClassAndCourse(
            String courseName, String classCode);

    /**
     * DT-04: batch DT-01 gap snapshots (target, readiness, missing skills) keyed by candidate user
     * id, covering only candidates whose saved target still resolves. Batch-fetched to avoid N+1
     * queries when STAFF pages over a whole cohort.
     */
    Map<Long, CandidateGapSnapshotDto> getGapSnapshotsByUserIds(Collection<Long> candidateUserIds);

    /**
     * NT-12: true when the skill already backs candidate evidences or scores, so the assessment
     * module must deactivate it instead of hard-deleting it.
     */
    boolean isSkillInUse(Integer skillId);

    List<PublicCandidateSummaryDto> findAllPublicCandidates();

    /** IDs of every candidate recruiters may see (HS-05 public profile of an active account). */
    Set<Long> findPublicCandidateIds();

    /** Keeps the candidates holding a positive verified score for every one of the skills. */
    Set<Long> filterUserIdsWithVerifiedSkills(Set<Long> userIds, Set<Integer> skillIds);

    Map<Long, PublicCandidateSummaryDto> findPublicCandidatesByUserIds(Set<Long> userIds);
}
