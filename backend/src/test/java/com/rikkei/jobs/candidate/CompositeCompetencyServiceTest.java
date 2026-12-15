package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.SkillSourceContributionDto;
import com.rikkei.jobs.candidate.model.CandidateTarget;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.PositionSkill;
import com.rikkei.jobs.candidate.model.ScoreAdjustment;
import com.rikkei.jobs.candidate.model.ScoreWeight;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateTargetRepository;
import com.rikkei.jobs.candidate.repository.PositionSkillRepository;
import com.rikkei.jobs.candidate.repository.ScoreAdjustmentRepository;
import com.rikkei.jobs.candidate.repository.ScoreWeightRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.service.CompositeCompetencyService;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.service.JobQueryService;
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
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
@DisplayName("DG-03 CompositeCompetencyService Unit Tests")
class CompositeCompetencyServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-10T09:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);

    @Mock private SkillEvidenceRepository skillEvidenceRepository;
    @Mock private SkillScoreRepository skillScoreRepository;
    @Mock private ScoreWeightRepository scoreWeightRepository;
    @Mock private ScoreAdjustmentRepository scoreAdjustmentRepository;
    @Mock private CandidateTargetRepository candidateTargetRepository;
    @Mock private PositionSkillRepository positionSkillRepository;
    @Mock private JobQueryService jobQueryService;
    @Mock private SkillCatalogService skillCatalogService;

    private CompositeCompetencyService service;

    @BeforeEach
    void setUp() {
        service =
                new CompositeCompetencyService(
                        skillEvidenceRepository,
                        skillScoreRepository,
                        scoreWeightRepository,
                        scoreAdjustmentRepository,
                        candidateTargetRepository,
                        positionSkillRepository,
                        jobQueryService,
                        skillCatalogService,
                        FIXED_CLOCK);
    }

    private static List<ScoreWeight> defaultWeights() {
        return List.of(
                new ScoreWeight("LMS", 30),
                new ScoreWeight("EXAM", 20),
                new ScoreWeight("INTERNSHIP", 25),
                new ScoreWeight("MENTOR", 25));
    }

    @Test
    @DisplayName(
            "Calculates 3-source weighted composite score (80.33) and changes when weights change")
    void calculatesThreeSourceCompositeAndReflectsWeightChanges() {
        OffsetDateTime now = OffsetDateTime.now(FIXED_CLOCK);
        List<SkillEvidence> evidences =
                List.of(
                        new SkillEvidence(
                                1L,
                                1,
                                EvidenceSource.LMS,
                                "JAVA01",
                                "Java recent",
                                new BigDecimal("85.00"),
                                new BigDecimal("0.70"),
                                now.minusDays(30),
                                true),
                        new SkillEvidence(
                                1L,
                                1,
                                EvidenceSource.LMS,
                                "JAVA01",
                                "Java old",
                                new BigDecimal("60.00"),
                                new BigDecimal("0.70"),
                                now.minusDays(500),
                                true),
                        new SkillEvidence(
                                1L,
                                1,
                                EvidenceSource.EXAM,
                                "EX-JAVA",
                                "Exam",
                                new BigDecimal("80.00"),
                                new BigDecimal("0.80"),
                                now.minusDays(10),
                                true),
                        new SkillEvidence(
                                1L,
                                1,
                                EvidenceSource.INTERNSHIP,
                                "IOC-JB",
                                "IOC",
                                new BigDecimal("85.00"),
                                new BigDecimal("0.30"),
                                now.minusDays(14),
                                true));

        when(skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(1L)).thenReturn(evidences);
        when(scoreWeightRepository.findAll()).thenReturn(defaultWeights());
        when(scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(1L)).thenReturn(List.of());
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of());

        int updated = service.recomputeComposite(1L);
        assertEquals(1, updated);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<SkillScore>> savedCaptor = ArgumentCaptor.forClass(List.class);
        verify(skillScoreRepository).saveAll(savedCaptor.capture());
        SkillScore saved = savedCaptor.getValue().getFirst();
        assertEquals(new BigDecimal("80.33"), saved.getVerifiedScore());
        assertEquals(SkillLevel.ADVANCED, saved.getLevel());

        // Weight change: LMS 50 / EXAM 50 / INTERNSHIP 0 / MENTOR 0 => (76.67*50 + 80.00*50)/100 =
        // 78.34
        when(scoreWeightRepository.findAll())
                .thenReturn(
                        List.of(
                                new ScoreWeight("LMS", 50),
                                new ScoreWeight("EXAM", 50),
                                new ScoreWeight("INTERNSHIP", 0),
                                new ScoreWeight("MENTOR", 0)));
        service.recomputeComposite(1L);

        verify(skillScoreRepository, org.mockito.Mockito.times(2)).saveAll(savedCaptor.capture());
        SkillScore reweighted = savedCaptor.getValue().getFirst();
        assertEquals(new BigDecimal("78.34"), reweighted.getVerifiedScore());
    }

    @Test
    @DisplayName(
            "Active adjustment overrides evidence; removing adjustment on 0-evidence skill deletes orphan row")
    void activeAdjustmentOverridesAndZeroEvidenceCleanupDeletesRow() {
        OffsetDateTime now = OffsetDateTime.now(FIXED_CLOCK);
        ScoreAdjustment active =
                new ScoreAdjustment(
                        1L,
                        9,
                        null,
                        new BigDecimal("88.50"),
                        "Manual calibration",
                        8L,
                        now.minusHours(1));
        when(skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(1L)).thenReturn(List.of());
        when(scoreWeightRepository.findAll()).thenReturn(defaultWeights());
        when(scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(1L))
                .thenReturn(List.of(active));
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of());

        int updated = service.recomputeComposite(1L);
        assertEquals(1, updated);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<SkillScore>> savedCaptor = ArgumentCaptor.forClass(List.class);
        verify(skillScoreRepository).saveAll(savedCaptor.capture());
        SkillScore overridden = savedCaptor.getValue().getFirst();
        assertEquals(new BigDecimal("88.50"), overridden.getVerifiedScore());
        assertEquals(SkillLevel.EXPERT, overridden.getLevel());

        // After DELETE adjustment, skill 9 has 0 evidences and selfScore == null -> deleted
        // cleanly.
        when(scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(1L)).thenReturn(List.of());
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of(overridden));

        int afterDeleteCount = service.recomputeComposite(1L);
        assertEquals(0, afterDeleteCount);
        verify(skillScoreRepository).deleteAll(List.of(overridden));
    }

    @Test
    @DisplayName(
            "Removing adjustment on SELF-only skill clears verifiedScore while preserving selfScore")
    void removingAdjustmentPreservesSelfScore() {
        OffsetDateTime now = OffsetDateTime.now(FIXED_CLOCK);
        SkillScore selfAndOverridden = new SkillScore(1L, 17);
        selfAndOverridden.update(
                new BigDecimal("85.00"), new BigDecimal("70.00"), SkillLevel.EXPERT, now);

        when(skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(1L)).thenReturn(List.of());
        when(scoreWeightRepository.findAll()).thenReturn(defaultWeights());
        when(scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(1L)).thenReturn(List.of());
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of(selfAndOverridden));

        service.recomputeComposite(1L);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<SkillScore>> savedCaptor = ArgumentCaptor.forClass(List.class);
        verify(skillScoreRepository).saveAll(savedCaptor.capture());
        SkillScore updated = savedCaptor.getValue().getFirst();
        assertEquals(null, updated.getVerifiedScore());
        assertEquals(new BigDecimal("70.00"), updated.getSelfScore());
        assertEquals(null, updated.getLevel());
    }

    @Test
    @DisplayName("Overall competency averages target POSITION and JOB skills via Rule 14 seams")
    void calculatesOverallScoreForPositionAndJobTargets() {
        when(candidateTargetRepository.findById(1L)).thenReturn(Optional.empty());
        assertTrue(service.calculateOverallScore(1L).isEmpty());

        // POSITION target with 2 skills (1 scored 80.33, 1 missing -> avg 40.17)
        CandidateTarget posTarget = new CandidateTarget(1L);
        posTarget.choosePosition(10L, OffsetDateTime.now(FIXED_CLOCK));
        when(candidateTargetRepository.findById(1L)).thenReturn(Optional.of(posTarget));
        PositionSkill posSkill1 = new PositionSkill();
        ReflectionTestUtils.setField(posSkill1, "positionId", 10L);
        ReflectionTestUtils.setField(posSkill1, "skillId", 1);
        ReflectionTestUtils.setField(posSkill1, "minScore", 70);
        PositionSkill posSkill2 = new PositionSkill();
        ReflectionTestUtils.setField(posSkill2, "positionId", 10L);
        ReflectionTestUtils.setField(posSkill2, "skillId", 9);
        ReflectionTestUtils.setField(posSkill2, "minScore", 60);
        when(positionSkillRepository.findByPositionId(10L))
                .thenReturn(List.of(posSkill1, posSkill2));
        SkillScore javaScore = new SkillScore(1L, 1);
        javaScore.update(
                new BigDecimal("80.33"),
                null,
                SkillLevel.ADVANCED,
                OffsetDateTime.now(FIXED_CLOCK));
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of(javaScore));

        assertEquals(Optional.of(new BigDecimal("40.17")), service.calculateOverallScore(1L));

        // JOB target resolved via JobQueryService + SkillCatalogService
        CandidateTarget jobTarget = new CandidateTarget(1L);
        jobTarget.chooseJob(3L, OffsetDateTime.now(FIXED_CLOCK));
        when(candidateTargetRepository.findById(1L)).thenReturn(Optional.of(jobTarget));
        when(jobQueryService.getJobRequiredSkills(3L))
                .thenReturn(
                        List.of(
                                new JobSkillRequirementDto("JAVA", "Java", 80, true),
                                new JobSkillRequirementDto("SQL", "SQL", 70, false)));
        when(skillCatalogService.findByCodes(any()))
                .thenReturn(
                        Map.of(
                                "JAVA", new SkillDto(1, "JAVA", "Java", "PROGRAMMING"),
                                "SQL", new SkillDto(3, "SQL", "SQL", "BACKEND")));
        SkillScore sqlScore = new SkillScore(1L, 3);
        sqlScore.update(
                new BigDecimal("80.00"),
                null,
                SkillLevel.ADVANCED,
                OffsetDateTime.now(FIXED_CLOCK));
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of(javaScore, sqlScore));

        assertEquals(Optional.of(new BigDecimal("80.17")), service.calculateOverallScore(1L));
    }

    @Test
    @DisplayName("getSourceContributions returns per-source weighted breakdown")
    void returnsSourceContributions() {
        OffsetDateTime now = OffsetDateTime.now(FIXED_CLOCK);
        when(skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(1L))
                .thenReturn(
                        List.of(
                                new SkillEvidence(
                                        1L,
                                        1,
                                        EvidenceSource.LMS,
                                        "JAVA01",
                                        "LMS",
                                        new BigDecimal("80.00"),
                                        BigDecimal.ONE,
                                        now.minusDays(5),
                                        true),
                                new SkillEvidence(
                                        1L,
                                        1,
                                        EvidenceSource.EXAM,
                                        "EX-1",
                                        "Exam",
                                        new BigDecimal("90.00"),
                                        BigDecimal.ONE,
                                        now.minusDays(5),
                                        true)));
        when(scoreWeightRepository.findAll()).thenReturn(defaultWeights());

        Map<Integer, List<SkillSourceContributionDto>> result =
                service.getSourceContributions(1L, List.of(1));
        List<SkillSourceContributionDto> items = result.get(1);
        assertEquals(2, items.size());
        assertEquals("LMS", items.get(0).source());
        assertEquals(new BigDecimal("48.00"), items.get(0).contribution());
        assertEquals("EXAM", items.get(1).source());
        assertEquals(new BigDecimal("36.00"), items.get(1).contribution());
    }
}
