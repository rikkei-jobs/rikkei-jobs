package com.rikkei.jobs.assessment.service.impl;

import com.rikkei.jobs.assessment.dto.response.MentorCandidateSummaryResponse;
import com.rikkei.jobs.assessment.dto.response.MentorCandidateSummaryResponse.MentorCandidateSkillSummary;
import com.rikkei.jobs.assessment.dto.response.MentorCandidateSummaryResponse.MentorInternshipTaskSummary;
import com.rikkei.jobs.assessment.dto.response.MentorEvaluationTaskResponse;
import com.rikkei.jobs.assessment.dto.response.MentorEvaluationTaskStatus;
import com.rikkei.jobs.assessment.dto.response.MentorEvaluationTasksResponse;
import com.rikkei.jobs.assessment.model.Evaluation;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import com.rikkei.jobs.assessment.repository.EvaluationRepository;
import com.rikkei.jobs.assessment.service.MentorEvaluationService;
import com.rikkei.jobs.candidate.dto.CandidateSkillSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.MentorInternshipAssignmentDto;
import com.rikkei.jobs.internship.dto.MentorInternshipTaskDto;
import com.rikkei.jobs.internship.service.InternshipPublicService;
import com.rikkei.jobs.recruitment.dto.MentorInterviewRoundDto;
import com.rikkei.jobs.recruitment.service.RecruitmentPublicService;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class MentorEvaluationServiceImpl implements MentorEvaluationService {

    private static final String TASK_NOT_FOUND_MESSAGE = "Không tìm thấy nhiệm vụ đánh giá";
    private static final int MAX_BATCH_ID_LENGTH = 255;

    private record InternshipTaskKey(Long userId, String batchId) {}

    private record InterviewTaskKey(Long userId, Long roundId) {}

    private final InternshipPublicService internshipPublicService;
    private final RecruitmentPublicService recruitmentPublicService;
    private final IdentityPublicService identityPublicService;
    private final CandidatePublicService candidatePublicService;
    private final EvaluationRepository evaluationRepository;

    public MentorEvaluationServiceImpl(
            InternshipPublicService internshipPublicService,
            RecruitmentPublicService recruitmentPublicService,
            IdentityPublicService identityPublicService,
            CandidatePublicService candidatePublicService,
            EvaluationRepository evaluationRepository) {
        this.internshipPublicService = internshipPublicService;
        this.recruitmentPublicService = recruitmentPublicService;
        this.identityPublicService = identityPublicService;
        this.candidatePublicService = candidatePublicService;
        this.evaluationRepository = evaluationRepository;
    }

    @Override
    public MentorEvaluationTasksResponse getEvaluationTasks(
            Long mentorId, String mentorEmail, EvaluationContext context, String batchId) {
        if (context == null) {
            throw new ValidationException("Context đánh giá không được để trống");
        }
        if (context == EvaluationContext.SELF_ASSESSMENT) {
            throw new ValidationException("Context đánh giá không hợp lệ");
        }
        String normalizedBatchId = (batchId == null || batchId.isBlank()) ? null : batchId.trim();
        if (normalizedBatchId != null && normalizedBatchId.length() > MAX_BATCH_ID_LENGTH) {
            throw new ValidationException("Mã đợt thực tập không được vượt quá 255 ký tự");
        }
        if (context == EvaluationContext.INTERVIEW && normalizedBatchId != null) {
            throw new ValidationException("Không được truyền batchId khi context là INTERVIEW");
        }

        return switch (context) {
            case INTERNSHIP -> getInternshipTasks(mentorId, mentorEmail, normalizedBatchId);
            case INTERVIEW -> getInterviewTasks(mentorId, mentorEmail);
            case SELF_ASSESSMENT -> throw new ValidationException("Context đánh giá không hợp lệ");
        };
    }

    @Override
    public MentorCandidateSummaryResponse getCandidateSummary(
            Long mentorId,
            String mentorEmail,
            EvaluationContext context,
            Long userId,
            String batchId,
            Long interviewRoundId) {
        if (context == null || userId == null || userId <= 0) {
            throw new ValidationException("Tham số truy vấn ứng viên không hợp lệ");
        }
        if (context == EvaluationContext.SELF_ASSESSMENT) {
            throw new ValidationException("Context đánh giá không hợp lệ");
        }
        String normalizedBatchId = (batchId == null || batchId.isBlank()) ? null : batchId.trim();
        if (normalizedBatchId != null && normalizedBatchId.length() > MAX_BATCH_ID_LENGTH) {
            throw new ValidationException("Mã đợt thực tập không được vượt quá 255 ký tự");
        }

        List<MentorInternshipTaskSummary> internshipTasks;
        if (context == EvaluationContext.INTERNSHIP) {
            if (normalizedBatchId == null || interviewRoundId != null) {
                throw new ValidationException(
                        "Tóm tắt thực tập sinh yêu cầu batchId và không được truyền interviewRoundId");
            }
            normalizedBatchId =
                    internshipPublicService.resolveCanonicalBatchId(
                            userId, normalizedBatchId, mentorEmail);
            Optional<List<MentorInternshipTaskDto>> tasksOpt =
                    internshipPublicService.getTasksForMentorBatch(
                            userId, normalizedBatchId, mentorEmail);
            if (tasksOpt.isEmpty()) {
                throw new ResourceNotFoundException(TASK_NOT_FOUND_MESSAGE);
            }
            internshipTasks =
                    tasksOpt.get().stream()
                            .map(
                                    t ->
                                            new MentorInternshipTaskSummary(
                                                    t.id(),
                                                    t.title(),
                                                    t.acceptedScore(),
                                                    t.acceptedAt()))
                            .toList();
        } else {
            if (interviewRoundId == null || interviewRoundId <= 0 || normalizedBatchId != null) {
                throw new ValidationException(
                        "Tóm tắt ứng viên phỏng vấn yêu cầu interviewRoundId và không được truyền batchId");
            }
            if (!recruitmentPublicService.isInterviewerAssignedToRound(
                    interviewRoundId, userId, mentorEmail)) {
                throw new ResourceNotFoundException(TASK_NOT_FOUND_MESSAGE);
            }
            internshipTasks = List.of();
        }

        List<CandidateSkillSummaryDto> skillDtos =
                candidatePublicService.getCandidateSkillSummaries(userId);
        List<MentorCandidateSkillSummary> skills =
                skillDtos.stream()
                        .map(
                                s ->
                                        new MentorCandidateSkillSummary(
                                                s.skillId(),
                                                s.skillCode(),
                                                s.skillName(),
                                                s.verifiedScore(),
                                                s.selfScore(),
                                                s.level()))
                        .toList();

        return new MentorCandidateSummaryResponse(userId, skills, internshipTasks);
    }

    private MentorEvaluationTasksResponse getInternshipTasks(
            Long mentorId, String mentorEmail, String batchId) {
        List<MentorInternshipAssignmentDto> allAssignments =
                internshipPublicService.findAssignmentsForMentor(mentorEmail, null);

        String targetBatch = (batchId == null || batchId.isBlank()) ? null : batchId.trim();
        List<MentorInternshipAssignmentDto> filteredAssignments =
                targetBatch == null
                        ? allAssignments
                        : allAssignments.stream()
                                .filter(
                                        a ->
                                                a.batchId() != null
                                                        && a.batchId().trim().equals(targetBatch))
                                .toList();

        if (filteredAssignments.isEmpty()) {
            return new MentorEvaluationTasksResponse(
                    EvaluationContext.INTERNSHIP, batchId, 0, 0L, List.of());
        }

        Set<Long> candidateIds =
                filteredAssignments.stream()
                        .map(assignment -> assignment.userId())
                        .collect(Collectors.toSet());
        Map<Long, UserSummaryDto> userMap = identityPublicService.getUsersByIds(candidateIds);

        List<Evaluation> evaluations =
                evaluationRepository.findAllByMentorIdAndContext(
                        mentorId, EvaluationContext.INTERNSHIP);

        // Build ambiguity map from ALL mentor assignments (never filtered) so ?batchId=... cannot
        // falsely shrink a multi-batch candidate down to 1 batch.
        Map<Long, Set<String>> assignedBatchesByUserId = new HashMap<>();
        for (MentorInternshipAssignmentDto assignment : allAssignments) {
            if (assignment.userId() == null || assignment.batchId() == null) {
                continue;
            }
            String assignedBatch = assignment.batchId().trim();
            if (!assignedBatch.isEmpty()) {
                assignedBatchesByUserId
                        .computeIfAbsent(assignment.userId(), ignored -> new HashSet<>())
                        .add(assignedBatch);
            }
        }

        // Pass 1: Exact and non-legacy batch matches always take strict priority.
        Map<InternshipTaskKey, Evaluation> evaluationMap = new HashMap<>();
        for (Evaluation evaluation : evaluations) {
            if (evaluation.getUserId() == null) {
                continue;
            }
            String rawBatch = evaluation.getBatchId() == null ? "" : evaluation.getBatchId().trim();
            Set<String> candidateAssignedBatches =
                    assignedBatchesByUserId.getOrDefault(evaluation.getUserId(), Set.of());
            if (!rawBatch.isEmpty()
                    && (candidateAssignedBatches.contains(rawBatch)
                            || !internshipPublicService.isLegacyBatchIdentifier(rawBatch))) {
                InternshipTaskKey key = new InternshipTaskKey(evaluation.getUserId(), rawBatch);
                evaluationMap.merge(
                        key, evaluation, MentorEvaluationServiceImpl::selectDeterministic);
            }
        }

        // Pass 2: Map legacy null/blank/numeric-only evaluations only when candidate has 1 assigned
        // batch.
        Set<InternshipTaskKey> exactMatchedKeys = Set.copyOf(evaluationMap.keySet());
        for (Evaluation evaluation : evaluations) {
            if (evaluation.getUserId() == null) {
                continue;
            }
            String rawBatch = evaluation.getBatchId() == null ? "" : evaluation.getBatchId().trim();
            Set<String> candidateAssignedBatches =
                    assignedBatchesByUserId.getOrDefault(evaluation.getUserId(), Set.of());
            if (!rawBatch.isEmpty()
                    && (candidateAssignedBatches.contains(rawBatch)
                            || !internshipPublicService.isLegacyBatchIdentifier(rawBatch))) {
                continue;
            }
            Optional<String> resolvedBatch =
                    internshipPublicService.resolveUnambiguousLegacyBatch(
                            rawBatch, candidateAssignedBatches);
            if (resolvedBatch.isPresent()) {
                InternshipTaskKey targetKey =
                        new InternshipTaskKey(evaluation.getUserId(), resolvedBatch.get());
                if (!exactMatchedKeys.contains(targetKey)) {
                    evaluationMap.merge(
                            targetKey,
                            evaluation,
                            MentorEvaluationServiceImpl::selectDeterministic);
                }
            }
        }

        Map<InternshipTaskKey, MentorEvaluationTaskResponse> taskMap = new LinkedHashMap<>();
        for (MentorInternshipAssignmentDto assignment : filteredAssignments) {
            UserSummaryDto candidate = userMap.get(assignment.userId());
            if (candidate == null) {
                continue;
            }

            InternshipTaskKey key =
                    new InternshipTaskKey(candidate.id(), assignment.batchId().trim());
            Evaluation evaluation = evaluationMap.get(key);
            String deadline = assignment.endDate() != null ? assignment.endDate().toString() : null;

            MentorEvaluationTaskResponse task =
                    new MentorEvaluationTaskResponse(
                            candidate.id(),
                            candidate.fullName(),
                            candidate.email(),
                            evaluation != null ? evaluation.getId() : null,
                            mapStatus(evaluation),
                            assignment.batchId(),
                            assignment.batchName(),
                            null,
                            null,
                            null,
                            deadline);
            taskMap.putIfAbsent(key, task);
        }

        List<MentorEvaluationTaskResponse> items = List.copyOf(taskMap.values());
        long remainingCount = countRemaining(items);

        return new MentorEvaluationTasksResponse(
                EvaluationContext.INTERNSHIP, batchId, items.size(), remainingCount, items);
    }

    private MentorEvaluationTasksResponse getInterviewTasks(Long mentorId, String mentorEmail) {
        List<MentorInterviewRoundDto> rounds =
                recruitmentPublicService.findInterviewRoundsForMentor(mentorEmail);

        if (rounds.isEmpty()) {
            return new MentorEvaluationTasksResponse(
                    EvaluationContext.INTERVIEW, null, 0, 0L, List.of());
        }

        Set<Long> candidateIds =
                rounds.stream().map(round -> round.candidateUserId()).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> candidateMap = identityPublicService.getUsersByIds(candidateIds);

        List<Evaluation> evaluations =
                evaluationRepository.findAllByMentorIdAndContext(
                        mentorId, EvaluationContext.INTERVIEW);

        // K12: Match strictly on BOTH (userId, interviewRoundId); deterministic selection on legacy
        // duplicates (SUBMITTED first, otherwise highest evaluation id).
        Map<InterviewTaskKey, Evaluation> evaluationMap = new HashMap<>();
        for (Evaluation evaluation : evaluations) {
            if (evaluation.getUserId() == null || evaluation.getInterviewRoundId() == null) {
                continue;
            }
            InterviewTaskKey key =
                    new InterviewTaskKey(evaluation.getUserId(), evaluation.getInterviewRoundId());
            evaluationMap.merge(key, evaluation, MentorEvaluationServiceImpl::selectDeterministic);
        }

        List<MentorEvaluationTaskResponse> items = new ArrayList<>(rounds.size());
        for (MentorInterviewRoundDto round : rounds) {
            UserSummaryDto candidate = candidateMap.get(round.candidateUserId());
            if (candidate == null) {
                continue;
            }

            Evaluation evaluation =
                    evaluationMap.get(new InterviewTaskKey(candidate.id(), round.roundId()));
            String deadline = round.scheduledAt() != null ? round.scheduledAt().toString() : null;

            items.add(
                    new MentorEvaluationTaskResponse(
                            candidate.id(),
                            candidate.fullName(),
                            candidate.email(),
                            evaluation != null ? evaluation.getId() : null,
                            mapStatus(evaluation),
                            null,
                            null,
                            round.roundId(),
                            round.roundNo(),
                            round.roundName(),
                            deadline));
        }

        List<MentorEvaluationTaskResponse> immutableItems = List.copyOf(items);
        long remainingCount = countRemaining(immutableItems);

        return new MentorEvaluationTasksResponse(
                EvaluationContext.INTERVIEW,
                null,
                immutableItems.size(),
                remainingCount,
                immutableItems);
    }

    private static Evaluation selectDeterministic(Evaluation current, Evaluation candidate) {
        boolean currentSubmitted = current.getStatus() == EvaluationStatus.SUBMITTED;
        boolean candidateSubmitted = candidate.getStatus() == EvaluationStatus.SUBMITTED;
        if (candidateSubmitted != currentSubmitted) {
            return candidateSubmitted ? candidate : current;
        }
        Long currentId = current.getId();
        Long candidateId = candidate.getId();
        if (currentId == null) {
            return candidate;
        }
        if (candidateId == null) {
            return current;
        }
        return candidateId > currentId ? candidate : current;
    }

    private static long countRemaining(List<MentorEvaluationTaskResponse> items) {
        return items.stream()
                .filter(item -> !EvaluationStatus.SUBMITTED.name().equals(item.status()))
                .count();
    }

    private static String mapStatus(Evaluation evaluation) {
        if (evaluation == null) {
            return MentorEvaluationTaskStatus.NOT_STARTED.name();
        }
        return evaluation.getStatus().name();
    }
}
