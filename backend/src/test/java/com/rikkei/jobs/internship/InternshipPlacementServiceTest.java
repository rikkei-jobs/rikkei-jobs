package com.rikkei.jobs.internship;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.assessment.service.EvaluationPublicService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.client.ExternalApiProperties;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ExternalResourceNotFoundException;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.InternshipJobSummaryDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.CompanyInternDetailResponse;
import com.rikkei.jobs.internship.dto.CompanyInternResponse;
import com.rikkei.jobs.internship.dto.CreateInternshipPlacementRequest;
import com.rikkei.jobs.internship.dto.InternshipDemandResponse;
import com.rikkei.jobs.internship.dto.InternshipPlacementResponse;
import com.rikkei.jobs.internship.model.Internship;
import com.rikkei.jobs.internship.model.InternshipPlacement;
import com.rikkei.jobs.internship.model.InternshipPlacementStatus;
import com.rikkei.jobs.internship.model.InternshipTask;
import com.rikkei.jobs.internship.repository.InternshipPlacementRepository;
import com.rikkei.jobs.internship.repository.InternshipRepository;
import com.rikkei.jobs.internship.service.impl.InternshipPlacementServiceImpl;
import com.rikkei.jobs.internship.service.impl.InternshipPlacementTxService;
import com.rikkei.jobs.internship.service.impl.InternshipPlacementTxService.PlacementPrep;
import com.rikkei.jobs.recruitment.dto.HiredApplicationDto;
import com.rikkei.jobs.recruitment.service.RecruitmentPublicService;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.util.ReflectionTestUtils;

@DisplayName("TT-02 InternshipPlacementService, TxService & ExternalApiClient Unit Tests")
class InternshipPlacementServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-01T10:00:00Z");
    private static final OffsetDateTime NOW_UTC = OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC);

    private JobQueryService jobQueryService;
    private RecruitmentPublicService recruitmentPublicService;
    private InternshipPlacementRepository placementRepository;
    private InternshipRepository internshipRepository;
    private IdentityPublicService identityPublicService;
    private ExternalApiClient externalApiClient;
    private InternshipPlacementTxService txServiceMock;
    private EvaluationPublicService evaluationPublicService;
    private InternshipPlacementServiceImpl service;
    private InternshipPlacementTxService realTxService;

    @BeforeEach
    void setUp() {
        jobQueryService = mock(JobQueryService.class);
        recruitmentPublicService = mock(RecruitmentPublicService.class);
        placementRepository = mock(InternshipPlacementRepository.class);
        internshipRepository = mock(InternshipRepository.class);
        identityPublicService = mock(IdentityPublicService.class);
        externalApiClient = mock(ExternalApiClient.class);
        txServiceMock = mock(InternshipPlacementTxService.class);
        evaluationPublicService = mock(EvaluationPublicService.class);
        Clock fixedClock = Clock.fixed(NOW, ZoneOffset.UTC);

        service =
                new InternshipPlacementServiceImpl(
                        jobQueryService,
                        recruitmentPublicService,
                        placementRepository,
                        internshipRepository,
                        identityPublicService,
                        externalApiClient,
                        txServiceMock,
                        evaluationPublicService,
                        fixedClock);

        realTxService =
                new InternshipPlacementTxService(
                        jobQueryService,
                        recruitmentPublicService,
                        identityPublicService,
                        placementRepository,
                        fixedClock);
    }

    @Test
    @DisplayName("getInternshipDemands returns empty immediately when no approved internship JDs")
    void getInternshipDemandsEmpty() {
        when(jobQueryService.findApprovedInternshipJobs()).thenReturn(List.of());

        List<InternshipDemandResponse> result = service.getInternshipDemands();

        assertEquals(List.of(), result);
        verifyNoInteractions(recruitmentPublicService, placementRepository, identityPublicService);
    }

    @Test
    @DisplayName(
            "getInternshipDemands computes hiredWaitingPlacement and activePlacements in memory")
    void getInternshipDemandsComputesWaitingAndActivePlacements() {
        InternshipJobSummaryDto job13 =
                new InternshipJobSummaryDto(
                        13L,
                        "Java Intern",
                        1L,
                        "Nam Phuong",
                        "INTERNSHIP",
                        "APPROVED",
                        "IOC-JB-2026-12",
                        12,
                        NOW_UTC.plusDays(30),
                        NOW_UTC.minusDays(5));
        InternshipJobSummaryDto job14 =
                new InternshipJobSummaryDto(
                        14L,
                        "Backend IOC",
                        1L,
                        "Nam Phuong",
                        "INTERNSHIP",
                        "APPROVED",
                        "IOC-JB-2026-09",
                        12,
                        NOW_UTC.plusDays(30),
                        NOW_UTC.minusDays(2));

        InternshipPlacement placed9 = new InternshipPlacement();
        ReflectionTestUtils.setField(placed9, "id", 1L);
        placed9.setJobId(14L);
        placed9.setUserId(3L);
        placed9.setApplicationId(9L);
        placed9.setBatchId("IOC-JB-2026-09");
        placed9.setStatus(InternshipPlacementStatus.PLACED);
        placed9.setPlacedBy(7L);
        placed9.setPlacedAt(NOW_UTC.minusDays(1));

        when(jobQueryService.findApprovedInternshipJobs()).thenReturn(List.of(job14, job13));
        when(recruitmentPublicService.findHiredApplicationsByJobIds(Set.of(13L, 14L)))
                .thenReturn(
                        List.of(
                                new HiredApplicationDto(8L, 13L, 3L),
                                new HiredApplicationDto(9L, 14L, 3L),
                                new HiredApplicationDto(10L, 14L, 2L)));
        when(placementRepository.findAllByJobIdInAndStatusOrderByPlacedAtDescIdDesc(
                        Set.of(13L, 14L), InternshipPlacementStatus.PLACED))
                .thenReturn(List.of(placed9));
        when(identityPublicService.getUsersByIds(Set.of(3L)))
                .thenReturn(
                        Map.of(
                                3L,
                                new UserSummaryDto(
                                        3L, "Lê Minh Châu", "candidate3@rikkeijobs.test")));

        List<InternshipDemandResponse> demands = service.getInternshipDemands();

        assertEquals(2, demands.size());
        assertEquals(14L, demands.get(0).jobId());
        assertEquals(1L, demands.get(0).hiredWaitingPlacement());
        assertEquals(1, demands.get(0).activePlacements().size());
        assertEquals("Lê Minh Châu", demands.get(0).activePlacements().get(0).fullName());

        assertEquals(13L, demands.get(1).jobId());
        assertEquals(1L, demands.get(1).hiredWaitingPlacement());
        assertEquals(0, demands.get(1).activePlacements().size());
    }

    @Test
    @DisplayName("createPlacement rejects invalid request and path traversal batchId with 400")
    void createPlacementRejectsInvalidInputs() {
        assertThrows(ValidationException.class, () -> service.createPlacement(null, 7L));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createPlacement(
                                new CreateInternshipPlacementRequest(0L, 3L, "IOC-1"), 7L));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createPlacement(
                                new CreateInternshipPlacementRequest(13L, 3L, "IOC/BAD"), 7L));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createPlacement(
                                new CreateInternshipPlacementRequest(13L, 3L, ".."), 7L));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createPlacement(
                                new CreateInternshipPlacementRequest(13L, 3L, "a".repeat(256)),
                                7L));
        verifyNoInteractions(txServiceMock, externalApiClient);
    }

    @Test
    @DisplayName(
            "createPlacement executes prepare -> lock recheck -> external PM -> commit in order")
    void createPlacementExecutesInSafeOrder() {
        PlacementPrep prep = new PlacementPrep(13L, 3L, 8L, "IOC-JB-2026-12", "lms-sv-003", 7L);
        InternshipPlacementResponse expected =
                new InternshipPlacementResponse(
                        10L,
                        13L,
                        3L,
                        8L,
                        "IOC-JB-2026-12",
                        InternshipPlacementStatus.PLACED,
                        7L,
                        NOW_UTC);

        when(txServiceMock.preparePlacement(13L, 3L, "IOC-JB-2026-12", 7L)).thenReturn(prep);
        when(txServiceMock.commitPlacement(prep)).thenReturn(expected);

        InternshipPlacementResponse actual =
                service.createPlacement(
                        new CreateInternshipPlacementRequest(13L, 3L, " IOC-JB-2026-12 "), 7L);

        assertEquals(expected, actual);
        InOrder order = inOrder(txServiceMock, externalApiClient);
        order.verify(txServiceMock).preparePlacement(13L, 3L, "IOC-JB-2026-12", 7L);
        order.verify(txServiceMock).ensureNotAlreadyPlaced(8L, 3L, "IOC-JB-2026-12");
        order.verify(externalApiClient).postPmBatchMember("IOC-JB-2026-12", "lms-sv-003");
        order.verify(txServiceMock).commitPlacement(prep);
    }

    @Test
    @DisplayName("createPlacement does not commit DB row when mock PM fails (503/404/409)")
    void createPlacementDoesNotCommitWhenPmFails() {
        PlacementPrep prep = new PlacementPrep(13L, 3L, 8L, "IOC-JB-2026-12", "lms-sv-003", 7L);
        when(txServiceMock.preparePlacement(13L, 3L, "IOC-JB-2026-12", 7L)).thenReturn(prep);

        doThrow(new ExternalUnavailableException("PM down"))
                .when(externalApiClient)
                .postPmBatchMember("IOC-JB-2026-12", "lms-sv-003");

        assertThrows(
                ExternalUnavailableException.class,
                () ->
                        service.createPlacement(
                                new CreateInternshipPlacementRequest(13L, 3L, "IOC-JB-2026-12"),
                                7L));
        verify(txServiceMock, never()).commitPlacement(any());
    }

    @Test
    @DisplayName(
            "createPlacement translates DataIntegrityViolationException on commit into 409 ALREADY_PLACED")
    void createPlacementTranslatesUniqueViolationTo409() {
        PlacementPrep prep = new PlacementPrep(13L, 3L, 8L, "IOC-JB-2026-12", "lms-sv-003", 7L);
        when(txServiceMock.preparePlacement(13L, 3L, "IOC-JB-2026-12", 7L)).thenReturn(prep);
        when(txServiceMock.commitPlacement(prep))
                .thenThrow(new DataIntegrityViolationException("duplicate"));

        ConflictException ex =
                assertThrows(
                        ConflictException.class,
                        () ->
                                service.createPlacement(
                                        new CreateInternshipPlacementRequest(
                                                13L, 3L, "IOC-JB-2026-12"),
                                        7L));
        assertEquals("ALREADY_PLACED", ex.getCode());
    }

    @Test
    @DisplayName(
            "TxService.preparePlacement enforces 404 JD, 409 eligibility/HIRED/duplicate, and 400 LMS ID")
    void txServicePreparePlacementGuards() {
        when(jobQueryService.findJobForInternship(99L)).thenReturn(Optional.empty());
        assertThrows(
                ResourceNotFoundException.class,
                () -> realTxService.preparePlacement(99L, 3L, "IOC-1", 7L));

        when(jobQueryService.findJobForInternship(1L))
                .thenReturn(
                        Optional.of(
                                new InternshipJobSummaryDto(
                                        1L,
                                        "Regular Job",
                                        1L,
                                        "Co",
                                        "RECRUITMENT",
                                        "APPROVED",
                                        null,
                                        null,
                                        NOW_UTC.plusDays(10),
                                        NOW_UTC)));
        ConflictException nonInternship =
                assertThrows(
                        ConflictException.class,
                        () -> realTxService.preparePlacement(1L, 3L, "IOC-1", 7L));
        assertEquals("PLACEMENT_NOT_ELIGIBLE", nonInternship.getCode());

        when(jobQueryService.findJobForInternship(13L))
                .thenReturn(
                        Optional.of(
                                new InternshipJobSummaryDto(
                                        13L,
                                        "Intern Job",
                                        1L,
                                        "Co",
                                        "INTERNSHIP",
                                        "APPROVED",
                                        "IOC-JB-2026-12",
                                        12,
                                        NOW_UTC.plusDays(10),
                                        NOW_UTC)));
        when(recruitmentPublicService.findHiredApplicationId(13L, 3L)).thenReturn(Optional.empty());
        ConflictException notHired =
                assertThrows(
                        ConflictException.class,
                        () -> realTxService.preparePlacement(13L, 3L, "IOC-JB-2026-12", 7L));
        assertEquals("PLACEMENT_NOT_ELIGIBLE", notHired.getCode());

        when(recruitmentPublicService.findHiredApplicationId(13L, 3L)).thenReturn(Optional.of(8L));
        when(placementRepository.existsByApplicationIdAndStatus(
                        8L, InternshipPlacementStatus.PLACED))
                .thenReturn(true);
        ConflictException duplicate =
                assertThrows(
                        ConflictException.class,
                        () -> realTxService.preparePlacement(13L, 3L, "IOC-JB-2026-12", 7L));
        assertEquals("ALREADY_PLACED", duplicate.getCode());

        when(placementRepository.existsByApplicationIdAndStatus(
                        8L, InternshipPlacementStatus.PLACED))
                .thenReturn(false);
        when(placementRepository.existsByUserIdAndBatchIdAndStatus(
                        3L, "IOC-JB-2026-12", InternshipPlacementStatus.PLACED))
                .thenReturn(false);
        when(identityPublicService.findLmsUserIdByUserId(3L)).thenReturn(Optional.empty());
        assertThrows(
                ValidationException.class,
                () -> realTxService.preparePlacement(13L, 3L, "IOC-JB-2026-12", 7L));
    }

    @Test
    @DisplayName(
            "cancelPlacement throws 404 when missing and 409 PLACEMENT_ALREADY_CANCELLED on re-cancel")
    void cancelPlacementGuardsAndSuccess() {
        assertThrows(ResourceNotFoundException.class, () -> service.cancelPlacement(0L));

        when(placementRepository.findByIdForUpdate(999L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.cancelPlacement(999L));

        InternshipPlacement alreadyCancelled = new InternshipPlacement();
        ReflectionTestUtils.setField(alreadyCancelled, "id", 2L);
        alreadyCancelled.setStatus(InternshipPlacementStatus.CANCELLED);
        when(placementRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(alreadyCancelled));
        ConflictException conflict =
                assertThrows(ConflictException.class, () -> service.cancelPlacement(2L));
        assertEquals("PLACEMENT_ALREADY_CANCELLED", conflict.getCode());

        InternshipPlacement active = new InternshipPlacement();
        ReflectionTestUtils.setField(active, "id", 1L);
        active.setJobId(14L);
        active.setUserId(3L);
        active.setApplicationId(9L);
        active.setBatchId("IOC-JB-2026-09");
        active.setStatus(InternshipPlacementStatus.PLACED);
        active.setPlacedBy(7L);
        active.setPlacedAt(NOW_UTC);
        when(placementRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(active));
        when(placementRepository.saveAndFlush(active)).thenReturn(active);

        InternshipPlacementResponse response = service.cancelPlacement(1L);
        assertEquals(InternshipPlacementStatus.CANCELLED, response.status());
    }

    @Test
    @DisplayName(
            "getCompanyInterns throws 404 when companyId missing and rounds progressScore HALF_UP scale 2")
    void getCompanyInternsCalculatesProgressScore() {
        assertThrows(ResourceNotFoundException.class, () -> service.getCompanyInterns(null));
        assertThrows(ResourceNotFoundException.class, () -> service.getCompanyInterns(0L));

        when(jobQueryService.findJobIdsByCompanyId(1L)).thenReturn(Set.of(14L));
        InternshipPlacement placement = new InternshipPlacement();
        ReflectionTestUtils.setField(placement, "id", 1L);
        placement.setJobId(14L);
        placement.setUserId(1L);
        placement.setApplicationId(9L);
        placement.setBatchId("IOC-JB-2026-09");
        placement.setStatus(InternshipPlacementStatus.PLACED);
        placement.setPlacedBy(7L);
        placement.setPlacedAt(NOW_UTC);
        when(placementRepository.findAllByJobIdInAndStatusOrderByPlacedAtDescIdDesc(
                        Set.of(14L), InternshipPlacementStatus.PLACED))
                .thenReturn(List.of(placement));
        when(jobQueryService.findInternshipJobsByIds(Set.of(14L)))
                .thenReturn(
                        Map.of(
                                14L,
                                new InternshipJobSummaryDto(
                                        14L,
                                        "Backend IOC",
                                        1L,
                                        "Nam Phuong",
                                        "INTERNSHIP",
                                        "APPROVED",
                                        "IOC-JB-2026-09",
                                        12,
                                        NOW_UTC.plusDays(10),
                                        NOW_UTC)));
        when(identityPublicService.getUsersByIds(Set.of(1L)))
                .thenReturn(
                        Map.of(
                                1L,
                                new UserSummaryDto(
                                        1L, "Nguyễn Văn An", "candidate1@rikkeijobs.test")));

        Internship internship = new Internship();
        internship.setUserId(1L);
        internship.setBatchId("IOC-JB-2026-09");
        internship.setBatchName("IOC Java Backend 09/2026");
        internship.setMentorEmail("mentor1@rikkeijobs.test");
        internship.setFinalScore(new BigDecimal("8.50"));

        InternshipTask t1 = new InternshipTask();
        t1.setAcceptedScore(new BigDecimal("9.00"));
        t1.setAcceptedAt(NOW_UTC.minusDays(3));
        InternshipTask t2 = new InternshipTask();
        t2.setAcceptedScore(new BigDecimal("8.00"));
        t2.setAcceptedAt(NOW_UTC.minusDays(2));
        InternshipTask t3 = new InternshipTask();
        t3.setAcceptedScore(new BigDecimal("8.50"));
        t3.setAcceptedAt(NOW_UTC.minusDays(1));
        InternshipTask pendingTask = new InternshipTask();
        pendingTask.setAcceptedScore(new BigDecimal("10.00"));
        pendingTask.setAcceptedAt(null);
        internship.setTasks(List.of(t1, t2, t3, pendingTask));

        when(internshipRepository.findAllByUserIdInAndBatchIdIn(anySet(), anySet()))
                .thenReturn(List.of(internship));

        List<CompanyInternResponse> interns = service.getCompanyInterns(1L);
        assertEquals(1, interns.size());
        assertEquals(3L, interns.get(0).acceptedTaskCount());
        assertEquals(new BigDecimal("8.50"), interns.get(0).progressScore());
        assertEquals(new BigDecimal("8.50"), interns.get(0).finalScore());

        t1.setAcceptedAt(null);
        t2.setAcceptedAt(null);
        t3.setAcceptedAt(null);
        List<CompanyInternResponse> noAccepted = service.getCompanyInterns(1L);
        assertEquals(0L, noAccepted.get(0).acceptedTaskCount());
        assertNull(noAccepted.get(0).progressScore());
    }

    @Test
    @DisplayName(
            "ExternalApiClient.postPmBatchMember encodes path, rejects / and .., fast-fails, and maps 401->503")
    void externalApiClientPostPmBatchMemberContract() throws IOException {
        AtomicInteger statusToReturn = new AtomicInteger(201);
        AtomicInteger calls = new AtomicInteger(0);
        AtomicReference<String> lastRawPath = new AtomicReference<>();
        AtomicReference<String> lastBody = new AtomicReference<>();
        AtomicReference<String> lastKey = new AtomicReference<>();

        HttpServer server =
                HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext(
                "/pm/batches/",
                exchange -> {
                    calls.incrementAndGet();
                    lastRawPath.set(exchange.getRequestURI().getRawPath());
                    lastKey.set(exchange.getRequestHeaders().getFirst("X-Service-Key"));
                    lastBody.set(
                            new String(
                                    exchange.getRequestBody().readAllBytes(),
                                    StandardCharsets.UTF_8));
                    byte[] resp = "{}".getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(statusToReturn.get(), resp.length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(resp);
                    }
                });
        server.start();
        try {
            ExternalApiProperties props = new ExternalApiProperties();
            props.setBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
            props.setServiceKey("dev-key");
            props.setTimeoutSeconds(2);
            props.setMaxRetries(2);
            ExternalApiClient client = new ExternalApiClient(props, new ObjectMapper());

            assertThrows(
                    ValidationException.class,
                    () -> client.postPmBatchMember("bad/batch", "lms-sv-001"));
            assertThrows(
                    ValidationException.class,
                    () -> client.postPmBatchMember("../etc", "lms-sv-001"));
            assertEquals(0, calls.get());

            client.postPmBatchMember("IOC JB 2026", "lms-sv-003");
            assertEquals("/pm/batches/IOC%20JB%202026/members", lastRawPath.get());
            assertEquals("dev-key", lastKey.get());
            assertEquals("{\"lmsUserId\":\"lms-sv-003\"}", lastBody.get());

            calls.set(0);
            statusToReturn.set(401);
            assertThrows(
                    ExternalUnavailableException.class,
                    () -> client.postPmBatchMember("IOC-1", "lms-sv-003"));
            assertEquals(1, calls.get());

            statusToReturn.set(404);
            assertThrows(
                    ExternalResourceNotFoundException.class,
                    () -> client.postPmBatchMember("IOC-1", "lms-sv-003"));

            statusToReturn.set(409);
            assertThrows(
                    ConflictException.class, () -> client.postPmBatchMember("IOC-1", "lms-sv-003"));

            statusToReturn.set(400);
            assertThrows(
                    ValidationException.class,
                    () -> client.postPmBatchMember("IOC-1", "lms-sv-003"));

            calls.set(0);
            statusToReturn.set(500);
            assertThrows(
                    ExternalUnavailableException.class,
                    () -> client.postPmBatchMember("IOC-1", "lms-sv-003"));
            assertEquals(1, calls.get(), "postPmBatchMember must NOT retry");
        } finally {
            server.stop(0);
        }
    }

    @Test
    @DisplayName(
            "getCompanyInternDetail enforces company/user guards, excludes foreign company, and aggregates batches")
    void getCompanyInternDetailGuardsAndAggregation() {
        assertThrows(
                ResourceNotFoundException.class, () -> service.getCompanyInternDetail(null, 3L));
        assertThrows(ValidationException.class, () -> service.getCompanyInternDetail(1L, 0L));

        InternshipPlacement otherCompanyPlacement = new InternshipPlacement();
        ReflectionTestUtils.setField(otherCompanyPlacement, "id", 1L);
        otherCompanyPlacement.setJobId(14L);
        otherCompanyPlacement.setUserId(3L);
        otherCompanyPlacement.setApplicationId(9L);
        otherCompanyPlacement.setBatchId("IOC-JB-2026-09");
        otherCompanyPlacement.setStatus(InternshipPlacementStatus.PLACED);
        otherCompanyPlacement.setPlacedAt(NOW_UTC);

        when(placementRepository.findAllByUserIdAndStatusOrderByPlacedAtDescIdDesc(
                        3L, InternshipPlacementStatus.PLACED))
                .thenReturn(List.of(otherCompanyPlacement));
        when(jobQueryService.findInternshipJobsByIds(Set.of(14L)))
                .thenReturn(
                        Map.of(
                                14L,
                                new InternshipJobSummaryDto(
                                        14L,
                                        "Backend IOC",
                                        1L,
                                        "Nam Phuong",
                                        "INTERNSHIP",
                                        "APPROVED",
                                        "IOC-JB-2026-09",
                                        12,
                                        NOW_UTC.plusDays(10),
                                        NOW_UTC)));

        assertThrows(ResourceNotFoundException.class, () -> service.getCompanyInternDetail(2L, 3L));

        Internship internship = new Internship();
        ReflectionTestUtils.setField(internship, "id", 2L);
        internship.setUserId(3L);
        internship.setBatchId("IOC-JB-2026-09");
        internship.setBatchName("IOC Java Backend 09/2026");
        internship.setTopicName("Đặt lịch phòng họp");
        internship.setGroupName("Nhóm 2");
        internship.setMentorEmail("mentor-ioc@rikkei.edu.vn");
        internship.setFinalScore(null);

        InternshipTask t1 = new InternshipTask();
        ReflectionTestUtils.setField(t1, "id", 10L);
        t1.setTitle("Task 1");
        t1.setAcceptedScore(new BigDecimal("8.50"));
        t1.setAcceptedAt(OffsetDateTime.parse("2026-10-13T10:00:00+07:00"));
        InternshipTask t2 = new InternshipTask();
        ReflectionTestUtils.setField(t2, "id", 11L);
        t2.setTitle("Task 2");
        t2.setAcceptedScore(new BigDecimal("9.00"));
        t2.setAcceptedAt(OffsetDateTime.parse("2026-10-15T16:30:00+07:00"));
        internship.setTasks(List.of(t1, t2));

        when(internshipRepository.findAllByUserIdInAndBatchIdIn(
                        Set.of(3L), Set.of("IOC-JB-2026-09")))
                .thenReturn(List.of(internship));
        when(evaluationPublicService.getSubmittedEvaluationsForProfile(3L)).thenReturn(List.of());
        when(identityPublicService.getUsersByIds(Set.of(3L)))
                .thenReturn(
                        Map.of(
                                3L,
                                new UserSummaryDto(
                                        3L, "Lê Minh Châu", "candidate3@rikkeijobs.test")));
        when(identityPublicService.findLmsUserIdByUserId(3L)).thenReturn(Optional.of("lms-sv-003"));

        CompanyInternDetailResponse detail = service.getCompanyInternDetail(1L, 3L);
        assertEquals(3L, detail.userId());
        assertEquals("Lê Minh Châu", detail.fullName());
        assertEquals("lms-sv-003", detail.lmsUserId());
        assertEquals(1L, detail.companyId());
        assertEquals(1, detail.batches().size());

        var batch = detail.batches().get(0);
        assertTrue(batch.inProgress());
        assertNull(batch.finalScore());
        assertEquals(2, batch.acceptedTaskCount());
        assertEquals(new BigDecimal("8.75"), batch.averageAcceptedScore());
        assertEquals(1, batch.weeklyAcceptedTasks().size());
        assertEquals("2026-10-12", batch.weeklyAcceptedTasks().get(0).weekStart());
        assertEquals("12/10", batch.weeklyAcceptedTasks().get(0).weekLabel());
        assertEquals(2, batch.weeklyAcceptedTasks().get(0).acceptedCount());
        assertEquals(0, batch.mentorComments().size());
    }
}
