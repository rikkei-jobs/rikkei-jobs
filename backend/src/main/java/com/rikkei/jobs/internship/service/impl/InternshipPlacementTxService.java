package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.InternshipJobSummaryDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.internship.dto.InternshipPlacementResponse;
import com.rikkei.jobs.internship.model.InternshipPlacement;
import com.rikkei.jobs.internship.model.InternshipPlacementStatus;
import com.rikkei.jobs.internship.repository.InternshipPlacementRepository;
import com.rikkei.jobs.recruitment.service.RecruitmentPublicService;
import java.time.Clock;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional persistence coordinator for internship placements (`TT-02`). Isolates read-only
 * eligibility checks and final DB commit from the external PM HTTP call so DB connections are never
 * held across network I/O (Rule 13).
 */
@Service
public class InternshipPlacementTxService {

    private static final String INTERNSHIP = "INTERNSHIP";
    private static final String APPROVED = "APPROVED";

    public record PlacementPrep(
            Long jobId,
            Long userId,
            Long applicationId,
            String batchId,
            String lmsUserId,
            Long staffUserId) {}

    private final JobQueryService jobQueryService;
    private final RecruitmentPublicService recruitmentPublicService;
    private final IdentityPublicService identityPublicService;
    private final InternshipPlacementRepository placementRepository;
    private final Clock clock;

    public InternshipPlacementTxService(
            JobQueryService jobQueryService,
            RecruitmentPublicService recruitmentPublicService,
            IdentityPublicService identityPublicService,
            InternshipPlacementRepository placementRepository,
            Clock clock) {
        this.jobQueryService = jobQueryService;
        this.recruitmentPublicService = recruitmentPublicService;
        this.identityPublicService = identityPublicService;
        this.placementRepository = placementRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PlacementPrep preparePlacement(
            Long jobId, Long userId, String batchId, Long staffUserId) {
        InternshipJobSummaryDto job =
                jobQueryService
                        .findJobForInternship(jobId)
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy JD"));

        if (!INTERNSHIP.equalsIgnoreCase(job.type()) || !APPROVED.equalsIgnoreCase(job.status())) {
            throw new ConflictException(
                    "PLACEMENT_NOT_ELIGIBLE", "Chỉ được ghép ứng viên vào JD thực tập đã duyệt");
        }

        Long applicationId =
                recruitmentPublicService
                        .findHiredApplicationId(job.id(), userId)
                        .orElseThrow(
                                () ->
                                        new ConflictException(
                                                "PLACEMENT_NOT_ELIGIBLE",
                                                "Ứng viên chưa có đơn HIRED thuộc JD này"));

        ensureNotAlreadyPlaced(applicationId, userId, batchId);

        String lmsUserId =
                identityPublicService
                        .findLmsUserIdByUserId(userId)
                        .map(String::trim)
                        .filter(id -> !id.isBlank())
                        .orElseThrow(() -> new ValidationException("Ứng viên chưa có LMS User ID"));

        return new PlacementPrep(job.id(), userId, applicationId, batchId, lmsUserId, staffUserId);
    }

    @Transactional(readOnly = true)
    public void ensureNotAlreadyPlaced(Long applicationId, Long userId, String batchId) {
        if (placementRepository.existsByApplicationIdAndStatus(
                        applicationId, InternshipPlacementStatus.PLACED)
                || placementRepository.existsByUserIdAndBatchIdAndStatus(
                        userId, batchId, InternshipPlacementStatus.PLACED)) {
            throw new ConflictException(
                    "ALREADY_PLACED", "Ứng viên đã được ghép vào đợt thực tập này");
        }
    }

    @Transactional(rollbackFor = Exception.class)
    public InternshipPlacementResponse commitPlacement(PlacementPrep prep) {
        InternshipPlacement placement = new InternshipPlacement();
        placement.setJobId(prep.jobId());
        placement.setUserId(prep.userId());
        placement.setApplicationId(prep.applicationId());
        placement.setBatchId(prep.batchId());
        placement.setStatus(InternshipPlacementStatus.PLACED);
        placement.setPlacedBy(prep.staffUserId());
        placement.setPlacedAt(OffsetDateTime.now(clock));

        InternshipPlacement saved = placementRepository.saveAndFlush(placement);
        return toResponse(saved);
    }

    static InternshipPlacementResponse toResponse(InternshipPlacement placement) {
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
