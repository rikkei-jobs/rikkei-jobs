package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.assessment.dto.ProfileEvaluationDto;
import com.rikkei.jobs.assessment.service.EvaluationPublicService;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ExternalResourceNotFoundException;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.common.exception.InvalidServiceKeyException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.InternshipDetailResponse;
import com.rikkei.jobs.internship.dto.InternshipMentorCommentResponse;
import com.rikkei.jobs.internship.dto.InternshipResponse;
import com.rikkei.jobs.internship.service.InternshipPersistenceService;
import com.rikkei.jobs.internship.service.InternshipService;
import com.rikkei.jobs.internship.service.InternshipSyncService;
import com.rikkei.jobs.internship.service.impl.InternshipDetailAssembler.TaskMetrics;
import java.time.Clock;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Implements candidate self-service internship sync-on-read and HR/candidate stored-only profile
 * reads with horizontal IDOR protection and graceful PM outage fallback.
 */
@Service
public class InternshipServiceImpl implements InternshipService {

    private static final Logger log = LoggerFactory.getLogger(InternshipServiceImpl.class);
    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy hồ sơ ứng viên";

    private final IdentityPublicService identityPublicService;
    private final CandidatePublicService candidatePublicService;
    private final InternshipSyncService internshipSyncService;
    private final InternshipPersistenceService internshipPersistenceService;
    private final EvaluationPublicService evaluationPublicService;
    private final Clock clock;

    public InternshipServiceImpl(
            IdentityPublicService identityPublicService,
            CandidatePublicService candidatePublicService,
            InternshipSyncService internshipSyncService,
            InternshipPersistenceService internshipPersistenceService,
            EvaluationPublicService evaluationPublicService,
            Clock clock) {
        this.identityPublicService = identityPublicService;
        this.candidatePublicService = candidatePublicService;
        this.internshipSyncService = internshipSyncService;
        this.internshipPersistenceService = internshipPersistenceService;
        this.evaluationPublicService = evaluationPublicService;
        this.clock = clock;
    }

    @Override
    public List<InternshipResponse> getMyInternships(Long currentUserId) {
        if (currentUserId == null
                || currentUserId <= 0
                || !identityPublicService.existsById(currentUserId)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        Optional<String> lmsUserId = identityPublicService.findLmsUserIdByUserId(currentUserId);
        if (lmsUserId.isPresent()) {
            try {
                internshipSyncService.syncInternships(currentUserId, lmsUserId.get());
            } catch (ExternalUnavailableException
                    | ExternalResourceNotFoundException
                    | InvalidServiceKeyException ex) {
                List<InternshipResponse> stored =
                        internshipPersistenceService.getStoredInternships(currentUserId);
                if (!stored.isEmpty()) {
                    log.warn(
                            "PM internship sync failed for userId={}, returning {} cached"
                                    + " record(s)",
                            currentUserId,
                            stored.size());
                    return stored;
                }
                if (ex instanceof ExternalUnavailableException unavailable) {
                    throw unavailable;
                }
                throw new ExternalUnavailableException("Hệ thống PM tạm thời không khả dụng", ex);
            }
        }

        return internshipPersistenceService.getStoredInternships(currentUserId);
    }

    @Override
    public List<InternshipResponse> getUserInternships(
            Long userId, Long currentUserId, String currentUserRole) {
        if (userId == null || userId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }

        boolean isSelf =
                OwnershipGuard.requireSelfOrRoles(
                        currentUserId,
                        currentUserRole,
                        userId,
                        Set.of(OwnershipGuard.ROLE_CANDIDATE),
                        Set.of(OwnershipGuard.ROLE_HR),
                        NOT_FOUND_MESSAGE);

        if (isSelf) {
            if (!identityPublicService.existsById(userId)) {
                throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
            }
        } else if (!candidatePublicService.isProfilePublic(userId)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        return internshipPersistenceService.getStoredInternships(userId);
    }

    @Override
    @Transactional(readOnly = true)
    public InternshipDetailResponse getUserInternshipDetail(
            Long userId, Long internshipId, Long currentUserId, String currentUserRole) {
        if (userId == null || userId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }
        if (internshipId == null || internshipId <= 0) {
            throw new ValidationException("Internship ID không hợp lệ");
        }

        boolean isSelf =
                OwnershipGuard.requireSelfOrRoles(
                        currentUserId,
                        currentUserRole,
                        userId,
                        Set.of(OwnershipGuard.ROLE_CANDIDATE),
                        Set.of(OwnershipGuard.ROLE_HR),
                        NOT_FOUND_MESSAGE);

        if (isSelf) {
            if (!identityPublicService.existsById(userId)) {
                throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
            }
        } else if (!candidatePublicService.isProfilePublic(userId)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        InternshipResponse stored =
                internshipPersistenceService
                        .getStoredInternship(userId, internshipId)
                        .orElseThrow(
                                () -> new ResourceNotFoundException("Không tìm thấy đợt thực tập"));

        List<ProfileEvaluationDto> submittedEvaluations =
                evaluationPublicService.getSubmittedEvaluationsForProfile(userId);
        Set<Long> mentorIds =
                InternshipDetailAssembler.extractInternshipMentorIds(submittedEvaluations);
        Map<Long, UserSummaryDto> usersById =
                mentorIds.isEmpty() ? Map.of() : identityPublicService.getUsersByIds(mentorIds);
        boolean hasInternshipEvaluation =
                submittedEvaluations.stream()
                        .anyMatch(eval -> "INTERNSHIP".equalsIgnoreCase(eval.context()));
        Set<String> allUserBatchIds =
                hasInternshipEvaluation
                        ? internshipPersistenceService.getStoredBatchIds(userId)
                        : Set.of();

        ZoneId zoneId = clock.withZone(InternshipDetailAssembler.HO_CHI_MINH_ZONE).getZone();
        TaskMetrics metrics = InternshipDetailAssembler.computeTaskMetrics(stored.tasks(), zoneId);
        List<InternshipMentorCommentResponse> mentorComments =
                InternshipDetailAssembler.matchMentorComments(
                        stored.batchId(), allUserBatchIds, submittedEvaluations, usersById);

        return new InternshipDetailResponse(
                stored.id(),
                userId,
                stored.batchId(),
                stored.batchName(),
                stored.topicName(),
                stored.groupName(),
                stored.mentorEmail(),
                stored.startDate(),
                stored.endDate(),
                stored.finalScore(),
                metrics.averageAcceptedScore(),
                metrics.acceptedTaskCount(),
                stored.finalScore() == null,
                stored.syncedAt(),
                metrics.weeklyAcceptedTasks(),
                metrics.acceptedTasks(),
                mentorComments);
    }
}
