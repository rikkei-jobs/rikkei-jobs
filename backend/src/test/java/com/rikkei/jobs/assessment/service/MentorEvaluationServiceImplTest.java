package com.rikkei.jobs.assessment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.response.MentorCandidateSummaryResponse;
import com.rikkei.jobs.assessment.dto.response.MentorEvaluationTasksResponse;
import com.rikkei.jobs.assessment.model.Evaluation;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import com.rikkei.jobs.assessment.repository.EvaluationRepository;
import com.rikkei.jobs.assessment.service.impl.MentorEvaluationServiceImpl;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.MentorInternshipAssignmentDto;
import com.rikkei.jobs.internship.dto.MentorInternshipTaskDto;
import com.rikkei.jobs.internship.service.InternshipPublicService;
import com.rikkei.jobs.recruitment.service.RecruitmentPublicService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("MentorEvaluationServiceImpl Unit Tests")
class MentorEvaluationServiceImplTest {

    @Mock private InternshipPublicService internshipPublicService;
    @Mock private RecruitmentPublicService recruitmentPublicService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private CandidatePublicService candidatePublicService;
    @Mock private EvaluationRepository evaluationRepository;

    private MentorEvaluationServiceImpl service;

    @BeforeEach
    void setUp() {
        service =
                new MentorEvaluationServiceImpl(
                        internshipPublicService,
                        recruitmentPublicService,
                        identityPublicService,
                        candidatePublicService,
                        evaluationRepository);
    }

    @Test
    @DisplayName("getCandidateSummary resolves legacy batchId before querying mentor batch tasks")
    void shouldResolveCanonicalBatchIdBeforeFetchingTasks() {
        when(internshipPublicService.resolveCanonicalBatchId(1L, "1", "mentor1@rikkeijobs.test"))
                .thenReturn("IOC-JB-2026-09");
        when(internshipPublicService.getTasksForMentorBatch(
                        1L, "IOC-JB-2026-09", "mentor1@rikkeijobs.test"))
                .thenReturn(
                        Optional.of(
                                List.of(
                                        new MentorInternshipTaskDto(
                                                10L,
                                                "Task 1",
                                                new BigDecimal("9.00"),
                                                OffsetDateTime.parse("2026-10-20T10:00:00Z")))));
        when(candidatePublicService.getCandidateSkillSummaries(1L)).thenReturn(List.of());

        MentorCandidateSummaryResponse summary =
                service.getCandidateSummary(
                        6L, "mentor1@rikkeijobs.test", EvaluationContext.INTERNSHIP, 1L, "1", null);

        assertEquals(1, summary.internshipTasks().size());
        verify(internshipPublicService)
                .getTasksForMentorBatch(1L, "IOC-JB-2026-09", "mentor1@rikkeijobs.test");
    }

    @Test
    @DisplayName("getCandidateSummary rejects unassigned mentor with 404 NOT_FOUND")
    void shouldThrowNotFoundForUnassignedMentor() {
        when(internshipPublicService.resolveCanonicalBatchId(1L, "1", "mentor2@rikkeijobs.test"))
                .thenReturn("1");
        when(internshipPublicService.getTasksForMentorBatch(1L, "1", "mentor2@rikkeijobs.test"))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () ->
                        service.getCandidateSummary(
                                9L,
                                "mentor2@rikkeijobs.test",
                                EvaluationContext.INTERNSHIP,
                                1L,
                                "1",
                                null));
    }

    @Test
    @DisplayName(
            "getEvaluationTasks maps unambiguous 1-batch legacy SUBMITTED evaluation, skips ambiguous >1 batches, and gives exact match priority over legacy")
    void shouldApplyTwoPassLegacyResolutionInGetInternshipTasks() {
        String mentorEmail = "mentor1@rikkeijobs.test";
        when(internshipPublicService.findAssignmentsForMentor(mentorEmail, null))
                .thenReturn(
                        List.of(
                                new MentorInternshipAssignmentDto(
                                        10L, 1L, "IOC-1", "Batch 1", LocalDate.of(2026, 12, 30)),
                                new MentorInternshipAssignmentDto(
                                        11L, 2L, "IOC-2A", "Batch 2A", LocalDate.of(2026, 12, 30)),
                                new MentorInternshipAssignmentDto(
                                        12L, 2L, "IOC-2B", "Batch 2B", LocalDate.of(2026, 12, 30)),
                                new MentorInternshipAssignmentDto(
                                        13L, 3L, "IOC-3", "Batch 3", LocalDate.of(2026, 12, 30))));

        when(identityPublicService.getUsersByIds(Set.of(1L, 2L, 3L)))
                .thenReturn(
                        Map.of(
                                1L, new UserSummaryDto(1L, "Cand 1", "c1@rikkei.test"),
                                2L, new UserSummaryDto(2L, "Cand 2", "c2@rikkei.test"),
                                3L, new UserSummaryDto(3L, "Cand 3", "c3@rikkei.test")));

        Evaluation c1LegacyDraft = evaluation(100L, 1L, "1", EvaluationStatus.DRAFT);
        Evaluation c1LegacySubmitted = evaluation(1L, 1L, "2", EvaluationStatus.SUBMITTED);
        Evaluation c2LegacySubmitted = evaluation(5L, 2L, "1", EvaluationStatus.SUBMITTED);
        Evaluation c3LegacySubmitted = evaluation(6L, 3L, "1", EvaluationStatus.SUBMITTED);
        Evaluation c3ExactDraft = evaluation(7L, 3L, "IOC-3", EvaluationStatus.DRAFT);

        when(evaluationRepository.findAllByMentorIdAndContext(6L, EvaluationContext.INTERNSHIP))
                .thenReturn(
                        List.of(
                                c1LegacyDraft,
                                c1LegacySubmitted,
                                c2LegacySubmitted,
                                c3LegacySubmitted,
                                c3ExactDraft));

        when(internshipPublicService.isLegacyBatchIdentifier("1")).thenReturn(true);
        when(internshipPublicService.isLegacyBatchIdentifier("2")).thenReturn(true);
        when(internshipPublicService.resolveUnambiguousLegacyBatch("1", Set.of("IOC-1")))
                .thenReturn(Optional.of("IOC-1"));
        when(internshipPublicService.resolveUnambiguousLegacyBatch("2", Set.of("IOC-1")))
                .thenReturn(Optional.of("IOC-1"));
        when(internshipPublicService.resolveUnambiguousLegacyBatch("1", Set.of("IOC-2A", "IOC-2B")))
                .thenReturn(Optional.empty());
        when(internshipPublicService.resolveUnambiguousLegacyBatch("1", Set.of("IOC-3")))
                .thenReturn(Optional.of("IOC-3"));

        MentorEvaluationTasksResponse response =
                service.getEvaluationTasks(6L, mentorEmail, EvaluationContext.INTERNSHIP, null);

        assertEquals(4, response.total());
        assertEquals(3L, response.remainingCount());
        assertEquals(1L, response.items().get(0).evaluationId());
        assertEquals("SUBMITTED", response.items().get(0).status());
        assertEquals("NOT_STARTED", response.items().get(1).status());
        assertEquals("NOT_STARTED", response.items().get(2).status());
        assertEquals(7L, response.items().get(3).evaluationId());
        assertEquals("DRAFT", response.items().get(3).status());
    }

    @Test
    @DisplayName(
            "getEvaluationTasks filtered by batchId judges legacy ambiguity against ALL mentor assignments of the candidate")
    void shouldPreserveAmbiguityWhenFilteredByBatchId() {
        String mentorEmail = "mentor1@rikkeijobs.test";
        MentorInternshipAssignmentDto batchA =
                new MentorInternshipAssignmentDto(
                        11L, 2L, "IOC-2A", "Batch 2A", LocalDate.of(2026, 12, 30));
        MentorInternshipAssignmentDto batchB =
                new MentorInternshipAssignmentDto(
                        12L, 2L, "IOC-2B", "Batch 2B", LocalDate.of(2026, 12, 30));

        when(internshipPublicService.findAssignmentsForMentor(mentorEmail, null))
                .thenReturn(List.of(batchA, batchB));
        when(identityPublicService.getUsersByIds(Set.of(2L)))
                .thenReturn(Map.of(2L, new UserSummaryDto(2L, "Cand 2", "c2@rikkei.test")));
        when(evaluationRepository.findAllByMentorIdAndContext(6L, EvaluationContext.INTERNSHIP))
                .thenReturn(List.of(evaluation(5L, 2L, "1", EvaluationStatus.SUBMITTED)));
        when(internshipPublicService.isLegacyBatchIdentifier("1")).thenReturn(true);
        when(internshipPublicService.resolveUnambiguousLegacyBatch("1", Set.of("IOC-2A", "IOC-2B")))
                .thenReturn(Optional.empty());

        MentorEvaluationTasksResponse filtered =
                service.getEvaluationTasks(6L, mentorEmail, EvaluationContext.INTERNSHIP, "IOC-2A");

        assertEquals(1, filtered.total());
        assertEquals(1L, filtered.remainingCount());
        assertNull(filtered.items().getFirst().evaluationId());
        assertEquals("NOT_STARTED", filtered.items().getFirst().status());
        verify(internshipPublicService).findAssignmentsForMentor(mentorEmail, null);
        verify(internshipPublicService, never()).findAssignmentsForMentor(mentorEmail, "IOC-2A");
    }

    private static Evaluation evaluation(
            Long id, Long userId, String batchId, EvaluationStatus status) {
        Evaluation e = new Evaluation();
        e.setId(id);
        e.setUserId(userId);
        e.setMentorId(6L);
        e.setContext(EvaluationContext.INTERNSHIP);
        e.setBatchId(batchId);
        e.setStatus(status);
        return e;
    }
}
