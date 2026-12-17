package com.rikkei.jobs.integration.pm.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.response.EvaluationResponse;
import com.rikkei.jobs.assessment.dto.response.EvaluationTemplateResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import com.rikkei.jobs.assessment.service.EvaluationService;
import com.rikkei.jobs.assessment.service.EvaluationTemplateService;
import com.rikkei.jobs.common.exception.EvaluationLinkExpiredException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.dto.MentorLinkSessionDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkRequest;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.dto.ResolveEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.model.EvaluationLink;
import com.rikkei.jobs.integration.pm.repository.EvaluationLinkRepository;
import com.rikkei.jobs.integration.pm.service.impl.EvaluationLinkServiceImpl;
import com.rikkei.jobs.internship.service.InternshipPublicService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("EvaluationLinkServiceImpl Unit Tests (Token Hashing, Expiry & Fallback)")
class EvaluationLinkServiceImplTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-01T08:00:00Z");

    @Mock private EvaluationLinkRepository linkRepository;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private InternshipPublicService internshipPublicService;
    @Mock private EvaluationTemplateService evaluationTemplateService;
    @Mock private EvaluationService evaluationService;

    private MutableClock clock;
    private EvaluationLinkServiceImpl service;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(BASE_INSTANT, ZoneOffset.UTC);
        service =
                new EvaluationLinkServiceImpl(
                        linkRepository,
                        identityPublicService,
                        internshipPublicService,
                        evaluationTemplateService,
                        evaluationService,
                        clock,
                        "https://jobs.rikkei.edu.vn/");
    }

    @Test
    @DisplayName("createLink rejects control/hidden characters before trim and invalid ASCII email")
    void shouldRejectForbiddenCharsAndInvalidEmails() {
        assertThrows(
                ValidationException.class,
                () ->
                        service.createLink(
                                new CreateEvaluationLinkRequest(
                                        "mentor@rikkei.edu.vn\n", "lms-sv-003", "IOC-JB")));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createLink(
                                new CreateEvaluationLinkRequest(
                                        "mentor\u200B@rikkei.edu.vn", "lms-sv-003", "IOC-JB")));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createLink(
                                new CreateEvaluationLinkRequest(
                                        "mentor@rikkei.edu.vn", "lms\u00A0sv-003", "IOC-JB")));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createLink(
                                new CreateEvaluationLinkRequest(
                                        "mentor@rikkei.edu.vn", "lms-sv-003", "IOC\tJB")));
        assertThrows(
                ValidationException.class,
                () ->
                        service.createLink(
                                new CreateEvaluationLinkRequest(
                                        "\u0430dmin@rikkei.edu.vn", "lms-sv-003", "IOC-JB")));

        verify(linkRepository, never()).save(any());
    }

    @Test
    @DisplayName("createLink hashes >=32-byte URL-safe token with SHA-256 and sets 7-day expiry")
    void shouldHashHighEntropyTokenAndPersistLink() throws Exception {
        when(identityPublicService.findCandidateIdByLmsUserId("lms-sv-003"))
                .thenReturn(Optional.of(3L));
        when(internshipPublicService.isMentorAssignedToBatch(
                        3L, "IOC-JB-2026-09", "mentor-ioc@rikkei.edu.vn"))
                .thenReturn(true);

        CreateEvaluationLinkResponse response =
                service.createLink(
                        new CreateEvaluationLinkRequest(
                                "  Mentor-IOC@Rikkei.Edu.VN ", " lms-sv-003 ", " IOC-JB-2026-09 "));

        assertTrue(response.url().startsWith("https://jobs.rikkei.edu.vn/evaluate/"));
        String token = response.url().substring("https://jobs.rikkei.edu.vn/evaluate/".length());
        byte[] decoded = Base64.getUrlDecoder().decode(token);
        assertTrue(decoded.length >= 32, "Token must carry >= 32 random bytes");
        assertTrue(token.matches("^[A-Za-z0-9_-]+$"));

        ArgumentCaptor<EvaluationLink> captor = ArgumentCaptor.forClass(EvaluationLink.class);
        verify(linkRepository).save(captor.capture());
        EvaluationLink saved = captor.getValue();
        String expectedHash =
                HexFormat.of()
                        .formatHex(
                                MessageDigest.getInstance("SHA-256")
                                        .digest(token.getBytes(StandardCharsets.UTF_8)));
        assertEquals(expectedHash, saved.getTokenHash());
        assertNotEquals(token, saved.getTokenHash());
        assertEquals("mentor-ioc@rikkei.edu.vn", saved.getMentorEmail());
        assertEquals(3L, saved.getUserId());
        assertEquals("IOC-JB-2026-09", saved.getBatchId());
        OffsetDateTime expectedCreatedAt = OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC);
        assertEquals(expectedCreatedAt, saved.getCreatedAt());
        assertEquals(expectedCreatedAt.plusDays(7), saved.getExpiresAt());
    }

    @Test
    @DisplayName(
            "resolveLink validates URL-safe token format and enforces 404/410 expiry boundaries")
    void shouldValidateTokenFormatAndEnforceExpiry() {
        assertThrows(ValidationException.class, () -> service.resolveLink(" "));
        assertThrows(ValidationException.class, () -> service.resolveLink("bad token"));
        assertThrows(ValidationException.class, () -> service.resolveLink("bad$token"));
        verify(linkRepository, never()).findByTokenHash(any());

        when(linkRepository.findByTokenHash(any())).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.resolveLink("missing-token_1"));

        EvaluationLink expired = new EvaluationLink();
        expired.setMentorEmail("mentor-ioc@rikkei.edu.vn");
        expired.setUserId(3L);
        expired.setBatchId("IOC-JB-2026-09");
        expired.setExpiresAt(
                OffsetDateTime.ofInstant(BASE_INSTANT.plus(Duration.ofDays(7)), ZoneOffset.UTC));
        when(linkRepository.findByTokenHash(any())).thenReturn(Optional.of(expired));

        clock.setInstant(BASE_INSTANT.plus(Duration.ofDays(7)));
        assertThrows(
                EvaluationLinkExpiredException.class, () -> service.resolveLink("valid_token-1"));
        verify(identityPublicService, never()).createOrFindMentorSession(any());
    }

    @Test
    @DisplayName(
            "resolveLink falls back to first active INTERNSHIP template and sets readOnly for SUBMITTED")
    @SuppressWarnings("unchecked")
    void shouldFallbackToActiveInternshipTemplateAndSetReadOnlyForSubmitted() {
        EvaluationLink link = new EvaluationLink();
        link.setMentorEmail("mentor-ioc@rikkei.edu.vn");
        link.setUserId(3L);
        link.setBatchId("IOC-JB-2026-09");
        link.setExpiresAt(
                OffsetDateTime.ofInstant(BASE_INSTANT.plus(Duration.ofDays(7)), ZoneOffset.UTC));
        when(linkRepository.findByTokenHash(any())).thenReturn(Optional.of(link));

        MentorLinkSessionDto session =
                new MentorLinkSessionDto(
                        "jwt-mentor",
                        15L,
                        "mentor-ioc@rikkei.edu.vn",
                        "mentor ioc",
                        "MENTOR",
                        null,
                        "ACTIVE",
                        false);
        when(identityPublicService.createOrFindMentorSession("mentor-ioc@rikkei.edu.vn"))
                .thenReturn(session);
        when(internshipPublicService.isMentorAssignedToBatch(
                        3L, "IOC-JB-2026-09", "mentor-ioc@rikkei.edu.vn"))
                .thenReturn(true);

        lenient()
                .when(
                        evaluationTemplateService.getTemplates(
                                "Java Backend", EvaluationContext.INTERNSHIP))
                .thenReturn(List.of());
        when(evaluationTemplateService.getTemplates(null, EvaluationContext.INTERNSHIP))
                .thenReturn(
                        List.of(
                                new EvaluationTemplateResponse(
                                        25L,
                                        "General Internship",
                                        "QA",
                                        EvaluationContext.INTERNSHIP,
                                        true,
                                        List.of()),
                                new EvaluationTemplateResponse(
                                        12L,
                                        "Backend Alt",
                                        "Backend",
                                        EvaluationContext.INTERNSHIP,
                                        true,
                                        List.of())));

        when(internshipPublicService.getCandidateBatchIds(3L)).thenReturn(Set.of("IOC-JB-2026-09"));
        when(evaluationService.findOrCreateInternshipEvaluation(
                        any(Supplier.class),
                        eq(15L),
                        eq(3L),
                        eq("IOC-JB-2026-09"),
                        eq(Set.of("IOC-JB-2026-09"))))
                .thenAnswer(
                        inv -> {
                            Supplier<Long> supplier = inv.getArgument(0);
                            Long resolvedTemplateId = supplier.get();
                            assertEquals(12L, resolvedTemplateId);
                            return new EvaluationResponse(
                                    901L,
                                    resolvedTemplateId,
                                    "Backend Alt",
                                    "Backend",
                                    true,
                                    List.of(),
                                    3L,
                                    15L,
                                    EvaluationContext.INTERNSHIP,
                                    "IOC-JB-2026-09",
                                    null,
                                    EvaluationStatus.SUBMITTED,
                                    "Hoàn thành tốt",
                                    OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC),
                                    List.of());
                        });

        ResolveEvaluationLinkResponse resolved = service.resolveLink("valid-url-safe_token-001");

        assertEquals("jwt-mentor", resolved.accessToken());
        assertEquals(901L, resolved.evaluationId());
        assertEquals("IOC-JB-2026-09", resolved.batchId());
        assertEquals(EvaluationStatus.SUBMITTED, resolved.status());
        assertTrue(resolved.readOnly());
        assertNotNull(link.getUsedAt());
        assertEquals(901L, link.getEvaluationId());
        assertFalse(resolved.user().mustChangePassword());
    }
}
