package com.rikkei.jobs.learning;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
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
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.config.JacksonConfig;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.learning.dto.CourseSuggestionsResponse;
import com.rikkei.jobs.learning.dto.EnrollCourseRequest;
import com.rikkei.jobs.learning.dto.EnrollmentDto;
import com.rikkei.jobs.learning.dto.EnrollmentRefreshResponse;
import com.rikkei.jobs.learning.dto.LearningPathResponse;
import com.rikkei.jobs.learning.dto.SkillCourseSuggestionDto;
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
import com.rikkei.jobs.learning.service.LearningPersistenceService;
import com.rikkei.jobs.learning.service.LearningService;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** DT-02 & DT-03 unit coverage: suggestions, enrollment, refresh, and learning path generation. */
@ExtendWith(MockitoExtension.class)
@DisplayName("LearningService DT-02 & DT-03 unit tests")
class LearningServiceTest {

    private static final long USER_ID = 1L;
    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-09T03:00:00Z"), ZoneOffset.UTC);

    @Mock private SkillCourseMappingRepository mappingRepository;
    @Mock private EnrollmentRepository enrollmentRepository;
    @Mock private LearningPathRepository learningPathRepository;
    @Mock private LearningPathStepRepository learningPathStepRepository;
    @Mock private CandidatePublicService candidatePublicService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private SkillCatalogService skillCatalogService;
    @Mock private ExternalApiClient externalApiClient;

    private final ObjectMapper objectMapper = new JacksonConfig().objectMapper();
    private LearningPersistenceService persistenceService;
    private LearningService service;

    @BeforeEach
    void setUp() {
        persistenceService =
                new LearningPersistenceService(
                        mappingRepository,
                        enrollmentRepository,
                        learningPathRepository,
                        learningPathStepRepository,
                        candidatePublicService,
                        skillCatalogService);
        service =
                new LearningService(
                        persistenceService,
                        candidatePublicService,
                        identityPublicService,
                        externalApiClient,
                        objectMapper,
                        FIXED_CLOCK);
    }

    private static CandidateMissingSkillDto missing(
            int skillId, String code, String level, BigDecimal current) {
        return new CandidateMissingSkillDto(
                skillId,
                code,
                code + " skill",
                new BigDecimal("70.00"),
                current,
                new BigDecimal("70.00").subtract(current),
                GapPriority.HIGH,
                level,
                true);
    }

    private static CandidateMissingSkillDto missingWith(
            int skillId, String code, BigDecimal gap, GapPriority priority, boolean mandatory) {
        return new CandidateMissingSkillDto(
                skillId,
                code,
                code + " skill",
                new BigDecimal("70.00"),
                new BigDecimal("70.00").subtract(gap),
                gap,
                priority,
                "BASIC",
                mandatory);
    }

    private CandidateGapSnapshotDto pathSnapshot(List<CandidateMissingSkillDto> missing) {
        return new CandidateGapSnapshotDto(
                new GapTargetDto(
                        "POSITION", 1L, "JAVA_BACKEND_FRESHER", "Java Backend Fresher", null),
                71,
                missing,
                List.of(9, 12));
    }

    private static CandidateTargetEvaluationDto targetEvaluation() {
        return new CandidateTargetEvaluationDto(
                new GapTargetDto(
                        "POSITION", 1L, "JAVA_BACKEND_FRESHER", "Java Backend Fresher", null),
                71,
                List.of(
                        new CandidateTargetSkillDto(
                                9,
                                "DOCKER",
                                "Docker",
                                new BigDecimal("70.00"),
                                new BigDecimal("10.00"),
                                new BigDecimal("60.00"),
                                true),
                        new CandidateTargetSkillDto(
                                12,
                                "LINUX",
                                "Linux",
                                new BigDecimal("70.00"),
                                new BigDecimal("30.00"),
                                new BigDecimal("40.00"),
                                false)));
    }

    private static SkillCourseMapping mapping(
            int skillId, String courseId, String name, String from, String to) throws Exception {
        var constructor = SkillCourseMapping.class.getDeclaredConstructor();
        constructor.setAccessible(true);
        SkillCourseMapping mapping = constructor.newInstance();
        set(mapping, "skillId", skillId);
        set(mapping, "lmsCourseId", courseId);
        set(mapping, "courseName", name);
        set(mapping, "lessonHint", "hint");
        set(mapping, "levelFrom", from);
        set(mapping, "levelTo", to);
        set(mapping, "createdAt", OffsetDateTime.now(FIXED_CLOCK));
        return mapping;
    }

    private static Enrollment enrollment(
            long id, String courseId, int skillId, EnrollmentStatus status, int progress)
            throws Exception {
        Enrollment enrollment =
                new Enrollment(USER_ID, courseId, skillId, OffsetDateTime.now(FIXED_CLOCK));
        set(enrollment, "id", id);
        set(enrollment, "status", status);
        set(enrollment, "progress", progress);
        return enrollment;
    }

    private static void set(Object target, String field, Object value) throws Exception {
        Field declared = target.getClass().getDeclaredField(field);
        declared.setAccessible(true);
        declared.set(target, value);
    }

    @Test
    @DisplayName("Suggestions group mapped courses by missing skill and filter by current level")
    void suggestionsFilteredByLevelBand() throws Exception {
        when(candidatePublicService.getMissingSkills(USER_ID))
                .thenReturn(
                        List.of(
                                missing(9, "DOCKER", "BASIC", BigDecimal.ZERO),
                                missing(1, "JAVA", "ADVANCED", new BigDecimal("50.00"))));
        when(mappingRepository.findBySkillIdIn(List.of(9, 1)))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE"),
                                mapping(
                                        1,
                                        "LMS-C-JAVA-02",
                                        "Java nâng cao",
                                        "INTERMEDIATE",
                                        "EXPERT"),
                                mapping(1, "LMS-C-JAVA-01", "Java cơ bản", "BASIC", "BASIC")));
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of());
        when(externalApiClient.getCourses(null))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"skills\":[\"DOCKER\"]},"
                                + "{\"courseId\":\"LMS-C-JAVA-02\",\"skills\":[\"JAVA\",\"OOP\"]},"
                                + "{\"courseId\":\"LMS-C-JAVA-01\",\"skills\":[\"JAVA\"]}]");

        CourseSuggestionsResponse response = service.suggestCourses(USER_ID);

        assertEquals(2, response.skills().size());
        SkillCourseSuggestionDto docker = response.skills().get(0);
        assertEquals("DOCKER", docker.skillCode());
        assertEquals(1, docker.courses().size());
        assertNull(docker.courses().get(0).enrollmentStatus());
        assertEquals(0, docker.courses().get(0).progress());

        SkillCourseSuggestionDto java = response.skills().get(1);
        assertEquals("JAVA", java.skillCode());
        assertEquals(1, java.courses().size(), "BASIC-only Java course must be filtered out");
        assertEquals("LMS-C-JAVA-02", java.courses().get(0).lmsCourseId());
    }

    @Test
    @DisplayName("Suggestions expose current enrollment status and progress")
    void suggestionsIncludeEnrollmentState() throws Exception {
        when(candidatePublicService.getMissingSkills(USER_ID))
                .thenReturn(List.of(missing(9, "DOCKER", "BASIC", BigDecimal.ZERO)));
        when(mappingRepository.findBySkillIdIn(List.of(9)))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(
                        List.of(
                                enrollment(
                                        5,
                                        "LMS-C-DOCKER-01",
                                        9,
                                        EnrollmentStatus.IN_PROGRESS,
                                        40)));
        when(externalApiClient.getCourses(null))
                .thenReturn("[{\"courseId\":\"LMS-C-DOCKER-01\",\"skills\":[\"DOCKER\"]}]");

        CourseSuggestionsResponse response = service.suggestCourses(USER_ID);

        var course = response.skills().get(0).courses().get(0);
        assertEquals("IN_PROGRESS", course.enrollmentStatus());
        assertEquals(40, course.progress());
    }

    @Test
    @DisplayName("Suggestions are empty when the candidate has no missing skill or no mapping")
    void suggestionsEmptyWithoutDeficitsOrMappings() {
        when(candidatePublicService.getMissingSkills(USER_ID)).thenReturn(List.of());
        assertTrue(service.suggestCourses(USER_ID).skills().isEmpty());

        when(candidatePublicService.getMissingSkills(USER_ID))
                .thenReturn(List.of(missing(9, "DOCKER", "BASIC", BigDecimal.ZERO)));
        when(mappingRepository.findBySkillIdIn(List.of(9))).thenReturn(List.of());
        assertTrue(service.suggestCourses(USER_ID).skills().isEmpty());
    }

    @Test
    @DisplayName("Enrolling a course outside the selected skill mapping is rejected with 400")
    void enrollRejectsUnmappedCourse() {
        when(mappingRepository.findBySkillId(9)).thenReturn(List.of());

        ValidationException ex =
                assertThrows(
                        ValidationException.class,
                        () ->
                                service.enroll(
                                        USER_ID, new EnrollCourseRequest("LMS-C-DOCKER-01", 9)));
        assertEquals("Khoá học không thuộc kỹ năng còn thiếu đã chọn", ex.getMessage());
        verifyNoInteractions(externalApiClient, enrollmentRepository);
    }

    @Test
    @DisplayName("A local duplicate answers 409 ALREADY_ENROLLED before calling the LMS")
    void enrollRejectsLocalDuplicate() throws Exception {
        when(mappingRepository.findBySkillId(9))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.existsByUserIdAndLmsCourseId(USER_ID, "LMS-C-DOCKER-01"))
                .thenReturn(true);

        ConflictException ex =
                assertThrows(
                        ConflictException.class,
                        () ->
                                service.enroll(
                                        USER_ID, new EnrollCourseRequest("LMS-C-DOCKER-01", 9)));
        assertEquals("ALREADY_ENROLLED", ex.getCode());
        verify(enrollmentRepository, never()).save(any());
        verify(enrollmentRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("An LMS 409 duplicate answers 409 ALREADY_ENROLLED and persists nothing")
    void enrollMapsLmsConflictToAlreadyEnrolled() throws Exception {
        when(mappingRepository.findBySkillId(9))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.existsByUserIdAndLmsCourseId(USER_ID, "LMS-C-DOCKER-01"))
                .thenReturn(false);
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.enrollCourse("lms-student-01", "LMS-C-DOCKER-01"))
                .thenThrow(new ConflictException("CONFLICT", "duplicate"));

        ConflictException ex =
                assertThrows(
                        ConflictException.class,
                        () ->
                                service.enroll(
                                        USER_ID, new EnrollCourseRequest("LMS-C-DOCKER-01", 9)));
        assertEquals("ALREADY_ENROLLED", ex.getCode());
        verify(enrollmentRepository, never()).save(any());
        verify(enrollmentRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("An LMS outage propagates 503 and persists nothing")
    void enrollPropagatesLmsOutageWithoutPersisting() throws Exception {
        when(mappingRepository.findBySkillId(9))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.existsByUserIdAndLmsCourseId(USER_ID, "LMS-C-DOCKER-01"))
                .thenReturn(false);
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.enrollCourse("lms-student-01", "LMS-C-DOCKER-01"))
                .thenThrow(new ExternalUnavailableException("down"));

        assertThrows(
                ExternalUnavailableException.class,
                () -> service.enroll(USER_ID, new EnrollCourseRequest("LMS-C-DOCKER-01", 9)));
        verify(enrollmentRepository, never()).save(any());
        verify(enrollmentRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("A successful enrollment is stored as ENROLLED with zero progress")
    void enrollPersistsEnrolled() throws Exception {
        when(mappingRepository.findBySkillId(9))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.existsByUserIdAndLmsCourseId(USER_ID, "LMS-C-DOCKER-01"))
                .thenReturn(false);
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.enrollCourse("lms-student-01", "LMS-C-DOCKER-01")).thenReturn("{}");
        when(enrollmentRepository.saveAndFlush(any(Enrollment.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());

        EnrollmentDto dto = service.enroll(USER_ID, new EnrollCourseRequest("LMS-C-DOCKER-01", 9));

        ArgumentCaptor<Enrollment> captor = ArgumentCaptor.forClass(Enrollment.class);
        InOrder order =
                inOrder(
                        externalApiClient,
                        candidatePublicService,
                        enrollmentRepository,
                        learningPathRepository);
        order.verify(externalApiClient).enrollCourse("lms-student-01", "LMS-C-DOCKER-01");
        order.verify(candidatePublicService).acquireCandidateSkillLock(USER_ID);
        order.verify(enrollmentRepository).saveAndFlush(captor.capture());
        order.verify(learningPathRepository)
                .findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE);
        assertEquals("ENROLLED", dto.status());
        assertEquals(0, dto.progress());
        assertEquals("LMS-C-DOCKER-01", captor.getValue().getLmsCourseId());
        assertEquals(9, captor.getValue().getSkillId());
    }

    @Test
    @DisplayName("Refresh without enrollments never calls the LMS")
    void refreshWithoutEnrollmentsIsNoOp() {
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of());

        EnrollmentRefreshResponse response = service.refresh(USER_ID);

        assertEquals(0, response.checked());
        assertEquals(0, response.updated());
        verifyNoInteractions(externalApiClient);
        verify(candidatePublicService, never())
                .recordLmsCourseCompletion(anyLong(), anyString(), any(), any(), any());
    }

    @Test
    @DisplayName("Refresh marks progress only as IN_PROGRESS without completion evidence")
    void refreshTracksInProgress() throws Exception {
        Enrollment enrollment = enrollment(5, "LMS-C-DOCKER-01", 9, EnrollmentStatus.ENROLLED, 0);
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of(enrollment));
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.getEnrollments("lms-student-01"))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":40,\"score\":null,"
                                + "\"status\":\"IN_PROGRESS\"}]");
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());

        EnrollmentRefreshResponse response = service.refresh(USER_ID);

        assertEquals(1, response.checked());
        assertEquals(1, response.updated());
        assertEquals(0, response.completed());
        assertEquals(EnrollmentStatus.IN_PROGRESS, enrollment.getStatus());
        assertEquals(40, enrollment.getProgress());
        verify(candidatePublicService, never())
                .recordLmsCourseCompletion(anyLong(), anyString(), any(), any(), any());
    }

    @Test
    @DisplayName("A completed scored course records evidence with the raw 0-10 score and deltas")
    void refreshCompletionRecordsEvidenceAndDeltas() throws Exception {
        Enrollment enrollment =
                enrollment(5, "LMS-C-DOCKER-01", 9, EnrollmentStatus.IN_PROGRESS, 80);
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of(enrollment));
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.getEnrollments("lms-student-01"))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":9.2,"
                                + "\"status\":\"COMPLETED\"}]");
        when(mappingRepository.findBySkillIdIn(List.of(9)))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());
        when(candidatePublicService.getVerifiedSkillScores(USER_ID))
                .thenReturn(
                        List.of(
                                new CandidateSkillScoreDto("DOCKER", 0),
                                new CandidateSkillScoreDto("LINUX", 28)))
                .thenReturn(
                        List.of(
                                new CandidateSkillScoreDto("DOCKER", 92),
                                new CandidateSkillScoreDto("LINUX", 30)));
        when(skillCatalogService.findByIds(any()))
                .thenReturn(
                        Map.of(
                                9, new SkillDto(9, "DOCKER", "Docker", "DEVOPS"),
                                12, new SkillDto(12, "LINUX", "Linux", "DEVOPS")));
        when(skillCatalogService.findByCodes(List.of("DOCKER", "LINUX")))
                .thenReturn(
                        Map.of(
                                "DOCKER", new SkillDto(9, "DOCKER", "Docker", "DEVOPS"),
                                "LINUX", new SkillDto(12, "LINUX", "Linux", "DEVOPS")));

        EnrollmentRefreshResponse response = service.refresh(USER_ID);

        assertEquals(1, response.completed());
        assertEquals(EnrollmentStatus.COMPLETED, enrollment.getStatus());
        assertEquals(0, new BigDecimal("92.00").compareTo(enrollment.getScore()));
        InOrder order = inOrder(candidatePublicService, enrollmentRepository);
        order.verify(candidatePublicService).acquireCandidateSkillLock(USER_ID);
        order.verify(enrollmentRepository).findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID);
        verify(candidatePublicService)
                .recordLmsCourseCompletion(
                        eq(USER_ID),
                        eq("LMS-C-DOCKER-01"),
                        eq("Docker căn bản"),
                        eq(new BigDecimal("9.2000")),
                        any(OffsetDateTime.class));
        assertEquals(2, response.skillDeltas().size(), "deltas=" + response.skillDeltas());
        assertEquals(
                new BigDecimal("92.00"),
                response.skillDeltas().get(0).after(),
                "deltas are sorted by skill code; DOCKER first");
        assertEquals("DOCKER", response.skillDeltas().get(0).skillCode());
        assertEquals(
                0,
                BigDecimal.ZERO.compareTo(response.skillDeltas().get(0).before()),
                "before is the zero baseline");
    }

    @Test
    @DisplayName("Refresh tolerates a malformed LMS payload with a 400 validation error")
    void refreshRejectsMalformedPayload() throws Exception {
        Enrollment enrollment = enrollment(5, "LMS-C-DOCKER-01", 9, EnrollmentStatus.ENROLLED, 0);
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of(enrollment));
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.getEnrollments("lms-student-01")).thenReturn("{\"not\":\"array\"}");

        assertThrows(ValidationException.class, () -> service.refresh(USER_ID));
    }

    @Test
    @DisplayName("Enrollment progress is monotonic and completion is stamped once")
    void enrollmentProgressSemantics() throws Exception {
        Enrollment enrollment = enrollment(5, "LMS-C-DOCKER-01", 9, EnrollmentStatus.ENROLLED, 0);
        OffsetDateTime now = OffsetDateTime.now(FIXED_CLOCK);

        enrollment.applyProgress(EnrollmentStatus.IN_PROGRESS, 40, new BigDecimal("50.00"), now);
        assertEquals(EnrollmentStatus.IN_PROGRESS, enrollment.getStatus());
        assertEquals(40, enrollment.getProgress());

        enrollment.applyProgress(EnrollmentStatus.ENROLLED, 10, null, now);
        assertEquals(40, enrollment.getProgress(), "progress never regresses");
        assertEquals(0, new BigDecimal("50.00").compareTo(enrollment.getScore()));

        enrollment.applyProgress(EnrollmentStatus.COMPLETED, 100, new BigDecimal("92.00"), now);
        assertEquals(EnrollmentStatus.COMPLETED, enrollment.getStatus());
        OffsetDateTime firstCompletion = enrollment.getCompletedAt();
        assertEquals(now, firstCompletion);

        enrollment.applyProgress(EnrollmentStatus.IN_PROGRESS, 30, null, now.plusHours(1));
        assertEquals(EnrollmentStatus.COMPLETED, enrollment.getStatus());
        assertEquals(firstCompletion, enrollment.getCompletedAt(), "completedAt is stamped once");
    }

    @Test
    @DisplayName(
            "LearningService keeps HTTP calls outside @Transactional and repositories omit @Repository")
    void architectureBoundariesHold() throws NoSuchMethodException {
        assertNull(
                LearningService.class.getAnnotation(Transactional.class),
                "LearningService must not open class-level @Transactional around HTTP calls");
        for (Method method : LearningService.class.getDeclaredMethods()) {
            assertNull(
                    method.getAnnotation(Transactional.class),
                    "LearningService." + method.getName() + " must not declare @Transactional");
        }
        assertNull(EnrollmentRepository.class.getAnnotation(Repository.class));
        assertNull(SkillCourseMappingRepository.class.getAnnotation(Repository.class));
        assertNull(LearningPathRepository.class.getAnnotation(Repository.class));
        assertNull(LearningPathStepRepository.class.getAnnotation(Repository.class));
        Transactional applyTx =
                LearningPersistenceService.class
                        .getDeclaredMethod(
                                "applySyncedSnapshots", Long.class, Map.class, OffsetDateTime.class)
                        .getAnnotation(Transactional.class);
        assertTrue(applyTx != null && !applyTx.readOnly());
        Transactional generateTx =
                LearningPersistenceService.class
                        .getDeclaredMethod(
                                "saveGeneratedPath",
                                Long.class,
                                Optional.class,
                                OffsetDateTime.class)
                        .getAnnotation(Transactional.class);
        assertTrue(generateTx != null && !generateTx.readOnly());
    }

    @Test
    @DisplayName("Suggestions filter mapped courses against live GET /lms/courses catalog")
    void suggestionsFilterAgainstLiveLmsCatalog() throws Exception {
        when(candidatePublicService.getMissingSkills(USER_ID))
                .thenReturn(List.of(missing(9, "DOCKER", "BASIC", BigDecimal.ZERO)));
        when(mappingRepository.findBySkillIdIn(List.of(9)))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE"),
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-RETIRED",
                                        "Docker cũ",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of());
        when(externalApiClient.getCourses(null))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"name\":\"Docker căn bản\","
                                + "\"skills\":[\"DOCKER\",\"LINUX\"]}]");

        CourseSuggestionsResponse response = service.suggestCourses(USER_ID);

        verify(externalApiClient).getCourses(null);
        assertEquals(1, response.skills().size());
        assertEquals(1, response.skills().get(0).courses().size());
        assertEquals("LMS-C-DOCKER-01", response.skills().get(0).courses().get(0).lmsCourseId());
    }

    @Test
    @DisplayName("Suggestions fall back to local mappings when GET /lms/courses is unavailable")
    void suggestionsFallbackWhenLmsCatalogUnavailable() throws Exception {
        when(candidatePublicService.getMissingSkills(USER_ID))
                .thenReturn(List.of(missing(9, "DOCKER", "BASIC", BigDecimal.ZERO)));
        when(mappingRepository.findBySkillIdIn(List.of(9)))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of());
        when(externalApiClient.getCourses(null))
                .thenThrow(new ExternalUnavailableException("LMS offline"));

        CourseSuggestionsResponse response = service.suggestCourses(USER_ID);

        assertEquals(1, response.skills().size());
        assertEquals("LMS-C-DOCKER-01", response.skills().get(0).courses().get(0).lmsCourseId());
    }

    @Test
    @DisplayName("Concurrent DB unique violation on saveAndFlush maps to 409 ALREADY_ENROLLED")
    void enrollTranslatesUniqueConstraintRaceToAlreadyEnrolled() throws Exception {
        when(mappingRepository.findBySkillId(9))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(enrollmentRepository.existsByUserIdAndLmsCourseId(USER_ID, "LMS-C-DOCKER-01"))
                .thenReturn(false);
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.enrollCourse("lms-student-01", "LMS-C-DOCKER-01")).thenReturn("{}");
        when(enrollmentRepository.saveAndFlush(any(Enrollment.class)))
                .thenThrow(new DataIntegrityViolationException("uq_enrollments_user_course"));

        ConflictException ex =
                assertThrows(
                        ConflictException.class,
                        () ->
                                service.enroll(
                                        USER_ID, new EnrollCourseRequest("LMS-C-DOCKER-01", 9)));
        assertEquals("ALREADY_ENROLLED", ex.getCode());
    }

    @Test
    @DisplayName("Refresh clamps negative score to 0.00 and divides with scale=4 precision")
    void refreshClampsNegativeScoreAndPreservesScale4Precision() throws Exception {
        Enrollment negativeCourse =
                enrollment(5, "LMS-C-DOCKER-01", 9, EnrollmentStatus.IN_PROGRESS, 80);
        Enrollment fractionalCourse =
                enrollment(6, "LMS-C-GIT-01", 4, EnrollmentStatus.IN_PROGRESS, 80);
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of(negativeCourse, fractionalCourse));
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.getEnrollments("lms-student-01"))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":-1.5,"
                                + "\"status\":\"COMPLETED\"},"
                                + "{\"courseId\":\"LMS-C-GIT-01\",\"progress\":100,\"score\":8.55,"
                                + "\"status\":\"COMPLETED\"}]");
        when(mappingRepository.findBySkillIdIn(List.of(9, 4)))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE"),
                                mapping(
                                        4,
                                        "LMS-C-GIT-01",
                                        "Git cho người mới",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());

        service.refresh(USER_ID);

        assertEquals(0, BigDecimal.ZERO.compareTo(negativeCourse.getScore()));
        assertEquals(0, new BigDecimal("85.50").compareTo(fractionalCourse.getScore()));
        verify(candidatePublicService)
                .recordLmsCourseCompletion(
                        eq(USER_ID),
                        eq("LMS-C-DOCKER-01"),
                        eq("Docker căn bản"),
                        eq(new BigDecimal("0.0000")),
                        any(OffsetDateTime.class));
        verify(candidatePublicService)
                .recordLmsCourseCompletion(
                        eq(USER_ID),
                        eq("LMS-C-GIT-01"),
                        eq("Git cho người mới"),
                        eq(new BigDecimal("8.5500")),
                        any(OffsetDateTime.class));
    }

    @Test
    @DisplayName(
            "Refresh skips completion evidence and save when already COMPLETED with unchanged score")
    void refreshSkipsCompletionEvidenceWhenCompletedScoreUnchanged() throws Exception {
        Enrollment completed = enrollment(5, "LMS-C-DOCKER-01", 9, EnrollmentStatus.COMPLETED, 100);
        set(completed, "score", new BigDecimal("92.00"));
        OffsetDateTime initialUpdatedAt = completed.getUpdatedAt();
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of(completed));
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(externalApiClient.getEnrollments("lms-student-01"))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":9.2,"
                                + "\"status\":\"COMPLETED\"}]");
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());

        EnrollmentRefreshResponse response = service.refresh(USER_ID);

        assertEquals(1, response.checked());
        assertEquals(0, response.updated());
        assertEquals(0, response.completed());
        assertEquals(initialUpdatedAt, completed.getUpdatedAt());
        verify(enrollmentRepository, never()).save(any());
        verify(candidatePublicService, never())
                .recordLmsCourseCompletion(anyLong(), anyString(), any(), any(), any());
    }

    @Test
    @DisplayName(
            "Refresh records evidence once score arrives on an unscored completion and updates when score changes")
    void refreshHandlesUnscoredCompletionThenDelayedScoreAndScoreChange() throws Exception {
        Enrollment enrollment =
                enrollment(5, "LMS-C-DOCKER-01", 9, EnrollmentStatus.IN_PROGRESS, 80);
        when(enrollmentRepository.findByUserIdOrderByEnrolledAtDescIdDesc(USER_ID))
                .thenReturn(List.of(enrollment));
        when(identityPublicService.findLmsUserIdByUserId(USER_ID))
                .thenReturn(Optional.of("lms-student-01"));
        when(mappingRepository.findBySkillIdIn(List.of(9)))
                .thenReturn(
                        List.of(
                                mapping(
                                        9,
                                        "LMS-C-DOCKER-01",
                                        "Docker căn bản",
                                        "BASIC",
                                        "INTERMEDIATE")));
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());

        when(externalApiClient.getEnrollments("lms-student-01"))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":null,"
                                + "\"status\":\"COMPLETED\"}]");
        EnrollmentRefreshResponse first = service.refresh(USER_ID);
        assertEquals(1, first.completed());
        assertEquals(EnrollmentStatus.COMPLETED, enrollment.getStatus());
        assertNull(enrollment.getScore());
        verify(candidatePublicService, never())
                .recordLmsCourseCompletion(anyLong(), anyString(), any(), any(), any());

        when(externalApiClient.getEnrollments("lms-student-01"))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":8.55,"
                                + "\"status\":\"COMPLETED\"}]");
        service.refresh(USER_ID);
        verify(candidatePublicService)
                .recordLmsCourseCompletion(
                        eq(USER_ID),
                        eq("LMS-C-DOCKER-01"),
                        eq("Docker căn bản"),
                        eq(new BigDecimal("8.5500")),
                        any(OffsetDateTime.class));

        when(externalApiClient.getEnrollments("lms-student-01"))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":9.1,"
                                + "\"status\":\"COMPLETED\"}]");
        service.refresh(USER_ID);
        verify(candidatePublicService)
                .recordLmsCourseCompletion(
                        eq(USER_ID),
                        eq("LMS-C-DOCKER-01"),
                        eq("Docker căn bản"),
                        eq(new BigDecimal("9.1000")),
                        any(OffsetDateTime.class));
    }

    @Test
    @DisplayName(
            "DT-03 path generation locks before getGapSnapshot, caps 2 courses/skill, dedupes, and builds radarSkills")
    void generateLearningPathOrdersCapsAndDedupes() throws Exception {
        CandidateGapSnapshotDto snapshot =
                pathSnapshot(
                        List.of(
                                missingWith(
                                        9,
                                        "DOCKER",
                                        new BigDecimal("60.00"),
                                        GapPriority.HIGH,
                                        true),
                                missingWith(
                                        12,
                                        "LINUX",
                                        new BigDecimal("40.00"),
                                        GapPriority.MEDIUM,
                                        false)));
        when(externalApiClient.getCourses(null))
                .thenThrow(new ExternalUnavailableException("fallback"));
        when(candidatePublicService.getGapSnapshot(USER_ID)).thenReturn(snapshot);
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());
        when(learningPathRepository.save(any(LearningPath.class)))
                .thenAnswer(
                        inv -> {
                            LearningPath p = inv.getArgument(0);
                            set(p, "id", 7L);
                            return p;
                        });
        when(mappingRepository.findBySkillIdIn(anyCollection()))
                .thenReturn(
                        List.of(
                                mapping(12, "LMS-C-DOCKER-01", "Docker", "BASIC", "INTERMEDIATE"),
                                mapping(12, "LMS-C-LINUX-01", "Linux", "BASIC", "INTERMEDIATE"),
                                mapping(9, "LMS-C-DOCKER-01", "Docker", "BASIC", "INTERMEDIATE"),
                                mapping(9, "LMS-C-DOCKER-02", "Docker2", "BASIC", "INTERMEDIATE"),
                                mapping(9, "LMS-C-DOCKER-03", "Docker3", "BASIC", "EXPERT")));
        when(learningPathStepRepository.saveAll(anyCollection()))
                .thenAnswer(inv -> inv.getArgument(0));
        when(skillCatalogService.findByIds(any()))
                .thenReturn(
                        Map.of(
                                9, new SkillDto(9, "DOCKER", "Docker", "DEVOPS"),
                                12, new SkillDto(12, "LINUX", "Linux", "DEVOPS")));
        when(candidatePublicService.getTargetEvaluation(USER_ID, "POSITION", 1L))
                .thenReturn(Optional.of(targetEvaluation()));
        when(learningPathRepository.findByUserIdAndStatusOrderByCreatedAtDescIdDesc(
                        USER_ID, LearningPathStatus.ARCHIVED))
                .thenReturn(List.of());

        LearningPathResponse response = service.generateLearningPath(USER_ID);

        InOrder order = inOrder(externalApiClient, candidatePublicService);
        order.verify(externalApiClient).getCourses(null);
        order.verify(candidatePublicService).acquireCandidateSkillLock(USER_ID);
        order.verify(candidatePublicService).getGapSnapshot(USER_ID);
        verify(candidatePublicService, org.mockito.Mockito.times(1)).getGapSnapshot(USER_ID);

        assertEquals(3, response.steps().size(), "steps=" + response.steps());
        assertEquals("DOCKER", response.steps().get(0).skillCode());
        assertEquals("LMS-C-DOCKER-01", response.steps().get(0).lmsCourseId());
        assertEquals("LMS-C-DOCKER-02", response.steps().get(1).lmsCourseId());
        assertEquals("LINUX", response.steps().get(2).skillCode());
        assertEquals(
                "LMS-C-LINUX-01",
                response.steps().get(2).lmsCourseId(),
                "shared course LMS-C-DOCKER-01 not repeated");
        assertEquals(0, response.completionPercent());
        assertEquals(71, response.currentReadiness());
        assertEquals(2, response.radarSkills().size());
    }

    @Test
    @DisplayName("DT-03 path generation archives the previous ACTIVE path")
    void generateLearningPathArchivesPrevious() throws Exception {
        when(externalApiClient.getCourses(null))
                .thenThrow(new ExternalUnavailableException("fallback"));
        when(candidatePublicService.getGapSnapshot(USER_ID)).thenReturn(pathSnapshot(List.of()));
        LearningPath previous =
                new LearningPath(USER_ID, "POSITION", 1L, 60, OffsetDateTime.now(FIXED_CLOCK));
        set(previous, "id", 3L);
        when(learningPathRepository.findByUserIdAndStatus(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.of(previous));
        when(learningPathRepository.save(any(LearningPath.class)))
                .thenAnswer(
                        inv -> {
                            LearningPath p = inv.getArgument(0);
                            set(p, "id", 4L);
                            return p;
                        });
        when(candidatePublicService.getTargetEvaluation(USER_ID, "POSITION", 1L))
                .thenReturn(Optional.of(targetEvaluation()));
        when(learningPathRepository.findByUserIdAndStatusOrderByCreatedAtDescIdDesc(
                        USER_ID, LearningPathStatus.ARCHIVED))
                .thenReturn(List.of(previous));
        when(learningPathStepRepository.findByPathIdIn(List.of(3L))).thenReturn(List.of());
        when(candidatePublicService.getTargetSummaries(List.of(new TargetKey("POSITION", 1L))))
                .thenReturn(
                        Map.of(
                                new TargetKey("POSITION", 1L),
                                new TargetSummaryDto(
                                        "POSITION",
                                        1L,
                                        "JAVA_BACKEND_FRESHER",
                                        "Java Backend Fresher")));

        LearningPathResponse response = service.generateLearningPath(USER_ID);

        assertEquals(LearningPathStatus.ARCHIVED, previous.getStatus());
        verify(learningPathRepository).saveAndFlush(previous);
        assertEquals(1, response.history().size());
        assertEquals(3L, response.history().get(0).id());
    }

    @Test
    @DisplayName("DT-03 reading a path when none exists answers 404 and never calls getGapSnapshot")
    void getLearningPathWithoutActiveThrowsAndNeverCallsGapSnapshot() throws Exception {
        when(learningPathRepository.findActiveWithStepsByUserId(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.getLearningPath(USER_ID));
        verify(candidatePublicService, never()).getGapSnapshot(anyLong());

        LearningPath active =
                new LearningPath(USER_ID, "POSITION", 1L, 71, OffsetDateTime.now(FIXED_CLOCK));
        set(active, "id", 2L);
        when(learningPathRepository.findActiveWithStepsByUserId(USER_ID, LearningPathStatus.ACTIVE))
                .thenReturn(Optional.of(active));
        when(candidatePublicService.getTargetEvaluation(USER_ID, "POSITION", 1L))
                .thenReturn(Optional.of(targetEvaluation()));
        when(learningPathRepository.findByUserIdAndStatusOrderByCreatedAtDescIdDesc(
                        USER_ID, LearningPathStatus.ARCHIVED))
                .thenReturn(List.of());

        LearningPathResponse res = service.getLearningPath(USER_ID);
        assertEquals(2L, res.id());
        verify(candidatePublicService, never()).getGapSnapshot(anyLong());
    }

    @Test
    @DisplayName("DT-03 LearningPathStep.syncWithEnrollment no-op guard prevents @Version bump")
    void learningPathStepSyncWithEnrollmentNoOpGuard() throws Exception {
        OffsetDateTime t0 = OffsetDateTime.now(FIXED_CLOCK);
        LearningPath path = new LearningPath(USER_ID, "POSITION", 1L, 71, t0);
        LearningPathStep step = new LearningPathStep(path, 1, 9, "LMS-C-DOCKER-01", t0);

        assertFalse(
                step.syncWithEnrollment(LearningPathStepStatus.PENDING, null, t0.plusMinutes(1)),
                "PENDING -> PENDING must be a no-op");
        assertEquals(t0, step.getUpdatedAt());

        assertTrue(
                step.syncWithEnrollment(LearningPathStepStatus.DOING, null, t0.plusMinutes(2)),
                "PENDING -> DOING must report changed");
        assertEquals(t0.plusMinutes(2), step.getUpdatedAt());

        assertFalse(
                step.syncWithEnrollment(LearningPathStepStatus.DOING, null, t0.plusMinutes(3)),
                "DOING -> DOING must be a no-op");
        assertEquals(t0.plusMinutes(2), step.getUpdatedAt());

        OffsetDateTime completedAt = t0.plusMinutes(5);
        assertTrue(
                step.syncWithEnrollment(
                        LearningPathStepStatus.DONE, completedAt, t0.plusMinutes(6)),
                "DOING -> DONE must report changed and stamp doneAt");
        assertEquals(completedAt, step.getDoneAt());
        assertEquals(t0.plusMinutes(6), step.getUpdatedAt());

        assertFalse(
                step.syncWithEnrollment(LearningPathStepStatus.DOING, null, t0.plusMinutes(10)),
                "DONE is terminal and must be a no-op");
        assertEquals(completedAt, step.getDoneAt());
        assertEquals(t0.plusMinutes(6), step.getUpdatedAt());
    }
}
