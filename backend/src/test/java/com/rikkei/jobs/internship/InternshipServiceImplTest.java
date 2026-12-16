package com.rikkei.jobs.internship;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.rikkei.jobs.assessment.dto.ProfileEvaluationDto;
import com.rikkei.jobs.assessment.service.EvaluationPublicService;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ExternalResourceNotFoundException;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.common.exception.InvalidServiceKeyException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.InternshipDetailResponse;
import com.rikkei.jobs.internship.dto.InternshipResponse;
import com.rikkei.jobs.internship.dto.InternshipTaskResponse;
import com.rikkei.jobs.internship.service.InternshipPersistenceService;
import com.rikkei.jobs.internship.service.InternshipSyncService;
import com.rikkei.jobs.internship.service.impl.InternshipServiceImpl;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.LoggerFactory;

@ExtendWith(MockitoExtension.class)
@DisplayName("InternshipServiceImpl Unit Tests")
class InternshipServiceImplTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-11-20T10:15:30Z"), ZoneOffset.UTC);

    @Mock private IdentityPublicService identityPublicService;
    @Mock private CandidatePublicService candidatePublicService;
    @Mock private InternshipSyncService internshipSyncService;
    @Mock private InternshipPersistenceService internshipPersistenceService;
    @Mock private EvaluationPublicService evaluationPublicService;

    private InternshipServiceImpl service;
    private Logger serviceLogger;
    private ListAppender<ILoggingEvent> logAppender;

    @BeforeEach
    void setUp() {
        service =
                new InternshipServiceImpl(
                        identityPublicService,
                        candidatePublicService,
                        internshipSyncService,
                        internshipPersistenceService,
                        evaluationPublicService,
                        FIXED_CLOCK);
        serviceLogger = (Logger) LoggerFactory.getLogger(InternshipServiceImpl.class);
        logAppender = new ListAppender<>();
        logAppender.start();
        serviceLogger.addAppender(logAppender);
    }

    @AfterEach
    void tearDown() {
        serviceLogger.detachAppender(logAppender);
        logAppender.stop();
    }

    private static List<InternshipResponse> sampleStoredRows() {
        OffsetDateTime syncedAt = OffsetDateTime.now(FIXED_CLOCK);
        return List.of(
                new InternshipResponse(
                        10L,
                        "IOC-JB-2026-09",
                        "IOC Java Backend 09/2026",
                        "Nhóm 2",
                        "Hệ thống đặt lịch phòng họp",
                        "mentor1@rikkeijobs.test",
                        LocalDate.of(2026, 9, 7),
                        LocalDate.of(2026, 10, 30),
                        new BigDecimal("8.50"),
                        syncedAt,
                        List.of(
                                new InternshipTaskResponse(
                                        101L,
                                        "API đặt phòng",
                                        new BigDecimal("9.00"),
                                        syncedAt.minusDays(5)))));
    }

    @Test
    @DisplayName("getMyInternships syncs when lmsUserId exists and returns stored rows")
    void getMyInternshipsValidSyncReturnsMappedResponses() {
        List<InternshipResponse> expected = sampleStoredRows();
        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(identityPublicService.findLmsUserIdByUserId(1L)).thenReturn(Optional.of("lms-sv-001"));
        when(internshipPersistenceService.getStoredInternships(1L)).thenReturn(expected);

        List<InternshipResponse> actual = service.getMyInternships(1L);

        assertSame(expected, actual);
        verify(internshipSyncService).syncInternships(1L, "lms-sv-001");
        verify(internshipPersistenceService).getStoredInternships(1L);
        assertEquals(0, logAppender.list.size());
    }

    @Test
    @DisplayName("getMyInternships skips PM sync and returns stored rows when lmsUserId is empty")
    void getMyInternshipsMissingLmsUserIdSkipsSyncAndReturnsStored() {
        List<InternshipResponse> expected = sampleStoredRows();
        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(identityPublicService.findLmsUserIdByUserId(1L)).thenReturn(Optional.empty());
        when(internshipPersistenceService.getStoredInternships(1L)).thenReturn(expected);

        List<InternshipResponse> actual = service.getMyInternships(1L);

        assertSame(expected, actual);
        verifyNoInteractions(internshipSyncService);
        verify(internshipPersistenceService).getStoredInternships(1L);
    }

    @Test
    @DisplayName("getMyInternships throws ResourceNotFoundException for missing or invalid user")
    void getMyInternshipsMissingOrInvalidUserThrowsNotFound() {
        assertThrows(ResourceNotFoundException.class, () -> service.getMyInternships(null));
        assertThrows(ResourceNotFoundException.class, () -> service.getMyInternships(0L));
        assertThrows(ResourceNotFoundException.class, () -> service.getMyInternships(-2L));

        when(identityPublicService.existsById(99L)).thenReturn(false);
        assertThrows(ResourceNotFoundException.class, () -> service.getMyInternships(99L));

        verify(identityPublicService, never()).findLmsUserIdByUserId(anyLong());
        verifyNoInteractions(internshipSyncService, internshipPersistenceService);
    }

    static Stream<RuntimeException> pmFailureExceptions() {
        return Stream.of(
                new ExternalUnavailableException("PM timeout secret=dev-key"),
                new ExternalResourceNotFoundException("Not found for candidate1@rikkeijobs.test"),
                new InvalidServiceKeyException("Invalid key dev-key"));
    }

    @ParameterizedTest
    @MethodSource("pmFailureExceptions")
    @DisplayName(
            "getMyInternships falls back to stored rows on PM failure and logs exactly 1 PII-free WARN")
    void getMyInternshipsPmFailureWithStoredDataFallsBackAndLogsSingleSafeWarn(
            RuntimeException pmException) {
        List<InternshipResponse> stored = sampleStoredRows();
        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(identityPublicService.findLmsUserIdByUserId(1L)).thenReturn(Optional.of("lms-sv-001"));
        doThrow(pmException).when(internshipSyncService).syncInternships(1L, "lms-sv-001");
        when(internshipPersistenceService.getStoredInternships(1L)).thenReturn(stored);

        List<InternshipResponse> actual = service.getMyInternships(1L);

        assertSame(stored, actual);
        List<ILoggingEvent> warns =
                logAppender.list.stream().filter(e -> e.getLevel() == Level.WARN).toList();
        assertEquals(1, warns.size());
        String msg = warns.getFirst().getFormattedMessage();
        assertTrue(msg.contains("userId=1"));
        assertTrue(msg.contains("returning 1 cached record(s)"));
        assertFalse(msg.contains("lms-sv-001"));
        assertFalse(msg.contains("candidate1@rikkeijobs.test"));
        assertFalse(msg.contains("dev-key"));
    }

    @ParameterizedTest
    @MethodSource("pmFailureExceptions")
    @DisplayName(
            "getMyInternships throws ExternalUnavailableException when PM fails and DB is empty")
    void getMyInternshipsPmFailureWithEmptyDbThrowsExternalUnavailable(
            RuntimeException pmException) {
        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(identityPublicService.findLmsUserIdByUserId(1L)).thenReturn(Optional.of("lms-sv-001"));
        doThrow(pmException).when(internshipSyncService).syncInternships(1L, "lms-sv-001");
        when(internshipPersistenceService.getStoredInternships(1L)).thenReturn(List.of());

        ExternalUnavailableException thrown =
                assertThrows(
                        ExternalUnavailableException.class, () -> service.getMyInternships(1L));
        if (pmException instanceof ExternalUnavailableException) {
            assertSame(pmException, thrown);
        } else {
            assertSame(pmException, thrown.getCause());
        }
        assertEquals(0, logAppender.list.size());
    }

    @Test
    @DisplayName("getUserInternships validates userId <= 0 or null before OwnershipGuard")
    void getUserInternshipsInvalidUserIdValidatesBeforeOwnershipGuard() {
        assertThrows(ValidationException.class, () -> service.getUserInternships(null, 5L, "HR"));
        assertThrows(
                ValidationException.class, () -> service.getUserInternships(0L, 1L, "CANDIDATE"));
        assertThrows(
                ValidationException.class, () -> service.getUserInternships(-10L, 6L, "MENTOR"));

        verifyNoInteractions(
                identityPublicService,
                candidatePublicService,
                internshipSyncService,
                internshipPersistenceService);
    }

    @Test
    @DisplayName("getUserInternships cross-user CANDIDATE throws ResourceNotFoundException")
    void getUserInternshipsCrossUserCandidateThrowsNotFound() {
        ResourceNotFoundException ex =
                assertThrows(
                        ResourceNotFoundException.class,
                        () -> service.getUserInternships(2L, 1L, "CANDIDATE"));
        assertEquals("Không tìm thấy hồ sơ ứng viên", ex.getMessage());

        verifyNoInteractions(
                identityPublicService,
                candidatePublicService,
                internshipSyncService,
                internshipPersistenceService);
    }

    @Test
    @DisplayName(
            "getUserInternships CANDIDATE own userId returns stored rows and never calls PM sync")
    void getUserInternshipsCandidateOwnIdReadsStoredOnly() {
        List<InternshipResponse> stored = sampleStoredRows();
        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(internshipPersistenceService.getStoredInternships(1L)).thenReturn(stored);

        List<InternshipResponse> actual = service.getUserInternships(1L, 1L, "CANDIDATE");

        assertSame(stored, actual);
        verify(identityPublicService, never()).findLmsUserIdByUserId(anyLong());
        verifyNoInteractions(internshipSyncService, candidatePublicService);
    }

    @Test
    @DisplayName("getUserInternships CANDIDATE own missing user throws ResourceNotFoundException")
    void getUserInternshipsCandidateOwnMissingUserThrowsNotFound() {
        when(identityPublicService.existsById(99L)).thenReturn(false);

        ResourceNotFoundException ex =
                assertThrows(
                        ResourceNotFoundException.class,
                        () -> service.getUserInternships(99L, 99L, "CANDIDATE"));
        assertEquals("Không tìm thấy hồ sơ ứng viên", ex.getMessage());
        verifyNoInteractions(internshipPersistenceService, internshipSyncService);
    }

    @Test
    @DisplayName(
            "getUserInternships HR on public profile reads stored-only and never calls PM sync")
    void getUserInternshipsHrOnPublicProfileReadsStoredOnly() {
        List<InternshipResponse> stored = sampleStoredRows();
        when(candidatePublicService.isProfilePublic(2L)).thenReturn(true);
        when(internshipPersistenceService.getStoredInternships(2L)).thenReturn(stored);

        List<InternshipResponse> actual = service.getUserInternships(2L, 5L, "HR");

        assertSame(stored, actual);
        verify(candidatePublicService).isProfilePublic(2L);
        verify(identityPublicService, never()).findLmsUserIdByUserId(anyLong());
        verifyNoInteractions(internshipSyncService);
    }

    @Test
    @DisplayName(
            "getUserInternships HR on private or missing profile throws uniform ResourceNotFoundException")
    void getUserInternshipsHrOnPrivateOrMissingProfileThrowsUniformNotFound() {
        when(candidatePublicService.isProfilePublic(1L)).thenReturn(false);
        when(candidatePublicService.isProfilePublic(999L)).thenReturn(false);
        when(candidatePublicService.isProfilePublic(5L)).thenReturn(false);

        ResourceNotFoundException hrPrivate =
                assertThrows(
                        ResourceNotFoundException.class,
                        () -> service.getUserInternships(1L, 5L, "HR"));
        ResourceNotFoundException hrMissing =
                assertThrows(
                        ResourceNotFoundException.class,
                        () -> service.getUserInternships(999L, 5L, "HR"));
        ResourceNotFoundException hrOwn =
                assertThrows(
                        ResourceNotFoundException.class,
                        () -> service.getUserInternships(5L, 5L, "HR"));
        ResourceNotFoundException candidateOther =
                assertThrows(
                        ResourceNotFoundException.class,
                        () -> service.getUserInternships(2L, 1L, "CANDIDATE"));

        assertEquals("Không tìm thấy hồ sơ ứng viên", hrPrivate.getMessage());
        assertEquals(hrPrivate.getMessage(), hrMissing.getMessage());
        assertEquals(hrPrivate.getMessage(), hrOwn.getMessage());
        assertEquals(hrPrivate.getMessage(), candidateOther.getMessage());

        verifyNoInteractions(internshipSyncService, internshipPersistenceService);
    }

    @ParameterizedTest
    @ValueSource(strings = {"MENTOR", "STAFF", "ADMIN"})
    @DisplayName("getUserInternships rejects MENTOR/STAFF/ADMIN with ResourceNotFoundException")
    void getUserInternshipsDisallowedRolesThrowNotFound(String role) {
        ResourceNotFoundException ex =
                assertThrows(
                        ResourceNotFoundException.class,
                        () -> service.getUserInternships(2L, 6L, role));
        assertEquals("Không tìm thấy hồ sơ ứng viên", ex.getMessage());

        verifyNoInteractions(
                identityPublicService,
                candidatePublicService,
                internshipSyncService,
                internshipPersistenceService);
        verify(identityPublicService, never()).findLmsUserIdByUserId(anyLong());
        verify(internshipSyncService, never()).syncInternships(anyLong(), anyString());
    }

    @Test
    @DisplayName("getUserInternshipDetail validates userId <= 0 and internshipId <= 0 with 400")
    void getUserInternshipDetailRejectsInvalidIds() {
        assertThrows(
                ValidationException.class,
                () -> service.getUserInternshipDetail(0L, 1L, 1L, "CANDIDATE"));
        assertThrows(
                ValidationException.class,
                () -> service.getUserInternshipDetail(1L, 0L, 1L, "CANDIDATE"));
        assertThrows(
                ValidationException.class,
                () -> service.getUserInternshipDetail(1L, null, 1L, "CANDIDATE"));

        verifyNoInteractions(
                identityPublicService,
                candidatePublicService,
                internshipPersistenceService,
                evaluationPublicService);
    }

    @Test
    @DisplayName(
            "getUserInternshipDetail enforces IDOR 404 and aggregates Asia/Ho_Chi_Minh weeks + legacy mentor comment")
    void getUserInternshipDetailEnforcesIdorAndAggregatesWeeklyAndMentorComments() {
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getUserInternshipDetail(2L, 1L, 1L, "CANDIDATE"));

        when(candidatePublicService.isProfilePublic(1L)).thenReturn(false);
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getUserInternshipDetail(1L, 1L, 5L, "HR"));

        OffsetDateTime vnMondayEarly = OffsetDateTime.parse("2026-09-28T01:00:00+07:00");
        OffsetDateTime vnSundayNight = OffsetDateTime.parse("2026-09-27T23:30:00+07:00");
        OffsetDateTime syncedAt = OffsetDateTime.now(FIXED_CLOCK);
        InternshipResponse stored =
                new InternshipResponse(
                        10L,
                        "IOC-JB-2026-09",
                        "IOC Java Backend 09/2026",
                        "Nhóm 2",
                        "Đặt lịch phòng họp",
                        "mentor1@rikkeijobs.test",
                        LocalDate.of(2026, 9, 7),
                        LocalDate.of(2026, 12, 30),
                        null,
                        syncedAt,
                        List.of(
                                new InternshipTaskResponse(
                                        102L, "Task Tuần 2", new BigDecimal("8.00"), vnMondayEarly),
                                new InternshipTaskResponse(
                                        101L, "Task Tuần 1", new BigDecimal("9.05"), vnSundayNight),
                                new InternshipTaskResponse(
                                        103L, "Task Chưa Duyệt", new BigDecimal("10.00"), null)));

        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(internshipPersistenceService.getStoredInternship(1L, 10L))
                .thenReturn(Optional.of(stored));
        when(evaluationPublicService.getSubmittedEvaluationsForProfile(1L))
                .thenReturn(
                        List.of(
                                new ProfileEvaluationDto(
                                        1L,
                                        6L,
                                        1L,
                                        "INTERNSHIP",
                                        "Làm tốt",
                                        syncedAt.minusDays(2),
                                        List.of(),
                                        "1"),
                                new ProfileEvaluationDto(
                                        2L,
                                        6L,
                                        2L,
                                        "INTERVIEW",
                                        "Phỏng vấn tốt",
                                        syncedAt.minusDays(1),
                                        List.of(),
                                        null)));
        when(identityPublicService.getUsersByIds(java.util.Set.of(6L)))
                .thenReturn(
                        Map.of(
                                6L,
                                new UserSummaryDto(
                                        6L, "Phạm Quốc Dũng", "mentor1@rikkeijobs.test")));

        InternshipDetailResponse detail = service.getUserInternshipDetail(1L, 10L, 1L, "CANDIDATE");

        assertTrue(detail.inProgress());
        assertEquals(2, detail.acceptedTaskCount());
        assertEquals(new BigDecimal("8.53"), detail.averageAcceptedScore());
        assertEquals(2, detail.tasks().size());
        assertEquals(101L, detail.tasks().get(0).id());
        assertEquals(102L, detail.tasks().get(1).id());

        assertEquals(2, detail.weeklyAcceptedTasks().size());
        assertEquals("2026-09-21", detail.weeklyAcceptedTasks().get(0).weekStart());
        assertEquals("21/09", detail.weeklyAcceptedTasks().get(0).weekLabel());
        assertEquals(1, detail.weeklyAcceptedTasks().get(0).acceptedCount());
        assertEquals("2026-09-28", detail.weeklyAcceptedTasks().get(1).weekStart());
        assertEquals("28/09", detail.weeklyAcceptedTasks().get(1).weekLabel());
        assertEquals(1, detail.weeklyAcceptedTasks().get(1).acceptedCount());

        assertEquals(1, detail.mentorComments().size());
        assertEquals(1L, detail.mentorComments().get(0).evaluationId());
        assertEquals("Phạm Quốc Dũng", detail.mentorComments().get(0).mentorName());
        assertEquals("Làm tốt", detail.mentorComments().get(0).overallComment());
    }

    @Test
    @DisplayName(
            "DEFECT-01 regression: multi-batch user with batchId='1' and 'IOC-JB-2026-09' does not leak batch '1' comment into 'IOC-JB-2026-09'")
    void getUserInternshipDetailDoesNotLeakNumericBatchCommentAcrossDistinctBatches() {
        OffsetDateTime syncedAt = OffsetDateTime.now(FIXED_CLOCK);
        InternshipResponse batchOne =
                new InternshipResponse(
                        11L,
                        "1",
                        "IOC Batch 1",
                        "Nhóm 1",
                        "Đề tài 1",
                        "mentor1@rikkeijobs.test",
                        LocalDate.of(2026, 7, 1),
                        LocalDate.of(2026, 8, 30),
                        new BigDecimal("8.00"),
                        syncedAt,
                        List.of());
        InternshipResponse batchIoc =
                new InternshipResponse(
                        12L,
                        "IOC-JB-2026-09",
                        "IOC Java Backend 09/2026",
                        "Nhóm 2",
                        "Đề tài 2",
                        "mentor1@rikkeijobs.test",
                        LocalDate.of(2026, 9, 7),
                        LocalDate.of(2026, 12, 30),
                        null,
                        syncedAt,
                        List.of());

        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(internshipPersistenceService.getStoredInternship(1L, 11L))
                .thenReturn(Optional.of(batchOne));
        when(internshipPersistenceService.getStoredInternship(1L, 12L))
                .thenReturn(Optional.of(batchIoc));
        when(internshipPersistenceService.getStoredBatchIds(1L))
                .thenReturn(java.util.Set.of("1", "IOC-JB-2026-09"));
        when(evaluationPublicService.getSubmittedEvaluationsForProfile(1L))
                .thenReturn(
                        List.of(
                                new ProfileEvaluationDto(
                                        1L,
                                        6L,
                                        1L,
                                        "INTERNSHIP",
                                        "Nhận xét riêng batch 1",
                                        syncedAt.minusDays(2),
                                        List.of(),
                                        "1")));
        when(identityPublicService.getUsersByIds(java.util.Set.of(6L)))
                .thenReturn(
                        Map.of(
                                6L,
                                new UserSummaryDto(
                                        6L, "Phạm Quốc Dũng", "mentor1@rikkeijobs.test")));

        InternshipDetailResponse detailIoc =
                service.getUserInternshipDetail(1L, 12L, 1L, "CANDIDATE");
        assertTrue(
                detailIoc.mentorComments().isEmpty(),
                "Batch IOC-JB-2026-09 must NOT receive evaluation bound to distinct batch '1'");

        InternshipDetailResponse detailOne =
                service.getUserInternshipDetail(1L, 11L, 1L, "CANDIDATE");
        assertEquals(1, detailOne.mentorComments().size());
        assertEquals("Nhận xét riêng batch 1", detailOne.mentorComments().get(0).overallComment());
    }
}
