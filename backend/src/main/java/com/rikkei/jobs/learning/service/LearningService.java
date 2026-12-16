package com.rikkei.jobs.learning.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.learning.dto.CourseSuggestionsResponse;
import com.rikkei.jobs.learning.dto.EnrollCourseRequest;
import com.rikkei.jobs.learning.dto.EnrollmentDto;
import com.rikkei.jobs.learning.dto.EnrollmentRefreshResponse;
import com.rikkei.jobs.learning.dto.LearningPathResponse;
import com.rikkei.jobs.learning.dto.SkillCourseSuggestionDto;
import com.rikkei.jobs.learning.dto.SuggestedCourseDto;
import com.rikkei.jobs.learning.model.Enrollment;
import com.rikkei.jobs.learning.model.EnrollmentStatus;
import com.rikkei.jobs.learning.model.SkillCourseMapping;
import com.rikkei.jobs.learning.service.LearningPersistenceService.LmsEnrollmentSnapshot;
import com.rikkei.jobs.learning.service.LearningPersistenceService.RefreshSyncOutcome;
import com.rikkei.jobs.learning.service.LearningPersistenceService.SuggestionContext;
import java.math.BigDecimal;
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

/**
 * DT-02: supplementary course suggestions derived from the DT-01 skill gap, LMS enrollment
 * tracking, and course-completion evidence that feeds the verified skill score. DT-03: the ordered
 * supplementary learning path generated from the same gap plus the DT-02 suggestions.
 *
 * <p>No {@code @Transactional} boundary is placed on this service so external HTTP calls to LMS
 * always run outside database transactions (Rule 13); persistence runs in {@link
 * LearningPersistenceService}.
 */
@Service
public class LearningService {

    private static final Logger log = LoggerFactory.getLogger(LearningService.class);
    private static final int MAX_COURSE_ID_LENGTH = 100;
    private static final int MAX_PROGRESS = 100;

    private final LearningPersistenceService persistenceService;
    private final CandidatePublicService candidatePublicService;
    private final IdentityPublicService identityPublicService;
    private final ExternalApiClient externalApiClient;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public LearningService(
            LearningPersistenceService persistenceService,
            CandidatePublicService candidatePublicService,
            IdentityPublicService identityPublicService,
            ExternalApiClient externalApiClient,
            ObjectMapper objectMapper,
            Clock clock) {
        this.persistenceService = persistenceService;
        this.candidatePublicService = candidatePublicService;
        this.identityPublicService = identityPublicService;
        this.externalApiClient = externalApiClient;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    /**
     * Suggests mapped courses for every missing skill of the saved target, keeping only courses
     * whose level band contains the candidate current proficiency band and whose course exists in
     * the live LMS catalog (with safe fallback to local mappings when LMS is unavailable).
     */
    public CourseSuggestionsResponse suggestCourses(Long userId) {
        List<CandidateMissingSkillDto> missing = candidatePublicService.getMissingSkills(userId);
        if (missing.isEmpty()) {
            return new CourseSuggestionsResponse(List.of());
        }

        List<Integer> skillIds = missing.stream().map(CandidateMissingSkillDto::skillId).toList();
        SuggestionContext context = persistenceService.loadSuggestionContext(userId, skillIds);
        if (context.mappings().isEmpty()) {
            return new CourseSuggestionsResponse(List.of());
        }

        Optional<Map<String, Set<String>>> liveCatalog = fetchLiveLmsCatalog();

        Map<Integer, List<SkillCourseMapping>> mappingsBySkill = new HashMap<>();
        for (SkillCourseMapping mapping : context.mappings()) {
            mappingsBySkill
                    .computeIfAbsent(mapping.getSkillId(), key -> new ArrayList<>())
                    .add(mapping);
        }

        Map<String, Enrollment> enrolledByCourse = new HashMap<>();
        for (Enrollment enrollment : context.enrollments()) {
            enrolledByCourse.put(enrollment.getLmsCourseId(), enrollment);
        }

        List<SkillCourseSuggestionDto> skills = new ArrayList<>();
        for (CandidateMissingSkillDto skill : missing) {
            List<SuggestedCourseDto> courses =
                    mappingsBySkill.getOrDefault(skill.skillId(), List.of()).stream()
                            .filter(mapping -> isLevelApplicable(mapping, skill.currentLevel()))
                            .filter(
                                    mapping ->
                                            matchesLiveCatalog(
                                                    mapping, skill.skillCode(), liveCatalog))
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
     * DT-03: generates the supplementary roadmap from the saved DT-01 target and DT-02 courses. The
     * optional live LMS catalog is fetched strictly outside any DB transaction, and the gap
     * snapshot is read inside {@link LearningPersistenceService#saveGeneratedPath} under the
     * per-candidate advisory lock to eliminate TOCTOU races.
     */
    public LearningPathResponse generateLearningPath(Long userId) {
        Optional<Map<String, Set<String>>> liveCatalog = fetchLiveLmsCatalog();
        return persistenceService.saveGeneratedPath(userId, liveCatalog, OffsetDateTime.now(clock));
    }

    /** DT-03: reads the ACTIVE path with steps, radar comparison, and archived history. */
    public LearningPathResponse getLearningPath(Long userId) {
        return persistenceService.getLearningPath(userId);
    }

    /** Returns the tracked enrollments of the candidate, newest first. */
    public List<EnrollmentDto> listEnrollments(Long userId) {
        return persistenceService.findEnrollments(userId).stream()
                .map(LearningService::toEnrollmentDto)
                .toList();
    }

    /**
     * Enrolls the candidate in a suggested course. The local duplicate check and the unique
     * constraint both answer {@code 409 ALREADY_ENROLLED}; the LMS call happens outside any
     * database transaction before any local row is written so an LMS failure persists nothing.
     */
    public EnrollmentDto enroll(Long userId, EnrollCourseRequest request) {
        if (userId == null || userId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }
        if (request == null || request.lmsCourseId() == null || request.lmsCourseId().isBlank()) {
            throw new ValidationException("Mã khoá học không được để trống");
        }
        String lmsCourseId = request.lmsCourseId().trim();
        if (lmsCourseId.length() > MAX_COURSE_ID_LENGTH) {
            throw new ValidationException("Mã khoá học tối đa 100 ký tự");
        }
        Integer skillId = request.skillId();
        if (skillId == null || skillId <= 0) {
            throw new ValidationException("ID kỹ năng phải là số dương");
        }

        if (!persistenceService.isCourseMappedToSkill(skillId, lmsCourseId)) {
            throw new ValidationException("Khoá học không thuộc kỹ năng còn thiếu đã chọn");
        }

        if (persistenceService.existsEnrollment(userId, lmsCourseId)) {
            throw new ConflictException("ALREADY_ENROLLED", "Sinh viên đã ghi danh khoá học này");
        }

        String lmsUserId = requireLmsUserId(userId);
        try {
            externalApiClient.enrollCourse(lmsUserId, lmsCourseId);
        } catch (ConflictException ex) {
            throw new ConflictException("ALREADY_ENROLLED", "Sinh viên đã ghi danh khoá học này");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        Enrollment enrollment =
                persistenceService.saveNewEnrollment(userId, lmsCourseId, skillId, now);
        return toEnrollmentDto(enrollment);
    }

    /**
     * Pulls LMS progress for every tracked enrollment outside any transaction, then updates
     * enrollments and records completion evidence atomically inside {@link
     * LearningPersistenceService#applySyncedSnapshots}.
     */
    public EnrollmentRefreshResponse refresh(Long userId) {
        List<Enrollment> existing = persistenceService.findEnrollments(userId);
        if (existing.isEmpty()) {
            return new EnrollmentRefreshResponse(0, 0, 0, List.of(), List.of());
        }

        String lmsUserId = requireLmsUserId(userId);
        List<LmsEnrollmentSnapshot> snapshots =
                parseEnrollments(externalApiClient.getEnrollments(lmsUserId));
        Map<String, LmsEnrollmentSnapshot> byCourse = new LinkedHashMap<>();
        for (LmsEnrollmentSnapshot snapshot : snapshots) {
            byCourse.put(snapshot.courseId(), snapshot);
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        RefreshSyncOutcome syncOutcome =
                persistenceService.applySyncedSnapshots(userId, byCourse, now);

        List<EnrollmentDto> refreshed =
                syncOutcome.enrollments().stream().map(LearningService::toEnrollmentDto).toList();
        return new EnrollmentRefreshResponse(
                syncOutcome.checked(),
                syncOutcome.updated(),
                syncOutcome.completed(),
                refreshed,
                syncOutcome.deltas());
    }

    private Optional<Map<String, Set<String>>> fetchLiveLmsCatalog() {
        String json;
        try {
            json = externalApiClient.getCourses(null);
        } catch (ExternalUnavailableException ex) {
            log.warn(
                    "LMS course catalog unavailable when building suggestions, falling back to local mappings: {}",
                    ex.getMessage());
            return Optional.empty();
        }
        if (json == null || json.isBlank()) {
            log.warn("LMS course catalog returned empty payload, falling back to local mappings");
            return Optional.empty();
        }
        try {
            JsonNode root = objectMapper.readTree(json);
            if (root == null || !root.isArray()) {
                log.warn(
                        "LMS course catalog payload is not a JSON array, falling back to local mappings");
                return Optional.empty();
            }
            Map<String, Set<String>> catalog = new LinkedHashMap<>();
            for (JsonNode courseNode : root) {
                if (courseNode == null || !courseNode.isObject()) {
                    continue;
                }
                String courseId = textOrNull(courseNode.get("courseId"));
                if (courseId == null || courseId.isBlank()) {
                    continue;
                }
                Set<String> courseSkills = new HashSet<>();
                JsonNode skillsNode = courseNode.get("skills");
                if (skillsNode != null && skillsNode.isArray()) {
                    for (JsonNode skillNode : skillsNode) {
                        String code = textOrNull(skillNode);
                        if (code != null && !code.isBlank()) {
                            courseSkills.add(code.trim().toUpperCase());
                        }
                    }
                }
                catalog.put(courseId.trim(), Set.copyOf(courseSkills));
            }
            return Optional.of(Map.copyOf(catalog));
        } catch (Exception ex) {
            log.warn(
                    "Failed to parse LMS course catalog payload, falling back to local mappings: {}",
                    ex.getMessage());
            return Optional.empty();
        }
    }

    static boolean matchesLiveCatalog(
            SkillCourseMapping mapping,
            String skillCode,
            Optional<Map<String, Set<String>>> liveCatalog) {
        if (liveCatalog.isEmpty()) {
            return true;
        }
        Set<String> catalogSkills = liveCatalog.get().get(mapping.getLmsCourseId());
        if (catalogSkills == null) {
            return false;
        }
        if (catalogSkills.isEmpty() || skillCode == null || skillCode.isBlank()) {
            return true;
        }
        return catalogSkills.contains(skillCode.trim().toUpperCase());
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

    static boolean isLevelApplicable(SkillCourseMapping mapping, String currentLevel) {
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
}
