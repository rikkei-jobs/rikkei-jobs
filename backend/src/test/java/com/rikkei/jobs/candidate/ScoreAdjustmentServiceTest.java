package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.model.ScoreAdjustment;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.SkillScoreId;
import com.rikkei.jobs.candidate.repository.ScoreAdjustmentRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.service.BadgeEvaluationService;
import com.rikkei.jobs.candidate.service.CandidateSkillLockService;
import com.rikkei.jobs.candidate.service.CompositeCompetencyService;
import com.rikkei.jobs.candidate.service.ScoreAdjustmentService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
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
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("DG-03 ScoreAdjustmentService Unit Tests")
class ScoreAdjustmentServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-10T11:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);

    @Mock private ScoreAdjustmentRepository scoreAdjustmentRepository;
    @Mock private SkillScoreRepository skillScoreRepository;
    @Mock private CompositeCompetencyService compositeCompetencyService;
    @Mock private BadgeEvaluationService badgeEvaluationService;
    @Mock private CandidateSkillLockService candidateSkillLockService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private SkillCatalogService skillCatalogService;

    private ScoreAdjustmentService service;

    @BeforeEach
    void setUp() {
        service =
                new ScoreAdjustmentService(
                        scoreAdjustmentRepository,
                        skillScoreRepository,
                        compositeCompetencyService,
                        badgeEvaluationService,
                        candidateSkillLockService,
                        identityPublicService,
                        skillCatalogService,
                        FIXED_CLOCK);
    }

    @Test
    @DisplayName(
            "Validates userId, skillId bounds, score range, and non-blank reason with 400 ValidationException")
    void validatesInputsWith400() {
        assertThrows(
                ValidationException.class,
                () -> service.adjustScore(0L, 1L, new BigDecimal("85.00"), "Reason", 8L));
        assertThrows(
                ValidationException.class,
                () -> service.adjustScore(1L, -5L, new BigDecimal("85.00"), "Reason", 8L));
        assertThrows(
                ValidationException.class,
                () ->
                        service.adjustScore(
                                1L,
                                (long) Integer.MAX_VALUE + 1L,
                                new BigDecimal("85.00"),
                                "Reason",
                                8L));
        assertThrows(
                ValidationException.class,
                () -> service.adjustScore(1L, 1L, new BigDecimal("100.01"), "Reason", 8L));
        assertThrows(
                ValidationException.class,
                () -> service.adjustScore(1L, 1L, new BigDecimal("-0.01"), "Reason", 8L));
        assertThrows(
                ValidationException.class,
                () -> service.adjustScore(1L, 1L, new BigDecimal("85.00"), "   ", 8L));
        assertThrows(
                ValidationException.class,
                () -> service.removeAdjustment(1L, (long) Integer.MAX_VALUE + 5L));
    }

    @Test
    @DisplayName("Throws 404 ResourceNotFoundException when user or skill does not exist")
    void throws404WhenUserOrSkillMissing() {
        when(identityPublicService.existsById(999L)).thenReturn(false);
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.adjustScore(999L, 1L, new BigDecimal("85.00"), "Valid", 8L));

        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(skillCatalogService.findByIds(List.of(999))).thenReturn(Map.of());
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.adjustScore(1L, 999L, new BigDecimal("85.00"), "Valid", 8L));
    }

    @Test
    @DisplayName(
            "Acquires lock, flushes closing previous adjustment BEFORE inserting new one, then recomputes")
    void flushesPreviousAdjustmentBeforeInsertingNew() {
        OffsetDateTime now = OffsetDateTime.now(FIXED_CLOCK);
        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(skillCatalogService.findByIds(List.of(1)))
                .thenReturn(Map.of(1, new SkillDto(1, "JAVA", "Java", "PROGRAMMING")));

        SkillScore current = new SkillScore(1L, 1);
        current.update(new BigDecimal("80.33"), null, SkillLevel.ADVANCED, now.minusDays(1));
        when(skillScoreRepository.findById(new SkillScoreId(1L, 1)))
                .thenReturn(Optional.of(current));

        ScoreAdjustment previous =
                new ScoreAdjustment(
                        1L,
                        1,
                        new BigDecimal("80.33"),
                        new BigDecimal("86.00"),
                        "First",
                        8L,
                        now.minusHours(2));
        when(scoreAdjustmentRepository.findByUserIdAndSkillIdAndRemovedAtIsNull(1L, 1))
                .thenReturn(Optional.of(previous));

        service.adjustScore(1L, 1L, new BigDecimal("92.5"), "Second calibration", 8L);

        assertEquals(now, previous.getRemovedAt());
        InOrder order =
                inOrder(
                        candidateSkillLockService,
                        scoreAdjustmentRepository,
                        compositeCompetencyService,
                        badgeEvaluationService);
        order.verify(candidateSkillLockService).acquireUserLock(1L);
        order.verify(scoreAdjustmentRepository).saveAndFlush(previous);
        order.verify(scoreAdjustmentRepository).saveAndFlush(any(ScoreAdjustment.class));
        order.verify(compositeCompetencyService).recomputeComposite(1L);
        order.verify(badgeEvaluationService).evaluateUserBadges(1L);
    }

    @Test
    @DisplayName(
            "removeAdjustment throws 404 when no active adjustment, otherwise removes and recomputes")
    void removeAdjustmentFlow() {
        when(identityPublicService.existsById(1L)).thenReturn(true);
        when(skillCatalogService.findByIds(List.of(9)))
                .thenReturn(Map.of(9, new SkillDto(9, "DOCKER", "Docker", "DEVOPS")));
        when(scoreAdjustmentRepository.findByUserIdAndSkillIdAndRemovedAtIsNull(1L, 9))
                .thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service.removeAdjustment(1L, 9L));

        ScoreAdjustment active =
                new ScoreAdjustment(
                        1L,
                        9,
                        null,
                        new BigDecimal("80.00"),
                        "Manual",
                        8L,
                        OffsetDateTime.now(FIXED_CLOCK).minusHours(1));
        when(scoreAdjustmentRepository.findByUserIdAndSkillIdAndRemovedAtIsNull(1L, 9))
                .thenReturn(Optional.of(active));

        service.removeAdjustment(1L, 9L);

        assertNotNull(active.getRemovedAt());
        InOrder order =
                inOrder(
                        candidateSkillLockService,
                        scoreAdjustmentRepository,
                        compositeCompetencyService,
                        badgeEvaluationService);
        order.verify(candidateSkillLockService).acquireUserLock(1L);
        order.verify(scoreAdjustmentRepository).saveAndFlush(active);
        order.verify(compositeCompetencyService).recomputeComposite(1L);
        order.verify(badgeEvaluationService).evaluateUserBadges(1L);
    }
}
