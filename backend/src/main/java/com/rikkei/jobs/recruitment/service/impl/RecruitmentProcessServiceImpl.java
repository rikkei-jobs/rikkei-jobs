package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.ApplicationProcessDetailResponse;
import com.rikkei.jobs.recruitment.dto.ApplicationStatusHistoryResponse;
import com.rikkei.jobs.recruitment.dto.CreateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.dto.InterviewRoundResponse;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.dto.RecruitmentPageResponse;
import com.rikkei.jobs.recruitment.dto.StaffApplicationSummaryResponse;
import com.rikkei.jobs.recruitment.dto.TransitionApplicationRequest;
import com.rikkei.jobs.recruitment.dto.UpdateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.exception.InvalidTransitionException;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.ApplicationStatusHistory;
import com.rikkei.jobs.recruitment.model.ApplicationStatusTransitionMatrix;
import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import com.rikkei.jobs.recruitment.model.InterviewResult;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import com.rikkei.jobs.recruitment.model.InterviewSlot;
import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.repository.EmploymentRecordRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository;
import com.rikkei.jobs.recruitment.repository.InterviewSlotRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import com.rikkei.jobs.recruitment.service.RecruitmentProcessService;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Service handling application lifecycle, interview rounds, and HR/Staff views (UT-02). */
@Service
@Transactional
public class RecruitmentProcessServiceImpl implements RecruitmentProcessService {

    private static final String APP_NOT_FOUND = "Không tìm thấy đơn ứng tuyển";

    private final ApplicationRepository applicationRepository;
    private final InterviewRoundRepository interviewRoundRepository;
    private final InterviewSlotRepository interviewSlotRepository;
    private final InterviewScheduleRepository interviewScheduleRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final OfferRepository offerRepository;
    private final EmploymentRecordRepository employmentRecordRepository;
    private final JobRecruitmentQueryService jobRecruitmentQueryService;
    private final IdentityPublicService identityPublicService;
    private final RecruitmentMailService recruitmentMailService;

    public RecruitmentProcessServiceImpl(
            ApplicationRepository applicationRepository,
            InterviewRoundRepository interviewRoundRepository,
            ApplicationStatusHistoryRepository historyRepository,
            OfferRepository offerRepository,
            EmploymentRecordRepository employmentRecordRepository,
            JobRecruitmentQueryService jobRecruitmentQueryService,
            IdentityPublicService identityPublicService,
            RecruitmentMailService recruitmentMailService) {
        this(
                applicationRepository,
                interviewRoundRepository,
                null,
                null,
                historyRepository,
                offerRepository,
                employmentRecordRepository,
                jobRecruitmentQueryService,
                identityPublicService,
                recruitmentMailService);
    }

    @Autowired
    public RecruitmentProcessServiceImpl(
            ApplicationRepository applicationRepository,
            InterviewRoundRepository interviewRoundRepository,
            InterviewSlotRepository interviewSlotRepository,
            InterviewScheduleRepository interviewScheduleRepository,
            ApplicationStatusHistoryRepository historyRepository,
            OfferRepository offerRepository,
            EmploymentRecordRepository employmentRecordRepository,
            JobRecruitmentQueryService jobRecruitmentQueryService,
            IdentityPublicService identityPublicService,
            RecruitmentMailService recruitmentMailService) {
        this.applicationRepository = applicationRepository;
        this.interviewRoundRepository = interviewRoundRepository;
        this.interviewSlotRepository = interviewSlotRepository;
        this.interviewScheduleRepository = interviewScheduleRepository;
        this.historyRepository = historyRepository;
        this.offerRepository = offerRepository;
        this.employmentRecordRepository = employmentRecordRepository;
        this.jobRecruitmentQueryService = jobRecruitmentQueryService;
        this.identityPublicService = identityPublicService;
        this.recruitmentMailService = recruitmentMailService;
    }

    @Override
    @Transactional(readOnly = true)
    public RecruitmentPageResponse<StaffApplicationSummaryResponse> getHrCompanyApplications(
            UserPrincipal principal, Long jobId, ApplicationStatus status, int page, int size) {
        Long companyId = principal != null ? principal.getCompanyId() : null;
        if (companyId == null) {
            return new RecruitmentPageResponse<>(List.of(), page, size, 0, 0);
        }
        List<Long> companyJobIds = jobRecruitmentQueryService.getJobIdsByCompanyId(companyId);
        if (companyJobIds.isEmpty()) {
            return new RecruitmentPageResponse<>(List.of(), page, size, 0, 0);
        }
        Page<Application> appsPage =
                applicationRepository.findFilteredByJobIds(
                        companyJobIds, jobId, status, PageRequest.of(page, size));
        return toSummaryPage(appsPage, page, size);
    }

    @Override
    @Transactional(readOnly = true)
    public RecruitmentPageResponse<StaffApplicationSummaryResponse> getStaffApplications(
            Long companyId, Long jobId, ApplicationStatus status, int page, int size) {
        PageRequest pageable = PageRequest.of(page, size);
        Page<Application> appsPage;
        if (companyId != null) {
            List<Long> companyJobIds = jobRecruitmentQueryService.getJobIdsByCompanyId(companyId);
            if (companyJobIds.isEmpty()) {
                return new RecruitmentPageResponse<>(List.of(), page, size, 0, 0);
            }
            appsPage =
                    applicationRepository.findFilteredByJobIds(
                            companyJobIds, jobId, status, pageable);
        } else {
            appsPage = applicationRepository.findFiltered(jobId, status, pageable);
        }
        return toSummaryPage(appsPage, page, size);
    }

    @Override
    @Transactional(readOnly = true)
    public RecruitmentPageResponse<StaffApplicationSummaryResponse> getCandidateApplications(
            Long candidateUserId, int page, int size) {
        List<Application> all =
                applicationRepository.findByUserIdOrderByCreatedAtDesc(candidateUserId);
        int total = all.size();
        int fromIdx = Math.min(page * size, total);
        int toIdx = Math.min(fromIdx + size, total);
        List<Application> slice = all.subList(fromIdx, toIdx);
        List<StaffApplicationSummaryResponse> items = mapSummaries(slice);
        int totalPages = size > 0 ? (int) Math.ceil((double) total / size) : 0;
        return new RecruitmentPageResponse<>(items, page, size, total, totalPages);
    }

    @Override
    @Transactional(readOnly = true)
    public ApplicationProcessDetailResponse getApplicationDetail(
            Long applicationId, UserPrincipal principal) {
        Application app = findApplication(applicationId);
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), APP_NOT_FOUND);
        return buildDetailResponse(app, job);
    }

    @Override
    public ApplicationProcessDetailResponse transitionStatus(
            Long applicationId, UserPrincipal principal, TransitionApplicationRequest request) {
        Application app = findApplication(applicationId);
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        verifyHrOwnsCompany(principal, job.companyId());

        ApplicationStatus fromStatus = app.getStatus();
        ApplicationStatus toStatus = request.toStatus();
        if (!ApplicationStatusTransitionMatrix.isValidTransition(fromStatus, toStatus)) {
            throw new InvalidTransitionException(fromStatus, toStatus);
        }

        app.setStatus(toStatus);
        Application saved = applicationRepository.save(app);

        String trimmedNote = request.note() != null ? request.note().trim() : null;
        historyRepository.save(
                new ApplicationStatusHistory(
                        saved.getId(), fromStatus, toStatus, principal.getId(), trimmedNote));

        UserSummaryDto candidate = identityPublicService.getUserById(saved.getUserId());
        String companyName = resolveCompanyName(job);
        recruitmentMailService.sendStatusTransitionEmail(
                candidate != null ? candidate.email() : null,
                candidate != null ? candidate.fullName() : null,
                job.title(),
                companyName,
                fromStatus,
                toStatus,
                trimmedNote);

        return buildDetailResponse(saved, job);
    }

    @Override
    public InterviewRoundResponse addInterviewRound(
            Long applicationId, UserPrincipal principal, CreateInterviewRoundRequest request) {
        Application app = findApplication(applicationId);
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        verifyHrOwnsCompany(principal, job.companyId());

        int nextRoundNo = interviewRoundRepository.countByApplicationId(applicationId) + 1;
        InterviewRound round =
                new InterviewRound(
                        applicationId,
                        nextRoundNo,
                        request.name().trim(),
                        request.interviewerEmail().trim(),
                        request.scheduledAt());
        return RecruitmentMapper.toRoundResponse(interviewRoundRepository.save(round));
    }

    @Override
    public InterviewRoundResponse updateInterviewRound(
            Long applicationId,
            Long roundId,
            UserPrincipal principal,
            UpdateInterviewRoundRequest request) {
        Application app = findApplication(applicationId);
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        verifyHrOwnsCompany(principal, job.companyId());

        InterviewRound round =
                interviewRoundRepository
                        .findByIdAndApplicationId(roundId, applicationId)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy vòng phỏng vấn #" + roundId));

        round.setResult(request.result());
        round.setScore(request.score());
        round.setNote(request.note() != null ? request.note().trim() : null);

        InterviewRound saved = interviewRoundRepository.save(round);
        if (request.result() != InterviewResult.PENDING && interviewScheduleRepository != null) {
            interviewScheduleRepository
                    .findByRoundIdAndStatus(saved.getId(), InterviewScheduleStatus.SCHEDULED)
                    .ifPresent(
                            schedule -> {
                                schedule.setStatus(InterviewScheduleStatus.DONE);
                                interviewScheduleRepository.save(schedule);
                            });
        }
        return toEnrichedRoundResponses(List.of(saved)).getFirst();
    }

    private List<InterviewRoundResponse> toEnrichedRoundResponses(
            List<InterviewRound> roundEntities) {
        if (roundEntities.isEmpty()) {
            return List.of();
        }
        if (interviewSlotRepository == null || interviewScheduleRepository == null) {
            return roundEntities.stream().map(RecruitmentMapper::toRoundResponse).toList();
        }
        List<Long> roundIds = roundEntities.stream().map(InterviewRound::getId).toList();
        List<InterviewSlot> allSlots =
                interviewSlotRepository.findByRoundIdInOrderByStartAtAsc(roundIds);
        Map<Long, List<InterviewSlot>> slotsByRound =
                allSlots.stream().collect(Collectors.groupingBy(InterviewSlot::getRoundId));
        Map<Long, InterviewSlot> slotsById =
                allSlots.stream()
                        .collect(Collectors.toMap(InterviewSlot::getId, Function.identity()));
        Map<Long, List<InterviewSchedule>> schedulesByRound =
                interviewScheduleRepository
                        .findByRoundIdInOrderByCreatedAtDescIdDesc(roundIds)
                        .stream()
                        .collect(Collectors.groupingBy(InterviewSchedule::getRoundId));

        return roundEntities.stream()
                .map(
                        r ->
                                RecruitmentMapper.toRoundResponse(
                                        r,
                                        slotsByRound.getOrDefault(r.getId(), List.of()),
                                        schedulesByRound.getOrDefault(r.getId(), List.of()),
                                        slotsById))
                .toList();
    }

    private Application findApplication(Long applicationId) {
        return applicationRepository
                .findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException(APP_NOT_FOUND));
    }

    private void verifyHrOwnsCompany(UserPrincipal principal, Long companyId) {
        OwnershipGuard.requireCompanyAccess(principal, companyId, APP_NOT_FOUND);
    }

    private ApplicationProcessDetailResponse buildDetailResponse(
            Application app, JobRecruitmentInfoDto job) {
        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        String candidateName = candidate != null ? candidate.fullName() : "";
        String candidateEmail = candidate != null ? candidate.email() : "";
        String companyName = resolveCompanyName(job);

        List<InterviewRound> roundEntities =
                interviewRoundRepository.findByApplicationIdOrderByRoundNoAsc(app.getId());
        List<InterviewRoundResponse> roundResponses = toEnrichedRoundResponses(roundEntities);

        List<ApplicationStatusHistoryResponse> historyResponses =
                historyRepository.findByApplicationIdOrderByCreatedAtAscIdAsc(app.getId()).stream()
                        .map(RecruitmentMapper::toHistoryResponse)
                        .toList();

        Offer offerEntity = offerRepository.findByApplicationId(app.getId()).orElse(null);
        OfferResponse offerResponse = null;
        if (offerEntity != null) {
            OffsetDateTime confirmedAt =
                    employmentRecordRepository
                            .findByApplicationId(app.getId())
                            .map(EmploymentRecord::getConfirmedAt)
                            .orElse(null);
            offerResponse =
                    RecruitmentMapper.toOfferResponse(
                            offerEntity, app, job, candidate, companyName, confirmedAt);
        }

        boolean canSendOffer =
                OfferEligibilityEvaluator.canSendOffer(
                        app.getStatus(), roundEntities, offerEntity != null);
        Set<ApplicationStatus> allowedTransitions =
                ApplicationStatusTransitionMatrix.getAllowedNextStatuses(app.getStatus());

        return new ApplicationProcessDetailResponse(
                app.getId(),
                app.getJobId(),
                job.title(),
                job.companyId(),
                companyName,
                app.getUserId(),
                candidateName,
                candidateEmail,
                app.getCvId(),
                app.getCvSnapshotUrl(),
                app.getCoverLetter(),
                app.getStatus(),
                calculateDeterministicMatchScore(app.getJobId(), app.getUserId()),
                app.getStatus().canWithdraw(),
                canSendOffer,
                allowedTransitions,
                roundResponses,
                historyResponses,
                offerResponse,
                app.getCreatedAt(),
                app.getUpdatedAt());
    }

    private RecruitmentPageResponse<StaffApplicationSummaryResponse> toSummaryPage(
            Page<Application> appsPage, int page, int size) {
        List<StaffApplicationSummaryResponse> items = mapSummaries(appsPage.getContent());
        return new RecruitmentPageResponse<>(
                items, page, size, appsPage.getTotalElements(), appsPage.getTotalPages());
    }

    private List<StaffApplicationSummaryResponse> mapSummaries(List<Application> applications) {
        if (applications.isEmpty()) {
            return List.of();
        }
        Set<Long> jobIds =
                applications.stream().map(Application::getJobId).collect(Collectors.toSet());
        Set<Long> userIds =
                applications.stream().map(Application::getUserId).collect(Collectors.toSet());
        List<Long> appIds = applications.stream().map(Application::getId).toList();

        Map<Long, JobRecruitmentInfoDto> jobs = jobRecruitmentQueryService.getJobsByIds(jobIds);
        Set<Long> companyIds =
                jobs.values().stream()
                        .map(JobRecruitmentInfoDto::companyId)
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet());
        Map<Long, String> companyNames =
                jobRecruitmentQueryService.getCompanyNamesByIds(companyIds);
        Map<Long, UserSummaryDto> users = identityPublicService.getUsersByIds(userIds);

        Map<Long, Integer> roundCounts = new HashMap<>();
        for (InterviewRound round : interviewRoundRepository.findByApplicationIdIn(appIds)) {
            roundCounts.merge(round.getApplicationId(), 1, Integer::sum);
        }
        Set<Long> offeredAppIds =
                offerRepository.findByApplicationIdInOrderByCreatedAtDescIdDesc(appIds).stream()
                        .map(Offer::getApplicationId)
                        .collect(Collectors.toSet());

        return applications.stream()
                .map(
                        app -> {
                            JobRecruitmentInfoDto job = jobs.get(app.getJobId());
                            UserSummaryDto user = users.get(app.getUserId());
                            Long compId = job != null ? job.companyId() : null;
                            String compName =
                                    compId != null && companyNames.containsKey(compId)
                                            ? companyNames.get(compId)
                                            : (job != null ? job.companyName() : "");
                            return new StaffApplicationSummaryResponse(
                                    app.getId(),
                                    app.getJobId(),
                                    job != null ? job.title() : "",
                                    compId,
                                    compName,
                                    app.getUserId(),
                                    user != null ? user.fullName() : "",
                                    user != null ? user.email() : "",
                                    app.getStatus(),
                                    roundCounts.getOrDefault(app.getId(), 0),
                                    calculateDeterministicMatchScore(
                                            app.getJobId(), app.getUserId()),
                                    offeredAppIds.contains(app.getId()),
                                    app.getCreatedAt(),
                                    app.getUpdatedAt());
                        })
                .toList();
    }

    private String resolveCompanyName(JobRecruitmentInfoDto job) {
        if (job == null) {
            return "";
        }
        if (job.companyId() != null) {
            Map<Long, String> names =
                    jobRecruitmentQueryService.getCompanyNamesByIds(List.of(job.companyId()));
            String mapped = names.get(job.companyId());
            if (mapped != null && !mapped.isBlank()) {
                return mapped;
            }
        }
        return job.companyName() != null ? job.companyName() : "";
    }

    private static int calculateDeterministicMatchScore(Long jobId, Long userId) {
        long seed = Math.abs((jobId * 31L + userId * 17L) % 21L);
        return (int) (75 + seed);
    }
}
