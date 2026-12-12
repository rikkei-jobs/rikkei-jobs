package com.rikkei.jobs.assessment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.request.SelfAssessmentRequest;
import com.rikkei.jobs.assessment.dto.request.SelfAssessmentRequest.ScoreRequest;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentSubmissionResponse;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentTemplateResponse;
import com.rikkei.jobs.assessment.dto.response.SkillComparisonResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationCriteria;
import com.rikkei.jobs.assessment.model.EvaluationTemplate;
import com.rikkei.jobs.assessment.model.SelfAssessment;
import com.rikkei.jobs.assessment.model.Skill;
import com.rikkei.jobs.assessment.repository.EvaluationTemplateRepository;
import com.rikkei.jobs.assessment.repository.SelfAssessmentRepository;
import com.rikkei.jobs.assessment.service.impl.SelfAssessmentServiceImpl;
import com.rikkei.jobs.candidate.dto.CandidateSelfVerifiedScoreDto;
import com.rikkei.jobs.candidate.dto.SelfSkillScoreCommand;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.MutableClock;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("SelfAssessmentServiceImpl Unit Tests (Fixed Clock, Boundaries, Flags & Resolution)")
class SelfAssessmentServiceTest {

    private static final Long USER_ID = 1L;
    private static final Instant BASE_INSTANT = Instant.parse("2026-12-01T10:00:00Z");

    @Mock private CandidatePublicService candidatePublicService;
    @Mock private EvaluationTemplateRepository evaluationTemplateRepository;
    @Mock private SelfAssessmentRepository selfAssessmentRepository;

    private MutableClock clock;
    private SelfAssessmentServiceImpl service;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(BASE_INSTANT, ZoneOffset.UTC);
        service =
                new SelfAssessmentServiceImpl(
                        candidatePublicService,
                        evaluationTemplateRepository,
                        selfAssessmentRepository,
                        clock);
    }

    private EvaluationTemplate buildTemplate(
            Long id,
            String name,
            String position,
            EvaluationContext context,
            List<Integer> skillIds) {
        EvaluationTemplate t = new EvaluationTemplate();
        t.setId(id);
        t.setName(name);
        t.setPosition(position);
        t.setContext(context);
        t.setActive(true);
        long criterionId = id * 100;
        for (int i = 0; i < skillIds.size(); i++) {
            Integer sid = skillIds.get(i);
            Skill skill = new Skill();
            skill.setId(sid);
            skill.setCode("SKILL_" + sid);
            skill.setNameVi("Kỹ năng " + sid);

            EvaluationCriteria c = new EvaluationCriteria();
            // Deliberately add out-of-order IDs when needed, or sequential descending/ascending
            c.setId(criterionId + (skillIds.size() - i));
            c.setTemplate(t);
            c.setSkill(skill);
            c.setDescription("Mô tả " + sid);
            c.setWeight(new BigDecimal("50.00"));
            t.getCriteria().add(c);
        }
        return t;
    }

    @Test
    @DisplayName("7-day cooldown boundary: T+7d-1s blocked with 409 and date; T+7d allowed")
    void sevenDayBoundaryExact() {
        EvaluationTemplate defaultTpl =
                buildTemplate(
                        10L,
                        "Default",
                        "DEFAULT",
                        EvaluationContext.SELF_ASSESSMENT,
                        List.of(1, 2));
        when(candidatePublicService.getTargetPositionName(USER_ID)).thenReturn(Optional.empty());
        when(evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.SELF_ASSESSMENT))
                .thenReturn(List.of(defaultTpl));

        OffsetDateTime submittedAt = OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC);
        SelfAssessment previous = new SelfAssessment();
        previous.setId(99L);
        previous.setUserId(USER_ID);
        previous.setTemplateId(10L);
        previous.setSubmittedAt(submittedAt);
        when(selfAssessmentRepository.findTopByUserIdOrderBySubmittedAtDesc(USER_ID))
                .thenReturn(Optional.of(previous));

        SelfAssessmentRequest request =
                new SelfAssessmentRequest(
                        10L, List.of(new ScoreRequest(1, 80, "ok"), new ScoreRequest(2, 70, null)));

        // Advance to T + 7d - 1s -> blocked
        clock.setInstant(BASE_INSTANT.plus(Duration.ofDays(7)).minusSeconds(1));

        SelfAssessmentTemplateResponse blockedTpl = service.getTemplate(USER_ID);
        assertFalse(blockedTpl.canSubmit());
        assertEquals(submittedAt, blockedTpl.lastSubmittedAt());
        assertEquals(submittedAt.plusDays(7), blockedTpl.nextAvailableAt());

        ConflictException ex =
                assertThrows(
                        ConflictException.class, () -> service.submitAssessment(USER_ID, request));
        assertEquals("SELF_ASSESSMENT_TOO_SOON", ex.getCode());
        // 2026-12-01T10:00:00Z + 7d = 2026-12-08T10:00:00Z -> 08/12/2026 in Asia/Ho_Chi_Minh
        assertTrue(ex.getMessage().contains("08/12/2026"), ex.getMessage());
        verify(selfAssessmentRepository, never()).saveAndFlush(any());

        // Advance to exact T + 7d -> allowed
        clock.setInstant(BASE_INSTANT.plus(Duration.ofDays(7)));

        SelfAssessmentTemplateResponse allowedTpl = service.getTemplate(USER_ID);
        assertTrue(allowedTpl.canSubmit());
        assertEquals(submittedAt, allowedTpl.lastSubmittedAt());
        assertNull(allowedTpl.nextAvailableAt());

        when(selfAssessmentRepository.saveAndFlush(any(SelfAssessment.class)))
                .thenAnswer(
                        inv -> {
                            SelfAssessment sa = inv.getArgument(0);
                            sa.setId(100L);
                            return sa;
                        });

        SelfAssessmentSubmissionResponse res = service.submitAssessment(USER_ID, request);
        assertEquals(100L, res.id());
        assertEquals(OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC), res.submittedAt());

        InOrder order = inOrder(candidatePublicService, selfAssessmentRepository);
        order.verify(candidatePublicService).acquireCandidateSkillLock(USER_ID);
        order.verify(selfAssessmentRepository).saveAndFlush(any(SelfAssessment.class));
        order.verify(candidatePublicService)
                .recordSelfAssessmentScores(
                        eq(USER_ID),
                        eq(
                                List.of(
                                        new SelfSkillScoreCommand(1, 80),
                                        new SelfSkillScoreCommand(2, 70))));
    }

    @Test
    @DisplayName(
            "Flag thresholds: 15.00 MATCH, 15.01 OVER, -15.00 MATCH, -15.01 UNDER, nulls and vi-VN order")
    void comparisonFlagThresholdsAndDeterministicSort() {
        when(candidatePublicService.getSelfAndVerifiedScores(USER_ID))
                .thenReturn(
                        List.of(
                                new CandidateSelfVerifiedScoreDto(
                                        1,
                                        "JAVA",
                                        "Lập trình Java",
                                        new BigDecimal("60.00"),
                                        new BigDecimal("75.00")),
                                new CandidateSelfVerifiedScoreDto(
                                        2,
                                        "SQL",
                                        "Cơ sở dữ liệu & SQL",
                                        new BigDecimal("60.00"),
                                        new BigDecimal("75.01")),
                                new CandidateSelfVerifiedScoreDto(
                                        3,
                                        "GIT",
                                        "Quản lý phiên bản Git",
                                        new BigDecimal("80.00"),
                                        new BigDecimal("65.00")),
                                new CandidateSelfVerifiedScoreDto(
                                        4,
                                        "OOP",
                                        "Lập trình hướng đối tượng",
                                        new BigDecimal("80.00"),
                                        new BigDecimal("64.99")),
                                new CandidateSelfVerifiedScoreDto(
                                        5,
                                        "DOCKER",
                                        "Đóng gói Docker",
                                        null,
                                        new BigDecimal("70.00")),
                                new CandidateSelfVerifiedScoreDto(
                                        6, "LINUX", "", new BigDecimal("88.00"), null)));

        List<SkillComparisonResponse> res = service.getSkillComparison(USER_ID);
        assertEquals(6, res.size());

        // C comes before Đ, L, Q in vi-VN collator
        assertEquals("SQL", res.get(0).skillCode());
        assertEquals(new BigDecimal("15.01"), res.get(0).gap());
        assertEquals("OVER", res.get(0).flag());

        assertEquals("DOCKER", res.get(1).skillCode());
        assertNull(res.get(1).gap());
        assertNull(res.get(1).flag());

        // "Lập trình hướng đối tượng" vs "Lập trình Java"
        assertEquals("OOP", res.get(2).skillCode());
        assertEquals(new BigDecimal("-15.01"), res.get(2).gap());
        assertEquals("UNDER", res.get(2).flag());

        assertEquals("JAVA", res.get(3).skillCode());
        assertEquals(new BigDecimal("15.00"), res.get(3).gap());
        assertEquals("MATCH", res.get(3).flag());

        // Blank skillName falls back to skillCode ("LINUX")
        assertEquals("LINUX", res.get(4).skillCode());
        assertEquals("LINUX", res.get(4).skill());
        assertNull(res.get(4).gap());
        assertNull(res.get(4).flag());

        assertEquals("GIT", res.get(5).skillCode());
        assertEquals(new BigDecimal("-15.00"), res.get(5).gap());
        assertEquals("MATCH", res.get(5).flag());
    }

    @Test
    @DisplayName(
            "Template resolution: Java Backend Fresher -> DG-01 INTERNSHIP; longest match; FE -> DEFAULT; none -> 409")
    void templateResolutionRules() {
        EvaluationTemplate javaShort =
                buildTemplate(2L, "Java", "Java", EvaluationContext.INTERNSHIP, List.of(1));
        EvaluationTemplate javaBackend =
                buildTemplate(
                        5L,
                        "Java Backend – Thực tập",
                        "Java Backend",
                        EvaluationContext.INTERNSHIP,
                        List.of(1, 2));
        EvaluationTemplate javaBackendDup =
                buildTemplate(
                        3L,
                        "Java Backend – Thực tập (v1)",
                        "Java   Backend",
                        EvaluationContext.INTERNSHIP,
                        List.of(1, 2));
        EvaluationTemplate defaultTpl =
                buildTemplate(
                        10L,
                        "Default",
                        "DEFAULT",
                        EvaluationContext.SELF_ASSESSMENT,
                        List.of(1, 2));

        // 1. "Java Backend Fresher" -> matches "Java Backend" (longest), lowest id=3 wins over id=5
        when(candidatePublicService.getTargetPositionName(USER_ID))
                .thenReturn(Optional.of("Java Backend Fresher"));
        when(evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.INTERNSHIP))
                .thenReturn(List.of(javaShort, javaBackend, javaBackendDup));
        when(selfAssessmentRepository.findTopByUserIdOrderBySubmittedAtDesc(USER_ID))
                .thenReturn(Optional.empty());

        SelfAssessmentTemplateResponse resolved = service.getTemplate(USER_ID);
        assertEquals(3L, resolved.templateId());
        // Criteria sorted by EvaluationCriteria::getId ascending (301 then 302)
        assertEquals(2, resolved.criteria().get(0).skillId());
        assertEquals(1, resolved.criteria().get(1).skillId());

        // 2. Vietnamese diacritics + đ/Đ normalization
        EvaluationTemplate doHoaTpl =
                buildTemplate(7L, "Đồ họa", "Đồ họa", EvaluationContext.INTERNSHIP, List.of(1));
        when(candidatePublicService.getTargetPositionName(USER_ID))
                .thenReturn(Optional.of("Do Hoa Junior"));
        when(evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.INTERNSHIP))
                .thenReturn(List.of(doHoaTpl));
        assertEquals(7L, service.getTemplate(USER_ID).templateId());

        // 3. Frontend target with no matching DG-01 template -> DEFAULT
        when(candidatePublicService.getTargetPositionName(USER_ID))
                .thenReturn(Optional.of("Frontend ReactJS Fresher"));
        when(evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.INTERNSHIP))
                .thenReturn(List.of(javaBackend));
        when(evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.SELF_ASSESSMENT))
                .thenReturn(List.of(defaultTpl));
        assertEquals(10L, service.getTemplate(USER_ID).templateId());

        // 4. No target -> DEFAULT
        when(candidatePublicService.getTargetPositionName(USER_ID)).thenReturn(Optional.empty());
        assertEquals(10L, service.getTemplate(USER_ID).templateId());

        // 5. None configured -> 409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED
        when(evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.SELF_ASSESSMENT))
                .thenReturn(List.of());
        ConflictException ex =
                assertThrows(ConflictException.class, () -> service.getTemplate(USER_ID));
        assertEquals("SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED", ex.getCode());
    }

    @Test
    @DisplayName(
            "Submit validates templateId mismatch, note normalization, and GAP-6 score/note bounds")
    void validationAndNoteNormalization() {
        EvaluationTemplate defaultTpl =
                buildTemplate(
                        10L,
                        "Default",
                        "DEFAULT",
                        EvaluationContext.SELF_ASSESSMENT,
                        List.of(1, 2));
        when(candidatePublicService.getTargetPositionName(USER_ID)).thenReturn(Optional.empty());
        when(evaluationTemplateRepository.findActiveByContextWithCriteria(
                        EvaluationContext.SELF_ASSESSMENT))
                .thenReturn(List.of(defaultTpl));
        when(selfAssessmentRepository.findTopByUserIdOrderBySubmittedAtDesc(USER_ID))
                .thenReturn(Optional.empty());

        // Template ID mismatch
        SelfAssessmentRequest wrongTpl =
                new SelfAssessmentRequest(
                        999L,
                        List.of(new ScoreRequest(1, 80, null), new ScoreRequest(2, 70, null)));
        ValidationException tplEx =
                assertThrows(
                        ValidationException.class,
                        () -> service.submitAssessment(USER_ID, wrongTpl));
        assertTrue(tplEx.getMessage().contains("không còn hiệu lực"));

        // GAP-6: score -1 and 101 rejected at service layer
        assertThrows(
                ValidationException.class,
                () ->
                        service.submitAssessment(
                                USER_ID,
                                new SelfAssessmentRequest(
                                        10L,
                                        List.of(
                                                new ScoreRequest(1, -1, null),
                                                new ScoreRequest(2, 70, null)))));
        assertThrows(
                ValidationException.class,
                () ->
                        service.submitAssessment(
                                USER_ID,
                                new SelfAssessmentRequest(
                                        10L,
                                        List.of(
                                                new ScoreRequest(1, 101, null),
                                                new ScoreRequest(2, 70, null)))));

        // GAP-6: note > 500 chars rejected at service layer
        String tooLong = "x".repeat(501);
        assertThrows(
                ValidationException.class,
                () ->
                        service.submitAssessment(
                                USER_ID,
                                new SelfAssessmentRequest(
                                        10L,
                                        List.of(
                                                new ScoreRequest(1, 80, tooLong),
                                                new ScoreRequest(2, 70, null)))));

        // Blank note -> null; non-blank note -> trimmed
        when(selfAssessmentRepository.saveAndFlush(any(SelfAssessment.class)))
                .thenAnswer(
                        inv -> {
                            SelfAssessment sa = inv.getArgument(0);
                            sa.setId(55L);
                            return sa;
                        });

        service.submitAssessment(
                USER_ID,
                new SelfAssessmentRequest(
                        10L,
                        List.of(
                                new ScoreRequest(1, 80, "   \t  "),
                                new ScoreRequest(2, 70, "  Cần luyện thêm  "))));

        ArgumentCaptor<SelfAssessment> saCaptor = ArgumentCaptor.forClass(SelfAssessment.class);
        verify(selfAssessmentRepository).saveAndFlush(saCaptor.capture());
        SelfAssessment saved = saCaptor.getValue();
        assertNotNull(saved);
        assertNull(saved.getScores().get(0).getNote());
        assertEquals("Cần luyện thêm", saved.getScores().get(1).getNote());
    }
}
