package com.rikkei.jobs.learning.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto;
import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.dto.GapTargetDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.learning.dto.CourseSuggestionsResponse;
import com.rikkei.jobs.learning.dto.EnrollCourseRequest;
import com.rikkei.jobs.learning.dto.EnrollmentDto;
import com.rikkei.jobs.learning.dto.EnrollmentRefreshResponse;
import com.rikkei.jobs.learning.dto.EnrollmentRefreshResponse.SkillScoreDeltaDto;
import com.rikkei.jobs.learning.dto.LearningPathResponse;
import com.rikkei.jobs.learning.dto.LearningPathStepDto;
import com.rikkei.jobs.learning.dto.SkillCourseSuggestionDto;
import com.rikkei.jobs.learning.dto.SuggestedCourseDto;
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
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * DT-02: supplementary course suggestions derived from the DT-01 skill gap, LMS enrollment
 * tracking, and course-completion evidence that feeds the verified skill score. DT-03: the ordered
 * supplementary learning path generated from the same gap plus the DT-02 suggestions.
 */
@Service
@Transactional(readOnly = true)
public class LearningService {

    private static final Logger log = LoggerFactory.getLogger(LearningService.class);
    private static final BigDecimal SCORE_SCALE_FACTOR = BigDecimal.TEN;
    private static final int SCORE_SCALE = 2;
    private static final int MAX_PROGRESS = 100;
    private static final int MAX_COURSES_PER_SKILL = 2;
    private static final String LEARNING_PATH_NOT_FOUND = "Chưa có lộ trình học bổ sung";

    private final SkillCourseMappingRepository mappingRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final LearningPathRepository learningPathRepository;
    private final LearningPathStepRepository learningPathStepRepository;
    private final CandidatePublicService candidatePublicService;
    private final IdentityPublicService identityPublicService;
    private final SkillCatalogService skillCatalogService;
    private final ExternalApiClient externalApiClient;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public LearningService(
            SkillCourseMappingRepository mappingRepository,
            EnrollmentRepository enrollmentRepository,
            LearningPathRepository learningPathRepository,
            LearningPathStepRepository learningPathStepRepository,
            CandidatePublicService candidatePublicService,
            IdentityPublicService identityPublicService,
            SkillCatalogService skillCatalogService,
            ExternalApiClient externalApiClient,
            ObjectMapper objectMapper,
            Clock clock) {
        this.mappingRepository = mappingRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.learningPathRepository = learningPathRepository;
        this.learningPathStepRepository = learningPathStepRepository;
        this.candidatePublicService = candidatePublicService;
        this.identityPublicService = identityPublicService;
        this.skillCatalogService = skillCatalogService;
        this.externalApiClient = externalApiClient;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    /**
     * Suggests mapped courses for every missing skill of the saved target, keeping only courses
     * whose level band contains the candidate current proficiency band.
     */
    public CourseSuggestionsResponse suggestCourses(Long userId) {
        List<CandidateMissingSkillDto> missing = candidatePublicService.getMissingSkills(userId);
        if (missing.isEmpty()) {
            return new CourseSuggestionsResponse(List.of());
        }

        List<Integer> skillIds = missing.stream().map(CandidateMissingSkillDto::skillId).toList();
        Map<Integer, List<SkillCourseMapping>> mappingsBySkill = new HashMap<>();
        for (SkillCourseMapping mapping : mappingRepository.findBySkillIdIn(skillIds)) {
            mappingsBySkill
                    .computeIfAbsent(mapping.getSkillId(), key -> new ArrayList<>())
                    .add(mapping);
        }

        Map<String, Enrollment> enrolledByCourse = new HashMap<>();
        for (Enrollment enrollment :
                enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId)) {
            enrolledByCourse.put(enrollment.getLmsCourseId(), enrollment);
        }

        List<SkillCourseSuggestionDto> skills = new ArrayList<>();
        for (CandidateMissingSkillDto skill : missing) {
            List<SuggestedCourseDto> courses =
                    mappingsBySkill.getOrDefault(skill.skillId(), List.of()).stream()
                            .filter(mapping -> isLevelApplicable(mapping, skill.currentLevel()))
                            .sorted(
                                    Comparator.comparing(
                                            SkillCourseMapping::getLmsCourseId,
                                            Comparator.nullsLast(Comparator.naturalOrder())))
                            .map(mapping -> toSuggestedCourse(mapping, enrolledByCourse))
                            .toList();
            if (courses.isEmpty()) {
                continue;
            }
            skills.add(
                    new SkillCourseSuggestionDto(
                            skill.skillId(),
                            skill.skillCode(),
                            skill.skillName(),
                            skill.required(),
                            skill.current(),
                            skill.gap(),
                            skill.priority().name(),
                            skill.currentLevel(),
                            courses));
        }
        return new CourseSuggestionsResponse(skills);
    }

    /**
     * DT-03: generates the supplementary roadmap from the saved DT-01 target and the DT-02 course
     * suggestions. Mandatory skills come first, then the largest gap, then skill code; each skill
     * contributes its first one or two level-applicable mapped courses and a course already used
     * for an earlier skill is not repeated. The previous ACTIVE path is archived; a candidate
     * without a target gets 404.
     */
    @Transactional(rollbackFor = Exception.class)
    public LearningPathResponse generateLearningPath(Long userId) {
        CandidateGapSnapshotDto snapshot = candidatePublicService.getGapSnapshot(userId);
        GapTargetDto target = snapshot.target();
        OffsetDateTime now = OffsetDateTime.now(clock);

        learningPathRepository
                .findByUserIdAndStatus(userId, LearningPathStatus.ACTIVE)
                .ifPresent(
                        previous -> {
                            previous.archive(now);
                            learningPathRepository.saveAndFlush(previous);
                        });

        LearningPath path =
                new LearningPath(userId, target.type(), target.id(), snapshot.readiness(), now);
        learningPathRepository.save(path);

        if (!snapshot.missingSkills().isEmpty()) {
            Map<Integer, List<SkillCourseMapping>> mappingsBySkill = applicableMappings(snapshot);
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
                    learningPathStepRepository.save(
                            new LearningPathStep(
                                    path,
                                    stepOrder,
                                    missing.skillId(),
                                    course.getLmsCourseId(),
                                    now));
                    taken++;
                }
            }
        }

        return getLearningPath(userId);
    }

    /**
     * DT-03: reads the ACTIVE path with steps derived live from the DT-02 enrollments — completion
     * percent plus the Dt-01 readiness now versus the readiness frozen at generation time.
     */
    public LearningPathResponse getLearningPath(Long userId) {
        LearningPath path =
                learningPathRepository
                        .findActiveWithStepsByUserId(userId, LearningPathStatus.ACTIVE)
                        .orElseThrow(() -> new ResourceNotFoundException(LEARNING_PATH_NOT_FOUND));
        return toLearningPathResponse(userId, path);
    }

    /** Returns the tracked enrollments of the candidate, newest first. */
    public List<EnrollmentDto> listEnrollments(Long userId) {
        return enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId).stream()
                .map(LearningService::toEnrollmentDto)
                .toList();
    }

    /**
     * Enrolls the candidate in a suggested course. The local duplicate check and the unique
     * constraint both answer {@code 409 ALREADY_ENROLLED}; the LMS call happens before any local
     * row is written so an LMS failure persists nothing.
     */
    @Transactional(rollbackFor = Exception.class)
    public EnrollmentDto enroll(Long userId, EnrollCourseRequest request) {
        String lmsCourseId = request.lmsCourseId().trim();
        Integer skillId = request.skillId();

        boolean mapped =
                mappingRepository.findBySkillId(skillId).stream()
                        .anyMatch(mapping -> mapping.getLmsCourseId().equals(lmsCourseId));
        if (!mapped) {
            throw new ValidationException("Khoá học không thuộc kỹ năng còn thiếu đã chọn");
        }

        if (enrollmentRepository.existsByUserIdAndLmsCourseId(userId, lmsCourseId)) {
            throw new ConflictException("ALREADY_ENROLLED", "Sinh viên đã ghi danh khoá học này");
        }

        String lmsUserId = requireLmsUserId(userId);
        try {
            externalApiClient.enrollCourse(lmsUserId, lmsCourseId);
        } catch (ConflictException ex) {
            throw new ConflictException("ALREADY_ENROLLED", "Sinh viên đã ghi danh khoá học này");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        Enrollment enrollment = new Enrollment(userId, lmsCourseId, skillId, now);
        enrollmentRepository.save(enrollment);
        return toEnrollmentDto(enrollment);
    }

    /**
     * Pulls LMS progress for every tracked enrollment, applies it locally, and records verified
     * skill evidence for courses completed in this run. Returns the refreshed state plus the
     * before/after verified score of every skill whose score was recomputed.
     */
    @Transactional(rollbackFor = Exception.class)
    public EnrollmentRefreshResponse refresh(Long userId) {
        List<Enrollment> enrollments =
                enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId);

        List<EnrollmentDto> unchanged =
                enrollments.stream().map(LearningService::toEnrollmentDto).toList();
        if (enrollments.isEmpty()) {
            return new EnrollmentRefreshResponse(0, 0, 0, unchanged, List.of());
        }

        String lmsUserId = requireLmsUserId(userId);
        List<LmsEnrollmentSnapshot> snapshots =
                parseEnrollments(externalApiClient.getEnrollments(lmsUserId));
        Map<String, LmsEnrollmentSnapshot> byCourse = new LinkedHashMap<>();
        for (LmsEnrollmentSnapshot snapshot : snapshots) {
            byCourse.put(snapshot.courseId(), snapshot);
        }

        Map<String, String> courseNames = courseNames(enrollments);
        Map<Integer, BigDecimal> verifiedBefore = verifiedScoresBySkill(userId);

        OffsetDateTime now = OffsetDateTime.now(clock);
        int checked = 0;
        int updated = 0;
        int completed = 0;
        List<Enrollment> completedNow = new ArrayList<>();

        for (Enrollment enrollment : enrollments) {
            LmsEnrollmentSnapshot snapshot = byCourse.get(enrollment.getLmsCourseId());
            if (snapshot == null) {
                continue;
            }
            checked++;
            EnrollmentStatus previousStatus = enrollment.getStatus();
            int previousProgress = enrollment.getProgress();
            BigDecimal previousScore = enrollment.getScore();

            BigDecimal reportedScore =
                    snapshot.score() == null
                            ? null
                            : snapshot.score()
                                    .multiply(SCORE_SCALE_FACTOR)
                                    .setScale(SCORE_SCALE, RoundingMode.HALF_UP)
                                    .min(new BigDecimal("100.00"));
            enrollment.applyProgress(snapshot.status(), snapshot.progress(), reportedScore, now);

            boolean changed =
                    enrollment.getStatus() != previousStatus
                            || enrollment.getProgress() != previousProgress
                            || !java.util.Objects.equals(enrollment.getScore(), previousScore);
            if (changed) {
                updated++;
            }
            if (previousStatus != EnrollmentStatus.COMPLETED
                    && enrollment.getStatus() == EnrollmentStatus.COMPLETED) {
                completed++;
            }
            // Re-record completion evidence on every refresh: the normalizer skips identical rows,
            // so a score that arrives after the completion status is still captured exactly once.
            if (enrollment.getStatus() == EnrollmentStatus.COMPLETED
                    && enrollment.getScore() != null) {
                completedNow.add(enrollment);
            }
            enrollmentRepository.save(enrollment);
        }

        boolean recomputed = false;
        if (!completedNow.isEmpty()) {
            syncCompletedPathSteps(userId, completedNow, now);
            for (Enrollment enrollment : completedNow) {
                if (enrollment.getScore() == null) {
                    continue;
                }
                BigDecimal rawScore =
                        enrollment.getScore().divide(SCORE_SCALE_FACTOR, 1, RoundingMode.HALF_UP);
                candidatePublicService.recordLmsCourseCompletion(
                        userId,
                        enrollment.getLmsCourseId(),
                        courseNames.get(enrollment.getLmsCourseId()),
                        rawScore,
                        now);
                recomputed = true;
            }
        }

        List<EnrollmentDto> refreshed =
                enrollments.stream().map(LearningService::toEnrollmentDto).toList();
        List<SkillScoreDeltaDto> deltas = new ArrayList<>();
        if (recomputed) {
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

        return new EnrollmentRefreshResponse(checked, updated, completed, refreshed, deltas);
    }

    /**
     * DT-03: stamps DONE (with the enrollment completion time) on every path step whose course was
     * completed in this refresh run. Reads stay derived from enrollments, so this only persists the
     * audit timestamp inside the same transaction.
     */
    private void syncCompletedPathSteps(
            Long userId, List<Enrollment> completedNow, OffsetDateTime now) {
        learningPathRepository
                .findByUserIdAndStatus(userId, LearningPathStatus.ACTIVE)
                .ifPresent(
                        active -> {
                            List<String> courseIds =
                                    completedNow.stream()
                                            .map(Enrollment::getLmsCourseId)
                                            .distinct()
                                            .toList();
                            Map<String, Enrollment> byCourse = new HashMap<>();
                            for (Enrollment enrollment : completedNow) {
                                byCourse.put(enrollment.getLmsCourseId(), enrollment);
                            }
                            for (LearningPathStep step :
                                    learningPathStepRepository.findByPathIdInAndLmsCourseIdIn(
                                            List.of(active.getId()), courseIds)) {
                                Enrollment enrollment = byCourse.get(step.getLmsCourseId());
                                step.syncWithEnrollment(
                                        LearningPathStepStatus.DONE,
                                        enrollment == null ? null : enrollment.getCompletedAt(),
                                        now);
                                learningPathStepRepository.save(step);
                            }
                        });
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

    private Map<String, String> courseNames(List<Enrollment> enrollments) {
        List<Integer> skillIds =
                enrollments.stream().map(Enrollment::getSkillId).distinct().toList();
        Map<String, String> names = new HashMap<>();
        if (skillIds.isEmpty()) {
            return names;
        }
        for (SkillCourseMapping mapping : mappingRepository.findBySkillIdIn(skillIds)) {
            names.put(mapping.getLmsCourseId(), mapping.getCourseName());
        }
        return names;
    }

    private List<LmsEnrollmentSnapshot> parseEnrollments(String json) {
        try {
            JsonNode root = objectMapper.readTree(json);
            if (root == null || !root.isArray()) {
                throw new ValidationException("Dữ liệu ghi danh LMS không hợp lệ");
            }
            List<LmsEnrollmentSnapshot> snapshots = new ArrayList<>();
            for (JsonNode node : root) {
                if (node == null || !node.isObject()) {
                    throw new ValidationException("Dữ liệu ghi danh LMS chứa phần tử không hợp lệ");
                }
                String courseId = textOrNull(node.get("courseId"));
                if (courseId == null || courseId.isBlank()) {
                    continue;
                }
                snapshots.add(
                        new LmsEnrollmentSnapshot(
                                courseId.trim(),
                                parseStatus(node.get("status")),
                                parseProgress(node.get("progress")),
                                parseScore(node.get("score"))));
            }
            return snapshots;
        } catch (ValidationException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ValidationException("Dữ liệu ghi danh LMS không hợp lệ");
        }
    }

    private static EnrollmentStatus parseStatus(JsonNode node) {
        String value = textOrNull(node);
        if (value == null) {
            return EnrollmentStatus.ENROLLED;
        }
        return switch (value.trim().toUpperCase()) {
            case "COMPLETED" -> EnrollmentStatus.COMPLETED;
            case "IN_PROGRESS" -> EnrollmentStatus.IN_PROGRESS;
            default -> EnrollmentStatus.ENROLLED;
        };
    }

    private static int parseProgress(JsonNode node) {
        if (node == null || node.isNull() || !node.isNumber()) {
            return 0;
        }
        return Math.max(0, Math.min(MAX_PROGRESS, node.asInt()));
    }

    private static BigDecimal parseScore(JsonNode node) {
        if (node == null || node.isNull() || !node.isNumber()) {
            return null;
        }
        return BigDecimal.valueOf(node.asDouble());
    }

    private static String textOrNull(JsonNode node) {
        if (node == null || node.isNull() || !node.isTextual()) {
            return null;
        }
        return node.asText();
    }

    private String requireLmsUserId(Long userId) {
        Optional<String> lmsUserId = identityPublicService.findLmsUserIdByUserId(userId);
        if (lmsUserId.isEmpty() || lmsUserId.get().isBlank()) {
            throw new ValidationException(
                    "Tài khoản chưa liên kết LMS nên không thể ghi danh khoá học");
        }
        return lmsUserId.get();
    }

    private static boolean isLevelApplicable(SkillCourseMapping mapping, String currentLevel) {
        if (currentLevel == null) {
            return true;
        }
        int current = levelRank(currentLevel);
        int from = levelRank(mapping.getLevelFrom());
        int to = levelRank(mapping.getLevelTo());
        return current >= from && current <= to;
    }

    private static int levelRank(String level) {
        if (level == null) {
            return 0;
        }
        return switch (level.trim().toUpperCase()) {
            case "INTERMEDIATE" -> 1;
            case "ADVANCED" -> 2;
            case "EXPERT" -> 3;
            default -> 0;
        };
    }

    private static SuggestedCourseDto toSuggestedCourse(
            SkillCourseMapping mapping, Map<String, Enrollment> enrolledByCourse) {
        Enrollment enrollment = enrolledByCourse.get(mapping.getLmsCourseId());
        return new SuggestedCourseDto(
                mapping.getLmsCourseId(),
                mapping.getCourseName(),
                mapping.getLessonHint(),
                mapping.getLevelFrom(),
                mapping.getLevelTo(),
                enrollment == null ? null : enrollment.getStatus().name(),
                enrollment == null ? 0 : enrollment.getProgress(),
                enrollment == null ? null : enrollment.getScore());
    }

    /**
     * DT-03 generation seam: mapped courses of every missing skill, filtered by the current
     * proficiency band exactly like DT-02 suggestions and ordered by LMS course id, capped at the
     * per-skill maximum.
     */
    private Map<Integer, List<SkillCourseMapping>> applicableMappings(
            CandidateGapSnapshotDto snapshot) {
        List<Integer> skillIds =
                snapshot.missingSkills().stream().map(CandidateMissingSkillDto::skillId).toList();
        Map<Integer, CandidateMissingSkillDto> missingBySkill = new HashMap<>();
        for (CandidateMissingSkillDto missing : snapshot.missingSkills()) {
            missingBySkill.put(missing.skillId(), missing);
        }
        Map<Integer, List<SkillCourseMapping>> bySkill = new HashMap<>();
        for (SkillCourseMapping mapping : mappingRepository.findBySkillIdIn(skillIds)) {
            CandidateMissingSkillDto missing = missingBySkill.get(mapping.getSkillId());
            if (missing == null || !isLevelApplicable(mapping, missing.currentLevel())) {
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

    private LearningPathResponse toLearningPathResponse(Long userId, LearningPath path) {
        List<LearningPathStep> steps =
                path.getSteps().stream()
                        .sorted(Comparator.comparingInt(LearningPathStep::getStepOrder))
                        .toList();
        if (steps.isEmpty() && path.getId() != null) {
            steps =
                    learningPathStepRepository
                            .findByPathIdOrderByStepOrderAsc(path.getId())
                            .stream()
                            .sorted(Comparator.comparingInt(LearningPathStep::getStepOrder))
                            .toList();
        }

        Map<Integer, SkillDto> catalogue =
                steps.isEmpty()
                        ? Map.of()
                        : skillCatalogService.findByIds(
                                steps.stream()
                                        .map(LearningPathStep::getSkillId)
                                        .distinct()
                                        .toList());
        Map<String, SkillCourseMapping> courseById = new HashMap<>();
        if (!steps.isEmpty()) {
            for (SkillCourseMapping mapping :
                    mappingRepository.findBySkillIdIn(
                            steps.stream().map(LearningPathStep::getSkillId).distinct().toList())) {
                courseById.putIfAbsent(mapping.getLmsCourseId(), mapping);
            }
        }
        Map<String, Enrollment> enrollmentByCourse = new HashMap<>();
        for (Enrollment enrollment :
                enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(userId)) {
            enrollmentByCourse.putIfAbsent(enrollment.getLmsCourseId(), enrollment);
        }
        CandidateGapSnapshotDto live =
                steps.isEmpty() ? null : candidatePublicService.getGapSnapshot(userId);
        Map<Integer, CandidateMissingSkillDto> liveBySkill = new HashMap<>();
        if (live != null) {
            for (CandidateMissingSkillDto missing : live.missingSkills()) {
                liveBySkill.put(missing.skillId(), missing);
            }
        }

        List<LearningPathStepDto> stepDtos = new ArrayList<>();
        int done = 0;
        for (LearningPathStep step : steps) {
            Enrollment enrollment = enrollmentByCourse.get(step.getLmsCourseId());
            LearningPathStepStatus derived =
                    enrollment == null
                            ? LearningPathStepStatus.PENDING
                            : enrollment.getStatus() == EnrollmentStatus.COMPLETED
                                    ? LearningPathStepStatus.DONE
                                    : LearningPathStepStatus.DOING;
            if (derived == LearningPathStepStatus.DONE) {
                done++;
            }
            SkillDto skill = catalogue.get(step.getSkillId());
            CandidateMissingSkillDto liveMissing = liveBySkill.get(step.getSkillId());
            SkillCourseMapping mapping = courseById.get(step.getLmsCourseId());
            stepDtos.add(
                    new LearningPathStepDto(
                            step.getStepOrder(),
                            step.getSkillId(),
                            skill == null ? null : skill.code(),
                            skill == null ? null : skill.name(),
                            liveMissing == null ? null : liveMissing.gap(),
                            liveMissing == null ? null : liveMissing.priority().name(),
                            step.getLmsCourseId(),
                            mapping == null ? null : mapping.getCourseName(),
                            derived.name(),
                            enrollment == null ? 0 : enrollment.getProgress(),
                            derived == LearningPathStepStatus.DONE
                                    ? (step.getDoneAt() != null
                                            ? step.getDoneAt()
                                            : enrollment == null
                                                    ? null
                                                    : enrollment.getCompletedAt())
                                    : step.getDoneAt()));
        }

        int completionPercent = steps.isEmpty() ? 0 : (int) Math.round(100.0 * done / steps.size());
        int currentReadiness =
                candidatePublicService.getReadinessForTarget(
                        userId, path.getTargetType(), path.getTargetId());
        return new LearningPathResponse(
                path.getId(),
                path.getTargetType(),
                path.getTargetId(),
                pathTargetCode(path, live),
                pathTargetName(path, live),
                path.getStatus().name(),
                path.getReadinessAtStart(),
                currentReadiness,
                completionPercent,
                stepDtos,
                path.getCreatedAt());
    }

    private static String pathTargetCode(LearningPath path, CandidateGapSnapshotDto live) {
        if (live != null
                && live.target().type().equals(path.getTargetType())
                && live.target().id().equals(path.getTargetId())) {
            return live.target().code();
        }
        return null;
    }

    private static String pathTargetName(LearningPath path, CandidateGapSnapshotDto live) {
        if (live != null
                && live.target().type().equals(path.getTargetType())
                && live.target().id().equals(path.getTargetId())) {
            return live.target().name();
        }
        return path.getTargetType() + " #" + path.getTargetId();
    }

    private static EnrollmentDto toEnrollmentDto(Enrollment enrollment) {
        return new EnrollmentDto(
                enrollment.getId(),
                enrollment.getLmsCourseId(),
                enrollment.getSkillId(),
                enrollment.getStatus().name(),
                enrollment.getProgress(),
                enrollment.getScore(),
                enrollment.getEnrolledAt(),
                enrollment.getCompletedAt());
    }

    private record LmsEnrollmentSnapshot(
            String courseId, EnrollmentStatus status, int progress, BigDecimal score) {}
}
