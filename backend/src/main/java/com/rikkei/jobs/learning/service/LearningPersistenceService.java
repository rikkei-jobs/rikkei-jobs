package com.rikkei.jobs.learning.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.learning.dto.EnrollmentRefreshResponse.SkillScoreDeltaDto;
import com.rikkei.jobs.learning.model.Enrollment;
import com.rikkei.jobs.learning.model.EnrollmentStatus;
import com.rikkei.jobs.learning.model.SkillCourseMapping;
import com.rikkei.jobs.learning.repository.EnrollmentRepository;
import com.rikkei.jobs.learning.repository.SkillCourseMappingRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Isolates database read and write transactions for the learning module so external LMS HTTP calls
 * in {@link LearningService} never hold a HikariCP connection open (Rule 13).
 */
@Service
public class LearningPersistenceService {

    private static final BigDecimal SCORE_SCALE_FACTOR = BigDecimal.TEN;
    private static final int SCORE_SCALE = 2;
    private static final int RAW_SCORE_DIVIDE_SCALE = 4;
    private static final BigDecimal MAX_SCORE = new BigDecimal("100.00");

    private final SkillCourseMappingRepository mappingRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final CandidatePublicService candidatePublicService;
    private final SkillCatalogService skillCatalogService;

    public LearningPersistenceService(
            SkillCourseMappingRepository mappingRepository,
            EnrollmentRepository enrollmentRepository,
            CandidatePublicService candidatePublicService,
            SkillCatalogService skillCatalogService) {
        this.mappingRepository = mappingRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.candidatePublicService = candidatePublicService;
        this.skillCatalogService = skillCatalogService;
    }

    @Transactional(readOnly = true)
    public SuggestionContext loadSuggestionContext(Long userId, Collection<Integer> skillIds) {
        List<SkillCourseMapping> mappings = mappingRepository.findBySkillIdIn(skillIds);
        if (mappings.isEmpty()) {
            return new SuggestionContext(List.of(), List.of());
        }
        List<Enrollment> enrollments =
                enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId);
        return new SuggestionContext(mappings, enrollments);
    }

    @Transactional(readOnly = true)
    public List<Enrollment> findEnrollments(Long userId) {
        return enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId);
    }

    @Transactional(readOnly = true)
    public boolean isCourseMappedToSkill(Integer skillId, String lmsCourseId) {
        return mappingRepository.findBySkillId(skillId).stream()
                .anyMatch(mapping -> mapping.getLmsCourseId().equals(lmsCourseId));
    }

    @Transactional(readOnly = true)
    public boolean existsEnrollment(Long userId, String lmsCourseId) {
        return enrollmentRepository.existsByUserIdAndLmsCourseId(userId, lmsCourseId);
    }

    @Transactional(readOnly = true)
    public Map<String, String> findCourseNames(Collection<Integer> skillIds) {
        Map<String, String> names = new HashMap<>();
        if (skillIds == null || skillIds.isEmpty()) {
            return names;
        }
        for (SkillCourseMapping mapping : mappingRepository.findBySkillIdIn(skillIds)) {
            names.put(mapping.getLmsCourseId(), mapping.getCourseName());
        }
        return names;
    }

    @Transactional(rollbackFor = Exception.class)
    public Enrollment saveNewEnrollment(
            Long userId, String lmsCourseId, Integer skillId, OffsetDateTime now) {
        Enrollment enrollment = new Enrollment(userId, lmsCourseId, skillId, now);
        try {
            // Flush inside transaction so uq_enrollments_user_course races translate cleanly to
            // 409 ALREADY_ENROLLED instead of leaking generic DataIntegrityViolationException.
            return enrollmentRepository.saveAndFlush(enrollment);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("ALREADY_ENROLLED", "Sinh viên đã ghi danh khoá học này");
        }
    }

    /**
     * Serializes per-candidate enrollment refresh and skill completion evidence recording inside
     * one transaction guarded by {@code pg_advisory_xact_lock}, preventing optimistic locking races
     * and ensuring enrollment status and verified skill evidence commit or roll back atomically.
     */
    @Transactional(rollbackFor = Exception.class)
    public RefreshSyncOutcome applySyncedSnapshots(
            Long userId, Map<String, LmsEnrollmentSnapshot> byCourse, OffsetDateTime now) {
        // Acquire per-user transaction advisory lock BEFORE reading/writing enrollments so
        // concurrent POST /me/enrollments/refresh and EnrollmentRefreshJob serialize cleanly.
        candidatePublicService.acquireCandidateSkillLock(userId);

        List<Enrollment> enrollments =
                enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId);
        if (enrollments.isEmpty()) {
            return new RefreshSyncOutcome(0, 0, 0, List.of(), List.of());
        }

        Map<String, String> courseNames =
                findCourseNames(
                        enrollments.stream().map(Enrollment::getSkillId).distinct().toList());

        int checked = 0;
        int updated = 0;
        int completed = 0;
        List<CompletionEvidenceCommand> completionsToRecord = new ArrayList<>();

        for (Enrollment enrollment : enrollments) {
            LmsEnrollmentSnapshot snapshot = byCourse.get(enrollment.getLmsCourseId());
            if (snapshot == null) {
                continue;
            }
            checked++;
            EnrollmentStatus previousStatus = enrollment.getStatus();
            BigDecimal previousScore = enrollment.getScore();

            BigDecimal reportedScore =
                    snapshot.score() == null
                            ? null
                            : snapshot.score()
                                    .multiply(SCORE_SCALE_FACTOR)
                                    .setScale(SCORE_SCALE, RoundingMode.HALF_UP)
                                    .max(BigDecimal.ZERO)
                                    .min(MAX_SCORE);
            boolean changed =
                    enrollment.applyProgress(
                            snapshot.status(), snapshot.progress(), reportedScore, now);
            if (changed) {
                updated++;
                enrollmentRepository.save(enrollment);
            }
            if (previousStatus != EnrollmentStatus.COMPLETED
                    && enrollment.getStatus() == EnrollmentStatus.COMPLETED) {
                completed++;
            }

            boolean shouldRecordCompletion =
                    enrollment.getStatus() == EnrollmentStatus.COMPLETED
                            && enrollment.getScore() != null
                            && (previousStatus != EnrollmentStatus.COMPLETED
                                    || previousScore == null
                                    || enrollment.getScore().compareTo(previousScore) != 0);
            if (shouldRecordCompletion) {
                completionsToRecord.add(
                        new CompletionEvidenceCommand(
                                enrollment.getLmsCourseId(),
                                courseNames.get(enrollment.getLmsCourseId()),
                                enrollment.getScore()));
            }
        }

        List<SkillScoreDeltaDto> deltas = new ArrayList<>();
        if (!completionsToRecord.isEmpty()) {
            Map<Integer, BigDecimal> verifiedBefore = verifiedScoresBySkill(userId);
            for (CompletionEvidenceCommand completion : completionsToRecord) {
                if (completion.score() == null) {
                    continue;
                }
                BigDecimal rawScore =
                        completion
                                .score()
                                .divide(
                                        SCORE_SCALE_FACTOR,
                                        RAW_SCORE_DIVIDE_SCALE,
                                        RoundingMode.HALF_UP);
                candidatePublicService.recordLmsCourseCompletion(
                        userId, completion.lmsCourseId(), completion.courseName(), rawScore, now);
            }
            Map<Integer, BigDecimal> verifiedAfter = verifiedScoresBySkill(userId);
            Map<Integer, SkillDto> catalogue =
                    skillCatalogService.findByIds(verifiedAfter.keySet());
            for (Map.Entry<Integer, BigDecimal> entry : verifiedAfter.entrySet()) {
                BigDecimal before = verifiedBefore.getOrDefault(entry.getKey(), BigDecimal.ZERO);
                if (before.compareTo(entry.getValue()) != 0) {
                    SkillDto skill = catalogue.get(entry.getKey());
                    if (skill != null) {
                        deltas.add(
                                new SkillScoreDeltaDto(
                                        skill.id(), skill.code(), before, entry.getValue()));
                    }
                }
            }
            deltas.sort(Comparator.comparing(SkillScoreDeltaDto::skillCode));
        }

        return new RefreshSyncOutcome(
                checked, updated, completed, List.copyOf(enrollments), List.copyOf(deltas));
    }

    private Map<Integer, BigDecimal> verifiedScoresBySkill(Long userId) {
        List<CandidateSkillScoreDto> scores = candidatePublicService.getVerifiedSkillScores(userId);
        if (scores.isEmpty()) {
            return Map.of();
        }
        Map<String, SkillDto> catalogue =
                skillCatalogService.findByCodes(
                        scores.stream().map(CandidateSkillScoreDto::skillCode).toList());
        Map<Integer, BigDecimal> bySkillId = new HashMap<>();
        for (CandidateSkillScoreDto dto : scores) {
            SkillDto skill = catalogue.get(dto.skillCode());
            if (skill != null) {
                bySkillId.put(
                        skill.id(),
                        BigDecimal.valueOf(dto.score())
                                .setScale(SCORE_SCALE, RoundingMode.HALF_UP));
            }
        }
        return bySkillId;
    }

    public record SuggestionContext(
            List<SkillCourseMapping> mappings, List<Enrollment> enrollments) {
        public SuggestionContext {
            mappings = List.copyOf(mappings);
            enrollments = List.copyOf(enrollments);
        }
    }

    public record LmsEnrollmentSnapshot(
            String courseId, EnrollmentStatus status, int progress, BigDecimal score) {}

    public record CompletionEvidenceCommand(
            String lmsCourseId, String courseName, BigDecimal score) {}

    public record RefreshSyncOutcome(
            int checked,
            int updated,
            int completed,
            List<Enrollment> enrollments,
            List<SkillScoreDeltaDto> deltas) {}
}
