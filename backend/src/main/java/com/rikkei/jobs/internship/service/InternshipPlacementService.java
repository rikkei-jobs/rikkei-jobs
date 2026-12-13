package com.rikkei.jobs.internship.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.math.RoundingMode;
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

    public InternshipPlacementService(
            JobRepository jobRepository,
            ApplicationRepository applicationRepository,
            InternshipPlacementRepository placementRepository,
            InternshipRepository internshipRepository,
            IdentityPublicService identityPublicService,
            ExternalApiClient externalApiClient,
            ObjectMapper objectMapper) {

        this.jobRepository = jobRepository;
        this.applicationRepository = applicationRepository;
        this.placementRepository = placementRepository;
        this.internshipRepository = internshipRepository;
        this.identityPublicService = identityPublicService;
        this.externalApiClient = externalApiClient;
        this.objectMapper = objectMapper;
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

            if (internship != null && internship.getTasks() != null) {

                List<InternshipTask> accepted =
                        internship.getTasks().stream()
                                .filter(task -> task.getAcceptedAt() != null)
                                .toList();

                acceptedCount = accepted.size();

                BigDecimal[] scores =
                        accepted.stream()
                                .map(InternshipTask::getAcceptedScore)
                                .filter(Objects::nonNull)
                                .toArray(BigDecimal[]::new);

                if (scores.length > 0) {

                    BigDecimal sum = Arrays.stream(scores).reduce(BigDecimal.ZERO, BigDecimal::add);

                    progressScore =
                            sum.divide(BigDecimal.valueOf(scores.length), 2, RoundingMode.HALF_UP);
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
}
