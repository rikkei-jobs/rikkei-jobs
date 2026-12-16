package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.assessment.dto.ProfileEvaluationDto;
import com.rikkei.jobs.assessment.service.EvaluationPublicService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.InternshipJobSummaryDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.ActivePlacementSummaryDto;
import com.rikkei.jobs.internship.dto.CompanyInternBatchDetailResponse;
import com.rikkei.jobs.internship.dto.CompanyInternDetailResponse;
import com.rikkei.jobs.internship.dto.CompanyInternResponse;
import com.rikkei.jobs.internship.dto.CreateInternshipPlacementRequest;
import com.rikkei.jobs.internship.dto.InternshipDemandResponse;
import com.rikkei.jobs.internship.dto.InternshipMentorCommentResponse;
import com.rikkei.jobs.internship.dto.InternshipPlacementResponse;
import com.rikkei.jobs.internship.model.Internship;
import com.rikkei.jobs.internship.model.InternshipPlacement;
import com.rikkei.jobs.internship.model.InternshipPlacementStatus;
import com.rikkei.jobs.internship.model.InternshipTask;
import com.rikkei.jobs.internship.repository.InternshipPlacementRepository;
import com.rikkei.jobs.internship.repository.InternshipRepository;
import com.rikkei.jobs.internship.service.InternshipPlacementService;
import com.rikkei.jobs.internship.service.impl.InternshipDetailAssembler.TaskMetrics;
import com.rikkei.jobs.internship.service.impl.InternshipPlacementTxService.PlacementPrep;
import com.rikkei.jobs.recruitment.dto.HiredApplicationDto;
import com.rikkei.jobs.recruitment.service.RecruitmentPublicService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Implements STAFF internship demand overview, IOC placement creation/cancellation with external PM
 * synchronization outside database transactions, and tenant-isolated HR intern progress tracking.
 */
@Service
public class InternshipPlacementServiceImpl implements InternshipPlacementService {

    private static final int MAX_BATCH_ID_LENGTH = 255;
    private static final int LOCK_STRIPES = 256;

    private record UserBatchKey(Long userId, String batchId) {}

    private final JobQueryService jobQueryService;
    private final RecruitmentPublicService recruitmentPublicService;
    private final InternshipPlacementRepository placementRepository;
    private final InternshipRepository internshipRepository;
    private final IdentityPublicService identityPublicService;
    private final ExternalApiClient externalApiClient;
    private final InternshipPlacementTxService txService;
    private final EvaluationPublicService evaluationPublicService;
    private final Clock clock;
    private final ReentrantLock[] applicationLocks;

    public InternshipPlacementServiceImpl(
            JobQueryService jobQueryService,
            RecruitmentPublicService recruitmentPublicService,
            InternshipPlacementRepository placementRepository,
            InternshipRepository internshipRepository,
            IdentityPublicService identityPublicService,
            ExternalApiClient externalApiClient,
            InternshipPlacementTxService txService,
            EvaluationPublicService evaluationPublicService,
            Clock clock) {
        this.jobQueryService = jobQueryService;
        this.recruitmentPublicService = recruitmentPublicService;
        this.placementRepository = placementRepository;
        this.internshipRepository = internshipRepository;
        this.identityPublicService = identityPublicService;
        this.externalApiClient = externalApiClient;
        this.txService = txService;
        this.evaluationPublicService = evaluationPublicService;
        this.clock = clock;
        this.applicationLocks = new ReentrantLock[LOCK_STRIPES];
        for (int i = 0; i < LOCK_STRIPES; i++) {
            this.applicationLocks[i] = new ReentrantLock();
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<InternshipDemandResponse> getInternshipDemands() {
        List<InternshipJobSummaryDto> jobs = jobQueryService.findApprovedInternshipJobs();
        if (jobs.isEmpty()) {
            return List.of();
        }

        Set<Long> jobIds =
                jobs.stream().map(InternshipJobSummaryDto::id).collect(Collectors.toSet());
        List<HiredApplicationDto> hiredApps =
                recruitmentPublicService.findHiredApplicationsByJobIds(jobIds);
        List<InternshipPlacement> activePlacements =
                placementRepository.findAllByJobIdInAndStatusOrderByPlacedAtDescIdDesc(
                        jobIds, InternshipPlacementStatus.PLACED);

        Map<Long, UserSummaryDto> usersById;
        if (activePlacements.isEmpty()) {
            usersById = Map.of();
        } else {
            Set<Long> placedUserIds =
                    activePlacements.stream()
                            .map(InternshipPlacement::getUserId)
                            .collect(Collectors.toSet());
            usersById = identityPublicService.getUsersByIds(placedUserIds);
        }

        Set<Long> placedApplicationIds =
                activePlacements.stream()
                        .map(InternshipPlacement::getApplicationId)
                        .collect(Collectors.toSet());

        Map<Long, Long> waitingCountsByJobId = new HashMap<>();
        for (HiredApplicationDto app : hiredApps) {
            if (!placedApplicationIds.contains(app.applicationId())) {
                waitingCountsByJobId.merge(app.jobId(), 1L, Long::sum);
            }
        }

        Map<Long, List<ActivePlacementSummaryDto>> placementsByJobId = new HashMap<>();
        for (InternshipPlacement placement : activePlacements) {
            UserSummaryDto user = usersById.get(placement.getUserId());
            placementsByJobId
                    .computeIfAbsent(placement.getJobId(), ignored -> new ArrayList<>())
                    .add(
                            new ActivePlacementSummaryDto(
                                    placement.getId(),
                                    placement.getUserId(),
                                    user != null ? user.fullName() : null,
                                    user != null ? user.email() : null,
                                    placement.getApplicationId(),
                                    placement.getBatchId(),
                                    placement.getPlacedAt()));
        }

        return jobs.stream()
                .map(
                        job ->
                                new InternshipDemandResponse(
                                        job.id(),
                                        job.title(),
                                        job.companyId(),
                                        job.companyName(),
                                        job.preferredBatch(),
                                        job.durationWeeks(),
                                        job.deadline(),
                                        waitingCountsByJobId.getOrDefault(job.id(), 0L),
                                        placementsByJobId.getOrDefault(job.id(), List.of())))
                .toList();
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public InternshipPlacementResponse createPlacement(
            CreateInternshipPlacementRequest request, Long staffUserId) {
        if (request == null
                || request.jobId() == null
                || request.jobId() <= 0
                || request.userId() == null
                || request.userId() <= 0
                || request.batchId() == null
                || request.batchId().isBlank()) {
            throw new ValidationException("Thông tin ghép thực tập không hợp lệ");
        }
        String batchId = request.batchId().trim();
        if (batchId.length() > MAX_BATCH_ID_LENGTH
                || batchId.contains("/")
                || batchId.contains("\\")
                || batchId.contains("..")
                || ".".equals(batchId)) {
            throw new ValidationException("Mã đợt thực tập không hợp lệ");
        }
        if (staffUserId == null || staffUserId <= 0) {
            throw new ResourceNotFoundException("Không tìm thấy thông tin nhân sự STAFF");
        }

        PlacementPrep prep =
                txService.preparePlacement(request.jobId(), request.userId(), batchId, staffUserId);

        ReentrantLock lock = lockForApplication(prep.applicationId());
        lock.lock();
        try {
            txService.ensureNotAlreadyPlaced(prep.applicationId(), prep.userId(), prep.batchId());

            // Call external PM service outside any database transaction.
            externalApiClient.postPmBatchMember(prep.batchId(), prep.lmsUserId());

            try {
                return txService.commitPlacement(prep);
            } catch (DataIntegrityViolationException ex) {
                throw new ConflictException(
                        "ALREADY_PLACED", "Ứng viên đã được ghép vào đợt thực tập này");
            }
        } finally {
            lock.unlock();
        }
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public InternshipPlacementResponse cancelPlacement(Long placementId) {
        if (placementId == null || placementId <= 0) {
            throw new ResourceNotFoundException("Không tìm thấy lượt ghép thực tập");
        }
        InternshipPlacement placement =
                placementRepository
                        .findByIdForUpdate(placementId)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy lượt ghép thực tập"));

        if (placement.getStatus() == InternshipPlacementStatus.CANCELLED) {
            throw new ConflictException(
                    "PLACEMENT_ALREADY_CANCELLED", "Lượt ghép thực tập đã được hủy");
        }

        placement.setStatus(InternshipPlacementStatus.CANCELLED);
        return InternshipPlacementTxService.toResponse(placementRepository.saveAndFlush(placement));
    }

    @Override
    @Transactional(readOnly = true)
    public List<CompanyInternResponse> getCompanyInterns(Long companyId) {
        if (companyId == null || companyId <= 0) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }

        Set<Long> companyJobIds = jobQueryService.findJobIdsByCompanyId(companyId);
        if (companyJobIds.isEmpty()) {
            return List.of();
        }

        List<InternshipPlacement> placements =
                placementRepository.findAllByJobIdInAndStatusOrderByPlacedAtDescIdDesc(
                        companyJobIds, InternshipPlacementStatus.PLACED);
        if (placements.isEmpty()) {
            return List.of();
        }

        Set<Long> placedJobIds = new HashSet<>();
        Set<Long> userIds = new HashSet<>();
        Set<String> batchIds = new HashSet<>();
        for (InternshipPlacement placement : placements) {
            placedJobIds.add(placement.getJobId());
            userIds.add(placement.getUserId());
            batchIds.add(placement.getBatchId());
        }

        Map<Long, InternshipJobSummaryDto> jobsById =
                jobQueryService.findInternshipJobsByIds(placedJobIds);
        Map<Long, UserSummaryDto> usersById = identityPublicService.getUsersByIds(userIds);
        Map<UserBatchKey, Internship> internshipsByKey =
                internshipRepository.findAllByUserIdInAndBatchIdIn(userIds, batchIds).stream()
                        .collect(
                                Collectors.toMap(
                                        internship ->
                                                new UserBatchKey(
                                                        internship.getUserId(),
                                                        internship.getBatchId()),
                                        internship -> internship,
                                        (first, second) -> first));

        List<CompanyInternResponse> result = new ArrayList<>(placements.size());
        for (InternshipPlacement placement : placements) {
            InternshipJobSummaryDto job = jobsById.get(placement.getJobId());
            UserSummaryDto user = usersById.get(placement.getUserId());
            Internship internship =
                    internshipsByKey.get(
                            new UserBatchKey(placement.getUserId(), placement.getBatchId()));

            long acceptedCount = 0L;
            BigDecimal progressScore = null;
            if (internship != null && internship.getTasks() != null) {
                List<InternshipTask> acceptedTasks =
                        internship.getTasks().stream()
                                .filter(task -> task.getAcceptedAt() != null)
                                .toList();
                acceptedCount = acceptedTasks.size();

                List<BigDecimal> scores =
                        acceptedTasks.stream()
                                .map(InternshipTask::getAcceptedScore)
                                .filter(Objects::nonNull)
                                .toList();
                if (!scores.isEmpty()) {
                    BigDecimal sum = scores.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
                    progressScore =
                            sum.divide(BigDecimal.valueOf(scores.size()), 2, RoundingMode.HALF_UP);
                }
            }

            result.add(
                    new CompanyInternResponse(
                            placement.getId(),
                            placement.getUserId(),
                            user != null ? user.fullName() : null,
                            user != null ? user.email() : null,
                            job != null ? job.id() : placement.getJobId(),
                            job != null ? job.title() : null,
                            placement.getBatchId(),
                            internship != null ? internship.getBatchName() : null,
                            internship != null ? internship.getMentorEmail() : null,
                            internship != null ? internship.getGroupName() : null,
                            internship != null ? internship.getTopicName() : null,
                            internship != null ? internship.getStartDate() : null,
                            internship != null ? internship.getEndDate() : null,
                            acceptedCount,
                            progressScore,
                            internship != null ? internship.getFinalScore() : null,
                            placement.getPlacedAt()));
        }

        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public CompanyInternDetailResponse getCompanyInternDetail(Long companyId, Long userId) {
        if (companyId == null || companyId <= 0) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }
        if (userId == null || userId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }

        List<InternshipPlacement> placements =
                placementRepository.findAllByUserIdAndStatusOrderByPlacedAtDescIdDesc(
                        userId, InternshipPlacementStatus.PLACED);
        if (placements.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy thực tập sinh thuộc doanh nghiệp");
        }

        Set<Long> placedJobIds =
                placements.stream().map(InternshipPlacement::getJobId).collect(Collectors.toSet());
        Map<Long, InternshipJobSummaryDto> jobsById =
                jobQueryService.findInternshipJobsByIds(placedJobIds);

        List<InternshipPlacement> ownedPlacements =
                placements.stream()
                        .filter(
                                placement -> {
                                    InternshipJobSummaryDto job =
                                            jobsById.get(placement.getJobId());
                                    return job != null && companyId.equals(job.companyId());
                                })
                        .toList();
        if (ownedPlacements.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy thực tập sinh thuộc doanh nghiệp");
        }

        Set<String> batchIds =
                ownedPlacements.stream()
                        .map(InternshipPlacement::getBatchId)
                        .collect(Collectors.toSet());
        Map<String, Internship> internshipsByBatchId =
                internshipRepository
                        .findAllByUserIdInAndBatchIdIn(Set.of(userId), batchIds)
                        .stream()
                        .collect(
                                Collectors.toMap(
                                        Internship::getBatchId,
                                        internship -> internship,
                                        (first, second) -> first));

        List<ProfileEvaluationDto> submittedEvaluations =
                evaluationPublicService.getSubmittedEvaluationsForProfile(userId);
        Set<Long> allUserAndMentorIds =
                new HashSet<>(
                        InternshipDetailAssembler.extractInternshipMentorIds(submittedEvaluations));
        allUserAndMentorIds.add(userId);

        Map<Long, UserSummaryDto> usersById =
                identityPublicService.getUsersByIds(allUserAndMentorIds);
        String lmsUserId = identityPublicService.findLmsUserIdByUserId(userId).orElse(null);

        ZoneId zoneId = clock.withZone(InternshipDetailAssembler.HO_CHI_MINH_ZONE).getZone();
        List<CompanyInternBatchDetailResponse> batches = new ArrayList<>(ownedPlacements.size());

        for (InternshipPlacement placement : ownedPlacements) {
            InternshipJobSummaryDto job = jobsById.get(placement.getJobId());
            Internship internship = internshipsByBatchId.get(placement.getBatchId());

            TaskMetrics metrics =
                    internship == null
                            ? TaskMetrics.EMPTY
                            : InternshipDetailAssembler.computeTaskMetricsFromEntities(
                                    internship.getTasks(), zoneId);
            List<InternshipMentorCommentResponse> mentorComments =
                    InternshipDetailAssembler.matchMentorComments(
                            placement.getBatchId(), batchIds, submittedEvaluations, usersById);

            boolean inProgress = internship == null || internship.getFinalScore() == null;

            batches.add(
                    new CompanyInternBatchDetailResponse(
                            placement.getId(),
                            job != null ? job.id() : placement.getJobId(),
                            job != null ? job.title() : null,
                            placement.getApplicationId(),
                            placement.getBatchId(),
                            internship != null ? internship.getBatchName() : null,
                            placement.getStatus(),
                            placement.getPlacedAt(),
                            internship != null ? internship.getId() : null,
                            internship != null ? internship.getTopicName() : null,
                            internship != null ? internship.getGroupName() : null,
                            internship != null ? internship.getMentorEmail() : null,
                            internship != null ? internship.getStartDate() : null,
                            internship != null ? internship.getEndDate() : null,
                            internship != null ? internship.getFinalScore() : null,
                            metrics.averageAcceptedScore(),
                            metrics.acceptedTaskCount(),
                            inProgress,
                            metrics.weeklyAcceptedTasks(),
                            metrics.acceptedTasks(),
                            mentorComments));
        }

        UserSummaryDto internUser = usersById.get(userId);
        return new CompanyInternDetailResponse(
                userId,
                internUser != null ? internUser.fullName() : null,
                internUser != null ? internUser.email() : null,
                lmsUserId,
                companyId,
                batches);
    }

    private ReentrantLock lockForApplication(Long applicationId) {
        int stripe = Math.floorMod(Long.hashCode(applicationId), LOCK_STRIPES);
        return applicationLocks[stripe];
    }
}
