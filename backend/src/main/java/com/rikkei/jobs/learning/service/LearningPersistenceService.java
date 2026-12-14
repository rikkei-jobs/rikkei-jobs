package com.rikkei.jobs.learning.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto;
import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.dto.CandidateTargetEvaluationDto;
import com.rikkei.jobs.candidate.dto.CandidateTargetSkillDto;
import com.rikkei.jobs.candidate.dto.GapTargetDto;
import com.rikkei.jobs.candidate.dto.TargetKey;
import com.rikkei.jobs.candidate.dto.TargetSummaryDto;
import com.rikkei.jobs.candidate.model.GapPriority;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.candidate.service.GapAnalysisCalculator;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.learning.dto.EnrollmentRefreshResponse.SkillScoreDeltaDto;
import com.rikkei.jobs.learning.dto.LearningPathHistoryDto;
import com.rikkei.jobs.learning.dto.LearningPathRadarSkillDto;
import com.rikkei.jobs.learning.dto.LearningPathResponse;
import com.rikkei.jobs.learning.dto.LearningPathStepDto;
import com.rikkei.jobs.learning.model.Enrollment;
import com.rikkei.jobs.learning.model.EnrollmentStatus;
import com.rikkei.jobs.learning.model.LearningPath;
import com.rikkei.jobs.learning.model.LearningPathStatus;
import com.rikkei.jobs.learning.model.LearningPathStep;
import com.rikkei.jobs.learning.model.LearningPathStepStatus;
import com.rikkei.jobs.learning.model.SkillCourseMapping;
import com.rikkei.jobs.learning.repository.EnrollmentRepository;
import com.rikkei.jobs.learning.repository.LearningPathRepository;
import com.rikkei.jobs.learning.repository.LearningPathStepRepository;
import com.rikkei.jobs.learning.repository.SkillCourseMappingRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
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
    private static final int MAX_COURSES_PER_SKILL = 2;
    private static final String LEARNING_PATH_NOT_FOUND = "Chưa có lộ trình học bổ sung";

    private final SkillCourseMappingRepository mappingRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final LearningPathRepository learningPathRepository;
    private final LearningPathStepRepository learningPathStepRepository;
    private final CandidatePublicService candidatePublicService;
    private final SkillCatalogService skillCatalogService;

    public LearningPersistenceService(
            SkillCourseMappingRepository mappingRepository,
            EnrollmentRepository enrollmentRepository,
            LearningPathRepository learningPathRepository,
            LearningPathStepRepository learningPathStepRepository,
            CandidatePublicService candidatePublicService,
            SkillCatalogService skillCatalogService) {
        this.mappingRepository = mappingRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.learningPathRepository = learningPathRepository;
        this.learningPathStepRepository = learningPathStepRepository;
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

    /**
     * Generates and persists a new ACTIVE learning path inside a transaction guarded by {@code
     * pg_advisory_xact_lock} BEFORE reading {@link CandidatePublicService#getGapSnapshot(Long)} so
     * concurrent generation or target-update calls never race on the partial unique index or read
     * stale gaps (TOCTOU fix).
     */
    @Transactional(rollbackFor = Exception.class)
    public LearningPathResponse saveGeneratedPath(
            Long userId, Optional<Map<String, Set<String>>> liveCatalog, OffsetDateTime now) {
        candidatePublicService.acquireCandidateSkillLock(userId);
        CandidateGapSnapshotDto snapshot = candidatePublicService.getGapSnapshot(userId);

        learningPathRepository
                .findByUserIdAndStatus(userId, LearningPathStatus.ACTIVE)
                .ifPresent(
                        previous -> {
                            previous.archive(now);
                            learningPathRepository.saveAndFlush(previous);
                        });

        return createPathFromSnapshot(userId, snapshot, liveCatalog, now);
    }

    @Transactional(readOnly = true)
    public LearningPathResponse getLearningPath(Long userId) {
        LearningPath path =
                learningPathRepository
                        .findActiveWithStepsByUserId(userId, LearningPathStatus.ACTIVE)
                        .orElseThrow(() -> new ResourceNotFoundException(LEARNING_PATH_NOT_FOUND));
        return toLearningPathResponse(userId, path, path.getSteps());
    }

    /**
     * Automatically archives the existing ACTIVE path and generates a new path when the candidate
     * switches their DT-01 target via {@code PUT /api/v1/me/target}. Uses only database state (no
     * external HTTP calls inside transaction per Rule 13). No-op if the user has no ACTIVE path or
     * if the ACTIVE path already matches the new target.
     */
    @Transactional(rollbackFor = Exception.class)
    public void archiveAndRegenerateIfTargetDiffers(
            Long userId, String newTargetType, Long newTargetId, OffsetDateTime now) {
        Optional<LearningPath> activeOpt =
                learningPathRepository.findByUserIdAndStatus(userId, LearningPathStatus.ACTIVE);
        if (activeOpt.isEmpty()) {
            return;
        }
        LearningPath active = activeOpt.get();
        if (Objects.equals(active.getTargetType(), newTargetType)
                && Objects.equals(active.getTargetId(), newTargetId)) {
            return;
        }

        active.archive(now);
        learningPathRepository.saveAndFlush(active);

        CandidateGapSnapshotDto snapshot = candidatePublicService.getGapSnapshot(userId);
        createPathFromSnapshot(userId, snapshot, Optional.empty(), now);
    }

    @Transactional(rollbackFor = Exception.class)
    public Enrollment saveNewEnrollment(
            Long userId, String lmsCourseId, Integer skillId, OffsetDateTime now) {
        // Acquire per-user transaction advisory lock BEFORE reading/writing enrollments or active
        // path steps so saveNewEnrollment serializes cleanly with saveGeneratedPath and
        // applySyncedSnapshots.
        candidatePublicService.acquireCandidateSkillLock(userId);
        Enrollment enrollment = new Enrollment(userId, lmsCourseId, skillId, now);
        Enrollment saved;
        try {
            // Flush inside transaction so uq_enrollments_user_course races translate cleanly to
            // 409 ALREADY_ENROLLED instead of leaking generic DataIntegrityViolationException.
            saved = enrollmentRepository.saveAndFlush(enrollment);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("ALREADY_ENROLLED", "Sinh viên đã ghi danh khoá học này");
        }

        syncSingleCourseStep(userId, lmsCourseId, LearningPathStepStatus.DOING, null, now);
        return saved;
    }

    /**
     * Serializes per-candidate enrollment refresh, active learning path step status sync, and skill
     * completion evidence recording inside one transaction guarded by {@code
     * pg_advisory_xact_lock}, preventing optimistic locking races and ensuring enrollment status,
     * learning path step status, and verified skill evidence commit or roll back atomically.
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

        syncAllEnrollmentSteps(userId, enrollments, now);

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

    private LearningPathResponse createPathFromSnapshot(
            Long userId,
            CandidateGapSnapshotDto snapshot,
            Optional<Map<String, Set<String>>> liveCatalog,
            OffsetDateTime now) {
        GapTargetDto target = snapshot.target();
        LearningPath path =
                new LearningPath(userId, target.type(), target.id(), snapshot.readiness(), now);
        path = learningPathRepository.save(path);

        List<LearningPathStep> createdSteps = new ArrayList<>();
        if (!snapshot.missingSkills().isEmpty()) {
            Map<Integer, List<SkillCourseMapping>> mappingsBySkill =
                    applicableMappings(snapshot, liveCatalog);
            Map<String, Enrollment> enrolledByCourse = new HashMap<>();
            for (Enrollment enrollment :
                    enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId)) {
                enrolledByCourse.putIfAbsent(enrollment.getLmsCourseId(), enrollment);
            }

            Set<String> usedCourses = new HashSet<>();
            int stepOrder = 0;
            for (CandidateMissingSkillDto missing : snapshot.missingSkills()) {
                List<SkillCourseMapping> courses =
                        mappingsBySkill.getOrDefault(missing.skillId(), List.of());
                int taken = 0;
                for (SkillCourseMapping course : courses) {
                    if (taken >= MAX_COURSES_PER_SKILL) {
                        break;
                    }
                    if (!usedCourses.add(course.getLmsCourseId())) {
                        continue;
                    }
                    stepOrder++;
                    LearningPathStep step =
                            new LearningPathStep(
                                    path,
                                    stepOrder,
                                    missing.skillId(),
                                    course.getLmsCourseId(),
                                    now);
                    Enrollment existingEnrollment = enrolledByCourse.get(course.getLmsCourseId());
                    if (existingEnrollment != null) {
                        LearningPathStepStatus initialStatus =
                                existingEnrollment.getStatus() == EnrollmentStatus.COMPLETED
                                        ? LearningPathStepStatus.DONE
                                        : LearningPathStepStatus.DOING;
                        step.syncWithEnrollment(
                                initialStatus, existingEnrollment.getCompletedAt(), now);
                    }
                    createdSteps.add(step);
                    taken++;
                }
            }
            if (!createdSteps.isEmpty()) {
                createdSteps = new ArrayList<>(learningPathStepRepository.saveAll(createdSteps));
            }
        }

        return toLearningPathResponse(userId, path, createdSteps);
    }

    private Map<Integer, List<SkillCourseMapping>> applicableMappings(
            CandidateGapSnapshotDto snapshot, Optional<Map<String, Set<String>>> liveCatalog) {
        List<Integer> skillIds =
                snapshot.missingSkills().stream().map(CandidateMissingSkillDto::skillId).toList();
        Map<Integer, CandidateMissingSkillDto> missingBySkill = new HashMap<>();
        for (CandidateMissingSkillDto missing : snapshot.missingSkills()) {
            missingBySkill.put(missing.skillId(), missing);
        }
        Map<Integer, List<SkillCourseMapping>> bySkill = new HashMap<>();
        for (SkillCourseMapping mapping : mappingRepository.findBySkillIdIn(skillIds)) {
            CandidateMissingSkillDto missing = missingBySkill.get(mapping.getSkillId());
            if (missing == null
                    || !LearningService.isLevelApplicable(mapping, missing.currentLevel())
                    || !LearningService.matchesLiveCatalog(
                            mapping, missing.skillCode(), liveCatalog)) {
                continue;
            }
            bySkill.computeIfAbsent(mapping.getSkillId(), key -> new ArrayList<>()).add(mapping);
        }
        for (List<SkillCourseMapping> courses : bySkill.values()) {
            courses.sort(
                    Comparator.comparing(
                            SkillCourseMapping::getLmsCourseId,
                            Comparator.nullsLast(Comparator.naturalOrder())));
        }
        return bySkill;
    }

    private void syncSingleCourseStep(
            Long userId,
            String lmsCourseId,
            LearningPathStepStatus derivedStatus,
            OffsetDateTime completedAt,
            OffsetDateTime now) {
        learningPathRepository
                .findByUserIdAndStatus(userId, LearningPathStatus.ACTIVE)
                .ifPresent(
                        active -> {
                            for (LearningPathStep step :
                                    learningPathStepRepository.findByPathIdInAndLmsCourseIdIn(
                                            List.of(active.getId()), List.of(lmsCourseId))) {
                                if (step.syncWithEnrollment(derivedStatus, completedAt, now)) {
                                    learningPathStepRepository.save(step);
                                }
                            }
                        });
    }

    private void syncAllEnrollmentSteps(
            Long userId, List<Enrollment> enrollments, OffsetDateTime now) {
        if (enrollments.isEmpty()) {
            return;
        }
        learningPathRepository
                .findByUserIdAndStatus(userId, LearningPathStatus.ACTIVE)
                .ifPresent(
                        active -> {
                            Map<String, Enrollment> byCourse = new HashMap<>();
                            for (Enrollment enrollment : enrollments) {
                                byCourse.putIfAbsent(enrollment.getLmsCourseId(), enrollment);
                            }
                            for (LearningPathStep step :
                                    learningPathStepRepository.findByPathIdInAndLmsCourseIdIn(
                                            List.of(active.getId()), byCourse.keySet())) {
                                Enrollment enrollment = byCourse.get(step.getLmsCourseId());
                                if (enrollment == null) {
                                    continue;
                                }
                                LearningPathStepStatus derivedStatus =
                                        enrollment.getStatus() == EnrollmentStatus.COMPLETED
                                                ? LearningPathStepStatus.DONE
                                                : LearningPathStepStatus.DOING;
                                if (step.syncWithEnrollment(
                                        derivedStatus, enrollment.getCompletedAt(), now)) {
                                    learningPathStepRepository.save(step);
                                }
                            }
                        });
    }

    private LearningPathResponse toLearningPathResponse(
            Long userId, LearningPath path, List<LearningPathStep> rawSteps) {
        List<LearningPathStep> steps =
                rawSteps == null
                        ? List.of()
                        : rawSteps.stream()
                                .sorted(Comparator.comparingInt(LearningPathStep::getStepOrder))
                                .toList();

        List<Integer> stepSkillIds =
                steps.stream().map(LearningPathStep::getSkillId).distinct().toList();
        Map<Integer, SkillDto> catalogue =
                stepSkillIds.isEmpty() ? Map.of() : skillCatalogService.findByIds(stepSkillIds);

        Map<String, SkillCourseMapping> courseById = new HashMap<>();
        if (!stepSkillIds.isEmpty()) {
            for (SkillCourseMapping mapping : mappingRepository.findBySkillIdIn(stepSkillIds)) {
                courseById.putIfAbsent(mapping.getLmsCourseId(), mapping);
            }
        }

        Map<String, Enrollment> enrollmentByCourse = new HashMap<>();
        for (Enrollment enrollment :
                enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId)) {
            enrollmentByCourse.putIfAbsent(enrollment.getLmsCourseId(), enrollment);
        }

        Optional<CandidateTargetEvaluationDto> evalOpt =
                candidatePublicService.getTargetEvaluation(
                        userId, path.getTargetType(), path.getTargetId());
        Map<Integer, CandidateTargetSkillDto> evalBySkill = new HashMap<>();
        List<LearningPathRadarSkillDto> radarSkills = List.of();
        if (evalOpt.isPresent()) {
            CandidateTargetEvaluationDto eval = evalOpt.get();
            for (CandidateTargetSkillDto skill : eval.skills()) {
                evalBySkill.put(skill.skillId(), skill);
            }
            radarSkills =
                    eval.skills().stream()
                            .map(
                                    s ->
                                            new LearningPathRadarSkillDto(
                                                    s.skillId(),
                                                    s.skillCode(),
                                                    s.skillName(),
                                                    s.required(),
                                                    s.current(),
                                                    s.gap(),
                                                    s.mandatory()))
                            .toList();
        }

        String targetCode;
        String targetName;
        int currentReadiness;
        if (evalOpt.isPresent()) {
            GapTargetDto target = evalOpt.get().target();
            targetCode = target.code();
            targetName = target.name();
            currentReadiness = evalOpt.get().readiness();
        } else {
            TargetKey key = new TargetKey(path.getTargetType(), path.getTargetId());
            TargetSummaryDto summary =
                    candidatePublicService.getTargetSummaries(List.of(key)).get(key);
            targetCode = summary != null ? summary.targetCode() : null;
            targetName =
                    summary != null
                            ? summary.targetName()
                            : path.getTargetType() + " #" + path.getTargetId();
            currentReadiness = path.getReadinessAtStart();
        }

        BigDecimal zeroGap = BigDecimal.ZERO.setScale(SCORE_SCALE, RoundingMode.HALF_UP);
        List<LearningPathStepDto> stepDtos = new ArrayList<>();
        int done = 0;
        for (LearningPathStep step : steps) {
            Enrollment enrollment = enrollmentByCourse.get(step.getLmsCourseId());
            LearningPathStepStatus derived =
                    enrollment == null
                            ? step.getStatus()
                            : enrollment.getStatus() == EnrollmentStatus.COMPLETED
                                    ? LearningPathStepStatus.DONE
                                    : LearningPathStepStatus.DOING;
            if (derived == LearningPathStepStatus.DONE) {
                done++;
            }
            SkillDto skill = catalogue.get(step.getSkillId());
            CandidateTargetSkillDto evalSkill = evalBySkill.get(step.getSkillId());
            SkillCourseMapping mapping = courseById.get(step.getLmsCourseId());

            BigDecimal gapAtStart = evalSkill != null ? evalSkill.gap() : zeroGap;
            String priority =
                    evalSkill == null || evalSkill.gap().signum() <= 0
                            ? GapPriority.LOW.name()
                            : GapAnalysisCalculator.priority(evalSkill.gap(), evalSkill.mandatory())
                                    .name();

            OffsetDateTime doneAt =
                    derived == LearningPathStepStatus.DONE
                            ? (step.getDoneAt() != null
                                    ? step.getDoneAt()
                                    : enrollment == null ? null : enrollment.getCompletedAt())
                            : step.getDoneAt();

            stepDtos.add(
                    new LearningPathStepDto(
                            step.getStepOrder(),
                            step.getSkillId(),
                            skill == null
                                    ? (evalSkill == null ? null : evalSkill.skillCode())
                                    : skill.code(),
                            skill == null
                                    ? (evalSkill == null ? null : evalSkill.skillName())
                                    : skill.name(),
                            gapAtStart,
                            priority,
                            step.getLmsCourseId(),
                            mapping == null ? null : mapping.getCourseName(),
                            derived.name(),
                            enrollment == null ? 0 : enrollment.getProgress(),
                            doneAt));
        }

        int completionPercent =
                steps.isEmpty()
                        ? (currentReadiness == 100 ? 100 : 0)
                        : (int) Math.round(100.0 * done / steps.size());

        List<LearningPathHistoryDto> history = loadArchivedHistory(userId);

        return new LearningPathResponse(
                path.getId(),
                path.getTargetType(),
                path.getTargetId(),
                targetCode,
                targetName,
                path.getStatus().name(),
                path.getReadinessAtStart(),
                currentReadiness,
                completionPercent,
                stepDtos,
                radarSkills,
                history,
                path.getCreatedAt());
    }

    private List<LearningPathHistoryDto> loadArchivedHistory(Long userId) {
        List<LearningPath> archived =
                learningPathRepository.findByUserIdAndStatusOrderByCreatedAtDescIdDesc(
                        userId, LearningPathStatus.ARCHIVED);
        if (archived.isEmpty()) {
            return List.of();
        }

        List<Long> archivedIds = archived.stream().map(LearningPath::getId).toList();
        Map<Long, List<LearningPathStep>> stepsByPathId = new HashMap<>();
        for (LearningPathStep step : learningPathStepRepository.findByPathIdIn(archivedIds)) {
            stepsByPathId.computeIfAbsent(step.getPathId(), id -> new ArrayList<>()).add(step);
        }

        List<TargetKey> targetKeys =
                archived.stream()
                        .map(p -> new TargetKey(p.getTargetType(), p.getTargetId()))
                        .distinct()
                        .toList();
        Map<TargetKey, TargetSummaryDto> summaries =
                candidatePublicService.getTargetSummaries(targetKeys);

        List<LearningPathHistoryDto> history = new ArrayList<>(archived.size());
        for (LearningPath p : archived) {
            List<LearningPathStep> stepsOfP = stepsByPathId.getOrDefault(p.getId(), List.of());
            int stepCount = stepsOfP.size();
            int completedSteps =
                    (int)
                            stepsOfP.stream()
                                    .filter(s -> s.getStatus() == LearningPathStepStatus.DONE)
                                    .count();
            int completionPercent =
                    stepCount == 0
                            ? (p.getReadinessAtStart() == 100 ? 100 : 0)
                            : (int) Math.round(100.0 * completedSteps / stepCount);
            TargetKey key = new TargetKey(p.getTargetType(), p.getTargetId());
            TargetSummaryDto summary = summaries.get(key);
            String targetCode = summary != null ? summary.targetCode() : null;
            String targetName =
                    summary != null
                            ? summary.targetName()
                            : p.getTargetType() + " #" + p.getTargetId();
            history.add(
                    new LearningPathHistoryDto(
                            p.getId(),
                            p.getTargetType(),
                            p.getTargetId(),
                            targetCode,
                            targetName,
                            p.getStatus().name(),
                            p.getReadinessAtStart(),
                            completionPercent,
                            stepCount,
                            completedSteps,
                            p.getCreatedAt(),
                            p.getUpdatedAt()));
        }
        return List.copyOf(history);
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
