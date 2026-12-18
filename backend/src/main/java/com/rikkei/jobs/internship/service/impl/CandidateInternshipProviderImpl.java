package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.assessment.dto.ProfileEvaluationDto;
import com.rikkei.jobs.assessment.service.EvaluationPublicService;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView.AcceptedTaskView;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView.MentorCommentView;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView.WeeklyAcceptedTaskView;
import com.rikkei.jobs.candidate.service.CandidateInternshipProvider;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.InternshipMentorCommentResponse;
import com.rikkei.jobs.internship.model.Internship;
import com.rikkei.jobs.internship.repository.InternshipRepository;
import com.rikkei.jobs.internship.service.impl.InternshipDetailAssembler.TaskMetrics;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * HS-04 provider: exposes stored internship batches and sanitized detail projections to the
 * candidate module through the dependency-inverted {@link CandidateInternshipProvider} seam.
 */
@Service
@Transactional(readOnly = true)
public class CandidateInternshipProviderImpl implements CandidateInternshipProvider {

    private final InternshipRepository internshipRepository;
    private final EvaluationPublicService evaluationPublicService;
    private final IdentityPublicService identityPublicService;

    public CandidateInternshipProviderImpl(
            InternshipRepository internshipRepository,
            EvaluationPublicService evaluationPublicService,
            IdentityPublicService identityPublicService) {
        this.internshipRepository = internshipRepository;
        this.evaluationPublicService = evaluationPublicService;
        this.identityPublicService = identityPublicService;
    }

    @Override
    public List<CandidateInternshipView> findInternships(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return List.of();
        }
        List<Internship> internships =
                internshipRepository.findAllByUserIdOrderBySyncedAtDesc(candidateUserId);
        if (internships.isEmpty()) {
            return List.of();
        }

        List<ProfileEvaluationDto> submittedEvaluations =
                evaluationPublicService.getSubmittedEvaluationsForProfile(candidateUserId);
        Set<Long> mentorIds =
                InternshipDetailAssembler.extractInternshipMentorIds(submittedEvaluations);
        Map<Long, UserSummaryDto> usersById =
                mentorIds.isEmpty() ? Map.of() : identityPublicService.getUsersByIds(mentorIds);

        Set<String> allUserBatchIds =
                internships.stream()
                        .map(Internship::getBatchId)
                        .filter(Objects::nonNull)
                        .map(String::trim)
                        .collect(Collectors.toSet());

        return internships.stream()
                .map(
                        internship -> {
                            TaskMetrics metrics =
                                    InternshipDetailAssembler.computeTaskMetricsFromEntities(
                                            internship.getTasks(),
                                            InternshipDetailAssembler.HO_CHI_MINH_ZONE);
                            List<InternshipMentorCommentResponse> matchedComments =
                                    InternshipDetailAssembler.matchMentorComments(
                                            internship.getBatchId(),
                                            allUserBatchIds,
                                            submittedEvaluations,
                                            usersById);
                            String mentorDisplay =
                                    InternshipDetailAssembler.resolveSafeMentorDisplay(
                                            internship.getMentorEmail(),
                                            matchedComments,
                                            usersById);

                            List<WeeklyAcceptedTaskView> weeklyViews =
                                    metrics.weeklyAcceptedTasks().stream()
                                            .map(
                                                    w ->
                                                            new WeeklyAcceptedTaskView(
                                                                    w.weekStart(),
                                                                    w.weekLabel(),
                                                                    w.acceptedCount()))
                                            .toList();
                            List<AcceptedTaskView> taskViews =
                                    metrics.acceptedTasks().stream()
                                            .map(
                                                    t ->
                                                            new AcceptedTaskView(
                                                                    t.id(),
                                                                    t.title(),
                                                                    t.acceptedScore(),
                                                                    t.acceptedAt()))
                                            .toList();
                            List<MentorCommentView> commentViews =
                                    matchedComments.stream()
                                            .map(
                                                    c ->
                                                            new MentorCommentView(
                                                                    c.evaluationId(),
                                                                    c.mentorId(),
                                                                    c.mentorName(),
                                                                    c.batchId(),
                                                                    c.overallComment(),
                                                                    c.submittedAt()))
                                            .toList();

                            return new CandidateInternshipView(
                                    internship.getId(),
                                    internship.getBatchId(),
                                    internship.getBatchName(),
                                    internship.getGroupName(),
                                    internship.getTopicName(),
                                    internship.getStartDate(),
                                    internship.getEndDate(),
                                    internship.getFinalScore(),
                                    mentorDisplay,
                                    metrics.averageAcceptedScore(),
                                    metrics.acceptedTaskCount(),
                                    internship.getFinalScore() == null,
                                    weeklyViews,
                                    taskViews,
                                    commentViews);
                        })
                .toList();
    }
}
