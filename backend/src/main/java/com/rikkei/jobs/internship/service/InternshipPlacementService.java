package com.rikkei.jobs.internship.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.assessment.service.EvaluationPublicService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.*;
import com.rikkei.jobs.internship.model.*;
import com.rikkei.jobs.internship.repository.*;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InternshipPlacementService {

    private static final String INTERNSHIP = "INTERNSHIP";
    private static final String APPROVED = "APPROVED";

    private final JobRepository jobRepository;
    private final ApplicationRepository applicationRepository;
    private final InternshipPlacementRepository placementRepository;
    private final InternshipRepository internshipRepository;
    private final IdentityPublicService identityPublicService;
    private final ExternalApiClient externalApiClient;
    private final ObjectMapper objectMapper;
    private final InternshipTaskRepository internshipTaskRepository;
    private final EvaluationPublicService evaluationPublicService;

    public InternshipPlacementService(
            JobRepository jobRepository,
            ApplicationRepository applicationRepository,
            InternshipPlacementRepository placementRepository,
            InternshipRepository internshipRepository,
            IdentityPublicService identityPublicService,
            ExternalApiClient externalApiClient,
            ObjectMapper objectMapper,
            InternshipTaskRepository internshipTaskRepository,
            EvaluationPublicService evaluationPublicService) {

        this.jobRepository = jobRepository;
        this.applicationRepository = applicationRepository;
        this.placementRepository = placementRepository;
        this.internshipRepository = internshipRepository;
        this.identityPublicService = identityPublicService;
        this.externalApiClient = externalApiClient;
        this.objectMapper = objectMapper;
        this.internshipTaskRepository = internshipTaskRepository;
        this.evaluationPublicService = evaluationPublicService;
    }

    @Transactional(readOnly = true)
    public List<InternshipDemandResponse> getInternshipDemands() {

        return jobRepository.findByTypeAndStatusOrderByCreatedAtDesc(INTERNSHIP, APPROVED).stream()
                .map(
                        job ->
                                new InternshipDemandResponse(
                                        job.getId(),
                                        job.getTitle(),
                                        job.getCompanyId(),
                                        job.getCompanyName(),
                                        job.getPreferredBatch(),
                                        job.getDurationWeeks(),
                                        job.getDeadline(),
                                        applicationRepository
                                                .countHiredApplicationsWaitingPlacement(
                                                        job.getId())))
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public InternshipPlacementResponse createPlacement(
            CreateInternshipPlacementRequest request, Long staffUserId) {

        if (request == null
                || request.jobId() == null
                || request.userId() == null
                || request.batchId() == null
                || request.batchId().isBlank()) {

            throw new ValidationException("Thông tin ghép thực tập không hợp lệ");
        }

        Job job =
                jobRepository
                        .findById(request.jobId())
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy JD"));

        if (!INTERNSHIP.equalsIgnoreCase(job.getType())
                || !APPROVED.equalsIgnoreCase(job.getStatus())) {

            throw new ValidationException("Chỉ được ghép ứng viên vào JD thực tập đã duyệt");
        }

        Application application =
                applicationRepository
                        .findByJobIdAndUserIdAndStatus(
                                job.getId(), request.userId(), ApplicationStatus.HIRED)
                        .orElseThrow(
                                () ->
                                        new ValidationException(
                                                "Ứng viên không có đơn HIRED thuộc JD này"));

        String batchId = request.batchId().trim();

        if (placementRepository.existsByApplicationIdAndStatus(
                        application.getId(), InternshipPlacementStatus.PLACED)
                || placementRepository.existsByUserIdAndBatchIdAndStatus(
                        request.userId(), batchId, InternshipPlacementStatus.PLACED)) {

            throw new ConflictException("Ứng viên đã được ghép vào đợt thực tập này");
        }

        String lmsUserId =
                identityPublicService
                        .findLmsUserIdByUserId(request.userId())
                        .orElseThrow(() -> new ValidationException("Ứng viên chưa có LMS User ID"));

        String payload;

        try {
            payload = objectMapper.writeValueAsString(Map.of("lmsUserId", lmsUserId));
        } catch (JsonProcessingException ex) {
            throw new ValidationException("Không thể tạo dữ liệu gửi sang PM");
        }

        String encodedBatchId = URLEncoder.encode(batchId, StandardCharsets.UTF_8);

        // Chỉ lưu placement sau khi PM xác nhận thành công.
        externalApiClient.executeRequest(
                "POST", "/pm/batches/" + encodedBatchId + "/members", payload, null);

        InternshipPlacement placement = new InternshipPlacement();

        placement.setJobId(job.getId());
        placement.setUserId(request.userId());
        placement.setApplicationId(application.getId());
        placement.setBatchId(batchId);
        placement.setStatus(InternshipPlacementStatus.PLACED);
        placement.setPlacedBy(staffUserId);
        placement.setPlacedAt(OffsetDateTime.now());

        return toResponse(placementRepository.save(placement));
    }

    @Transactional(rollbackFor = Exception.class)
    public InternshipPlacementResponse cancelPlacement(Long placementId) {

        InternshipPlacement placement =
                placementRepository
                        .findByIdForUpdate(placementId)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy lượt ghép thực tập"));

        if (placement.getStatus() == InternshipPlacementStatus.CANCELLED) {

            throw new ConflictException("Lượt ghép thực tập đã được hủy");
        }

        placement.setStatus(InternshipPlacementStatus.CANCELLED);

        return toResponse(placementRepository.save(placement));
    }

    @Transactional(readOnly = true)
    public List<CompanyInternResponse> getCompanyInterns(Long companyId) {

        if (companyId == null || companyId <= 0) {
            throw new ValidationException("Tài khoản HR chưa được gắn doanh nghiệp");
        }

        List<InternshipPlacement> placements =
                placementRepository.findAllByStatusOrderByPlacedAtDesc(
                        InternshipPlacementStatus.PLACED);

        List<InternshipPlacement> owned =
                placements.stream()
                        .filter(
                                placement ->
                                        jobRepository
                                                .findById(placement.getJobId())
                                                .map(job -> companyId.equals(job.getCompanyId()))
                                                .orElse(false))
                        .toList();

        Set<Long> userIds = new HashSet<>();

        owned.forEach(placement -> userIds.add(placement.getUserId()));

        Map<Long, UserSummaryDto> users = identityPublicService.getUsersByIds(userIds);

        List<CompanyInternResponse> result = new ArrayList<>();

        for (InternshipPlacement placement : owned) {

            Job job = jobRepository.findById(placement.getJobId()).orElse(null);

            Internship internship =
                    internshipRepository
                            .findByUserIdAndBatchId(placement.getUserId(), placement.getBatchId())
                            .orElse(null);

            UserSummaryDto user = users.get(placement.getUserId());

            long acceptedCount = 0;
            BigDecimal progressScore = null;

            if (internship != null) {
                var progress = internshipTaskRepository.getProgressSummary(internship.getId());

                if (progress != null) {
                    acceptedCount =
                            progress.getAcceptedTaskCount() == null
                                    ? 0L
                                    : progress.getAcceptedTaskCount();

                    progressScore = progress.getAverageAcceptedScore();
                }
            }

            result.add(
                    new CompanyInternResponse(
                            placement.getId(),
                            placement.getUserId(),
                            user != null ? user.fullName() : null,
                            user != null ? user.email() : null,
                            job != null ? job.getId() : null,
                            job != null ? job.getTitle() : null,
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

    private InternshipPlacementResponse toResponse(InternshipPlacement placement) {

        return new InternshipPlacementResponse(
                placement.getId(),
                placement.getJobId(),
                placement.getUserId(),
                placement.getApplicationId(),
                placement.getBatchId(),
                placement.getStatus(),
                placement.getPlacedBy(),
                placement.getPlacedAt());
    }

    @Transactional(readOnly = true)
    public CompanyInternDetailResponse getCompanyInternDetail(Long companyId, Long userId) {
        if (companyId == null || companyId <= 0) {
            throw new ValidationException("Tài khoản HR chưa được gắn doanh nghiệp");
        }

        if (userId == null || userId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }

        List<InternshipPlacement> placements =
                placementRepository.findAllByUserIdAndStatusOrderByPlacedAtDesc(
                        userId, InternshipPlacementStatus.PLACED);

        List<CompanyInternshipDetailResponse> companyInternships = new ArrayList<>();

        for (InternshipPlacement placement : placements) {
            Job job =
                    jobRepository
                            .findById(placement.getJobId())
                            .filter(item -> companyId.equals(item.getCompanyId()))
                            .orElse(null);

            if (job == null) {
                continue;
            }

            Internship internship =
                    internshipRepository
                            .findByUserIdAndBatchId(userId, placement.getBatchId())
                            .orElse(null);

            companyInternships.add(
                    new CompanyInternshipDetailResponse(
                            placement.getId(),
                            job.getId(),
                            job.getTitle(),
                            placement.getBatchId(),
                            internship == null ? null : toInternshipDetail(internship)));
        }

        if (companyInternships.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy thực tập sinh thuộc doanh nghiệp");
        }

        UserSummaryDto user = identityPublicService.getUserById(userId);

        return new CompanyInternDetailResponse(
                userId,
                user != null ? user.fullName() : null,
                user != null ? user.email() : null,
                companyInternships);
    }

    private InternshipDetailResponse toInternshipDetail(Internship internship) {
        List<InternshipTaskResponse> acceptedTasks =
                internshipTaskRepository
                        .findByInternshipIdAndAcceptedAtIsNotNullOrderByAcceptedAtAsc(
                                internship.getId())
                        .stream()
                        .map(
                                task ->
                                        new InternshipTaskResponse(
                                                task.getId(),
                                                task.getTitle(),
                                                task.getAcceptedScore(),
                                                task.getAcceptedAt()))
                        .toList();

        var progress = internshipTaskRepository.getProgressSummary(internship.getId());

        List<WeeklyAcceptedTaskResponse> weekly =
                internshipTaskRepository.findWeeklyAcceptedTaskCounts(internship.getId()).stream()
                        .map(
                                item ->
                                        new WeeklyAcceptedTaskResponse(
                                                item.getWeekStart(),
                                                item.getTaskCount() == null
                                                        ? 0L
                                                        : item.getTaskCount()))
                        .toList();

        InternshipMentorCommentResponse mentorComment =
                evaluationPublicService
                        .findLatestSubmittedInternshipComment(
                                internship.getUserId(), internship.getBatchId())
                        .map(
                                comment ->
                                        new InternshipMentorCommentResponse(
                                                comment.mentorId(),
                                                comment.overallComment(),
                                                comment.submittedAt()))
                        .orElse(null);

        return new InternshipDetailResponse(
                internship.getId(),
                internship.getBatchId(),
                internship.getBatchName(),
                internship.getGroupName(),
                internship.getTopicName(),
                internship.getMentorEmail(),
                internship.getStartDate(),
                internship.getEndDate(),
                internship.getFinalScore(),
                internship.getSyncedAt(),
                progress == null || progress.getAcceptedTaskCount() == null
                        ? 0L
                        : progress.getAcceptedTaskCount(),
                progress == null ? null : progress.getAverageAcceptedScore(),
                acceptedTasks,
                weekly,
                mentorComment);
    }
}
