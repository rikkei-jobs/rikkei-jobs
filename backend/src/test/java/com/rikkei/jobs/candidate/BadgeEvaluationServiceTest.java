package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.model.Badge;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.UserBadge;
import com.rikkei.jobs.candidate.repository.BadgeRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.repository.UserBadgeRepository;
import com.rikkei.jobs.candidate.service.BadgeEvaluationService;
import com.rikkei.jobs.candidate.service.CandidateInternshipProvider;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
@DisplayName("DG-03 BadgeEvaluationService Unit Tests")
class BadgeEvaluationServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-10T10:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);

    @Mock private BadgeRepository badgeRepository;
    @Mock private UserBadgeRepository userBadgeRepository;
    @Mock private SkillCatalogService skillCatalogService;
    @Mock private SkillScoreRepository skillScoreRepository;
    @Mock private SkillEvidenceRepository skillEvidenceRepository;
    @Mock private CandidateInternshipProvider candidateInternshipProvider;

    private BadgeEvaluationService service;

    @BeforeEach
    void setUp() {
        service =
                new BadgeEvaluationService(
                        badgeRepository,
                        userBadgeRepository,
                        skillCatalogService,
                        skillScoreRepository,
                        skillEvidenceRepository,
                        candidateInternshipProvider,
                        new ObjectMapper(),
                        FIXED_CLOCK);
    }

    private static Badge badge(Long id, String code, String ruleJson) {
        Badge badge = new Badge();
        ReflectionTestUtils.setField(badge, "id", id);
        ReflectionTestUtils.setField(badge, "code", code);
        ReflectionTestUtils.setField(badge, "name", code);
        ReflectionTestUtils.setField(badge, "icon", "award");
        ReflectionTestUtils.setField(badge, "rule", ruleJson);
        return badge;
    }

    @Test
    @DisplayName(
            "Grants JAVA_MASTER (>= 85 from >= 2 verified sources) and IOC_COMPLETED (internship finalScore >= 7)")
    void grantsBothBadgesWhenCriteriaMet() {
        Badge javaMaster =
                badge(
                        1L,
                        "JAVA_MASTER",
                        "{\"type\":\"SKILL_SCORE\",\"skillCode\":\"JAVA\",\"minScore\":85,\"minSources\":2}");
        Badge iocCompleted =
                badge(2L, "IOC_COMPLETED", "{\"type\":\"INTERNSHIP_FINAL_SCORE\",\"minScore\":7}");
        when(badgeRepository.findAll()).thenReturn(List.of(javaMaster, iocCompleted));
        when(skillCatalogService.findByCodes(any()))
                .thenReturn(Map.of("JAVA", new SkillDto(1, "JAVA", "Java", "PROGRAMMING")));

        SkillScore javaScore = new SkillScore(1L, 1);
        javaScore.update(
                new BigDecimal("88.00"), null, SkillLevel.EXPERT, OffsetDateTime.now(FIXED_CLOCK));
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of(javaScore));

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
                                        new BigDecimal("90.00"),
                                        BigDecimal.ONE,
                                        now.minusDays(5),
                                        true),
                                new SkillEvidence(
                                        1L,
                                        1,
                                        EvidenceSource.EXAM,
                                        "EX-1",
                                        "Exam",
                                        new BigDecimal("86.00"),
                                        BigDecimal.ONE,
                                        now.minusDays(3),
                                        true)));

        when(candidateInternshipProvider.findInternships(1L))
                .thenReturn(
                        List.of(
                                new CandidateInternshipView(
                                        "IOC-JB-2026-09",
                                        "IOC",
                                        "Group 1",
                                        "Topic",
                                        LocalDate.of(2026, 9, 1),
                                        LocalDate.of(2026, 12, 15),
                                        new BigDecimal("8.50"))));
        when(userBadgeRepository.findByUserIdAndRevokedAtIsNull(1L)).thenReturn(List.of());

        service.evaluateUserBadges(1L);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<UserBadge>> captor = ArgumentCaptor.forClass(List.class);
        verify(userBadgeRepository).saveAll(captor.capture());
        List<UserBadge> granted = captor.getValue();
        assertEquals(2, granted.size());
        assertEquals(1L, granted.get(0).getBadgeId());
        assertEquals(2L, granted.get(1).getBadgeId());
        assertEquals(now, granted.get(0).getGrantedAt());
    }

    @Test
    @DisplayName(
            "Does not grant JAVA_MASTER when only 1 verified source + SELF, or when score < 85")
    void requiresTwoVerifiedNonSelfSourcesAndMinScore() {
        Badge javaMaster =
                badge(
                        1L,
                        "JAVA_MASTER",
                        "{\"type\":\"SKILL_SCORE\",\"skillCode\":\"JAVA\",\"minScore\":85,\"minSources\":2}");
        when(badgeRepository.findAll()).thenReturn(List.of(javaMaster));
        when(skillCatalogService.findByCodes(any()))
                .thenReturn(Map.of("JAVA", new SkillDto(1, "JAVA", "Java", "PROGRAMMING")));

        SkillScore javaScore = new SkillScore(1L, 1);
        javaScore.update(
                new BigDecimal("90.00"),
                new BigDecimal("95.00"),
                SkillLevel.EXPERT,
                OffsetDateTime.now(FIXED_CLOCK));
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of(javaScore));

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
                                        new BigDecimal("90.00"),
                                        BigDecimal.ONE,
                                        now.minusDays(5),
                                        true),
                                new SkillEvidence(
                                        1L,
                                        1,
                                        EvidenceSource.SELF,
                                        null,
                                        "Self",
                                        new BigDecimal("95.00"),
                                        BigDecimal.ONE,
                                        now.minusDays(2),
                                        false)));
        when(candidateInternshipProvider.findInternships(1L)).thenReturn(List.of());
        when(userBadgeRepository.findByUserIdAndRevokedAtIsNull(1L)).thenReturn(List.of());

        service.evaluateUserBadges(1L);
        verify(userBadgeRepository, never()).saveAll(any());
    }

    @Test
    @DisplayName(
            "Revokes active badge when score drops below threshold and ignores null rule fields safely")
    void revokesBadgeAndHandlesNullFieldsSafely() {
        Badge javaMaster =
                badge(
                        1L,
                        "JAVA_MASTER",
                        "{\"type\":\"SKILL_SCORE\",\"skillCode\":\"JAVA\",\"minScore\":85,\"minSources\":2}");
        Badge incompleteRule = badge(3L, "BROKEN", "{\"type\":\"SKILL_SCORE\"}");
        Badge prefixIoc =
                badge(
                        4L,
                        "IOC_PREFIX",
                        "{\"type\":\"INTERNSHIP_FINAL_SCORE\",\"minScore\":7,\"sourceCodePrefix\":\"IOC-FE-\"}");

        when(badgeRepository.findAll()).thenReturn(List.of(javaMaster, incompleteRule, prefixIoc));
        when(skillCatalogService.findByCodes(any()))
                .thenReturn(Map.of("JAVA", new SkillDto(1, "JAVA", "Java", "PROGRAMMING")));

        SkillScore dropped = new SkillScore(1L, 1);
        dropped.update(
                new BigDecimal("80.33"),
                null,
                SkillLevel.ADVANCED,
                OffsetDateTime.now(FIXED_CLOCK));
        when(skillScoreRepository.findByUserId(1L)).thenReturn(List.of(dropped));
        when(skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(1L)).thenReturn(List.of());
        when(candidateInternshipProvider.findInternships(1L))
                .thenReturn(
                        List.of(
                                new CandidateInternshipView(
                                        "IOC-JB-2026-09",
                                        "IOC",
                                        "G1",
                                        "Topic",
                                        LocalDate.of(2026, 9, 1),
                                        LocalDate.of(2026, 12, 15),
                                        new BigDecimal("8.50"))));

        UserBadge activeJava = new UserBadge(1L, 1L, OffsetDateTime.now(FIXED_CLOCK).minusDays(1));
        when(userBadgeRepository.findByUserIdAndRevokedAtIsNull(1L))
                .thenReturn(List.of(activeJava));

        service.evaluateUserBadges(1L);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<UserBadge>> captor = ArgumentCaptor.forClass(List.class);
        verify(userBadgeRepository).saveAll(captor.capture());
        List<UserBadge> saved = captor.getValue();
        assertEquals(1, saved.size());
        assertNotNull(saved.getFirst().getRevokedAt());
        assertEquals(OffsetDateTime.now(FIXED_CLOCK), saved.getFirst().getRevokedAt());
    }
}
