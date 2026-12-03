package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CreateOfferRequest;
import com.rikkei.jobs.recruitment.dto.DeclineOfferRequest;
import com.rikkei.jobs.recruitment.dto.EmploymentRecordResponse;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.ApplicationStatusHistory;
import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.repository.EmploymentRecordRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import com.rikkei.jobs.recruitment.service.OfferService;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service implementing UT-07 Offer lifecycle: HR send offer, candidate accept/decline, hourly
 * expiration, and HR onboarding confirmation.
 */
@Service
@Transactional
public class OfferServiceImpl implements OfferService {

    private static final Logger log = LoggerFactory.getLogger(OfferServiceImpl.class);
    private static final String OFFER_NOT_FOUND = "Không tìm thấy Offer";
    private static final String APP_NOT_FOUND = "Không tìm thấy đơn ứng tuyển";

    private final OfferRepository offerRepository;
    private final ApplicationRepository applicationRepository;
    private final InterviewRoundRepository interviewRoundRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final EmploymentRecordRepository employmentRecordRepository;
    private final JobRecruitmentQueryService jobRecruitmentQueryService;
    private final IdentityPublicService identityPublicService;
    private final RecruitmentMailService recruitmentMailService;
    private final Clock clock;

    public OfferServiceImpl(
            OfferRepository offerRepository,
            ApplicationRepository applicationRepository,
            InterviewRoundRepository interviewRoundRepository,
            ApplicationStatusHistoryRepository historyRepository,
            EmploymentRecordRepository employmentRecordRepository,
            JobRecruitmentQueryService jobRecruitmentQueryService,
            IdentityPublicService identityPublicService,
            RecruitmentMailService recruitmentMailService,
            Clock clock) {
        this.offerRepository = offerRepository;
        this.applicationRepository = applicationRepository;
        this.interviewRoundRepository = interviewRoundRepository;
        this.historyRepository = historyRepository;
        this.employmentRecordRepository = employmentRecordRepository;
        this.jobRecruitmentQueryService = jobRecruitmentQueryService;
        this.identityPublicService = identityPublicService;
        this.recruitmentMailService = recruitmentMailService;
        this.clock = clock;
    }

    @Override
    public OfferResponse sendOffer(
            Long applicationId, UserPrincipal principal, CreateOfferRequest request) {
        Application app =
                applicationRepository
                        .findById(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(APP_NOT_FOUND));
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), APP_NOT_FOUND);

        Offer existing = offerRepository.findByApplicationId(applicationId).orElse(null);
        if (existing != null) {
            throw new ConflictException(
                    "OFFER_ALREADY_EXISTS", "Đơn ứng tuyển này đã có Offer trước đó.");
        }

        List<InterviewRound> rounds =
                interviewRoundRepository.findByApplicationIdOrderByRoundNoAsc(applicationId);
        if (!OfferEligibilityEvaluator.canSendOffer(app.getStatus(), rounds, false)) {
            throw new ConflictException(
                    "OFFER_NOT_ELIGIBLE",
                    "Chỉ được gửi Offer khi đơn đang ở trạng thái INTERVIEW và vòng phỏng vấn cuối"
                            + " cùng đạt PASS.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (!request.responseDeadline().isAfter(now)) {
            throw new ValidationException(
                    "Hạn cuối phản hồi Offer phải ở thời điểm trong tương lai.");
        }

        String note =
                request.note() != null && !request.note().isBlank() ? request.note().trim() : null;
        Offer offer =
                new Offer(
                        applicationId,
                        request.position().trim(),
                        request.salary().trim(),
                        request.startDate(),
                        request.workLocation().trim(),
                        note,
                        request.responseDeadline());
        Offer savedOffer = offerRepository.save(offer);

        ApplicationStatus previousStatus = app.getStatus();
        app.setStatus(ApplicationStatus.OFFER);
        applicationRepository.save(app);
        historyRepository.save(
                new ApplicationStatusHistory(
                        applicationId,
                        previousStatus,
                        ApplicationStatus.OFFER,
                        principal.getId(),
                        "HR gửi Offer vị trí " + savedOffer.getPosition()));

        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        String companyName = resolveCompanyName(job);
        recruitmentMailService.sendOfferSentEmail(
                candidate != null ? candidate.email() : null,
                candidate != null ? candidate.fullName() : null,
                savedOffer.getPosition(),
                companyName,
                savedOffer.getSalary(),
                savedOffer.getStartDate(),
                savedOffer.getWorkLocation(),
                savedOffer.getResponseDeadline());

        return RecruitmentMapper.toOfferResponse(
                savedOffer, app, job, candidate, companyName, null);
    }

    @Override
    public List<OfferResponse> getMyOffers(Long candidateUserId) {
        List<Application> myApps =
                applicationRepository.findByUserIdOrderByCreatedAtDesc(candidateUserId);
        if (myApps.isEmpty()) {
            return List.of();
        }
        Map<Long, Application> appsById =
                myApps.stream().collect(Collectors.toMap(Application::getId, Function.identity()));
        List<Offer> offers =
                offerRepository.findByApplicationIdInOrderByCreatedAtDescIdDesc(appsById.keySet());
        if (offers.isEmpty()) {
            return List.of();
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        for (Offer offer : offers) {
            if (isOverdue(offer, now)) {
                Application app = appsById.get(offer.getApplicationId());
                if (app != null) {
                    markExpired(offer, app, now);
                }
            }
        }

        Set<Long> jobIds = myApps.stream().map(Application::getJobId).collect(Collectors.toSet());
        Map<Long, JobRecruitmentInfoDto> jobs = jobRecruitmentQueryService.getJobsByIds(jobIds);
        Set<Long> companyIds =
                jobs.values().stream()
                        .map(JobRecruitmentInfoDto::companyId)
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet());
        Map<Long, String> companyNames =
                jobRecruitmentQueryService.getCompanyNamesByIds(companyIds);
        Map<Long, OffsetDateTime> confirmedByAppId =
                employmentRecordRepository.findByApplicationIdIn(appsById.keySet()).stream()
                        .filter(
                                rec ->
                                        rec.getConfirmedAt() != null
                                                && rec.getApplicationId() != null)
                        .collect(
                                Collectors.toMap(
                                        EmploymentRecord::getApplicationId,
                                        EmploymentRecord::getConfirmedAt));
        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);

        return offers.stream()
                .map(
                        offer -> {
                            Application app = appsById.get(offer.getApplicationId());
                            JobRecruitmentInfoDto job = jobs.get(app.getJobId());
                            String compName = resolveCompanyName(job, companyNames);
                            return RecruitmentMapper.toOfferResponse(
                                    offer,
                                    app,
                                    job,
                                    candidate,
                                    compName,
                                    confirmedByAppId.get(app.getId()));
                        })
                .toList();
    }

    @Override
    public OfferResponse getMyOfferDetail(Long offerId, Long candidateUserId) {
        Offer offer =
                offerRepository
                        .findById(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        Application app =
                applicationRepository
                        .findById(offer.getApplicationId())
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        OwnershipGuard.requireSelf(candidateUserId, app.getUserId(), OFFER_NOT_FOUND);

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (isOverdue(offer, now)) {
            markExpired(offer, app, now);
        }

        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);
        OffsetDateTime confirmedAt =
                employmentRecordRepository
                        .findByApplicationId(app.getId())
                        .map(EmploymentRecord::getConfirmedAt)
                        .orElse(null);
        return RecruitmentMapper.toOfferResponse(
                offer, app, job, candidate, resolveCompanyName(job), confirmedAt);
    }

    @Override
    @Transactional(noRollbackFor = ConflictException.class)
    public OfferResponse acceptMyOffer(Long offerId, Long candidateUserId) {
        Offer offer =
                offerRepository
                        .findById(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        Application app =
                applicationRepository
                        .findById(offer.getApplicationId())
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        OwnershipGuard.requireSelf(candidateUserId, app.getUserId(), OFFER_NOT_FOUND);

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (isOverdue(offer, now)) {
            markExpired(offer, app, now);
            throw new ConflictException(
                    "OFFER_EXPIRED", "Offer đã quá hạn phản hồi (EXPIRED), không thể nhận việc.");
        }
        if (offer.getStatus() == OfferStatus.EXPIRED) {
            throw new ConflictException(
                    "OFFER_EXPIRED", "Offer đã hết hạn phản hồi (EXPIRED), không thể nhận việc.");
        }
        if (offer.getStatus() != OfferStatus.SENT) {
            throw new ConflictException(
                    "OFFER_ALREADY_RESPONDED",
                    "Offer đã ở trạng thái " + offer.getStatus() + ", không thể thao tác lại.");
        }
        if (app.getStatus() != ApplicationStatus.OFFER) {
            throw new ConflictException(
                    "INVALID_APPLICATION_STATUS", "Đơn ứng tuyển không còn ở trạng thái OFFER.");
        }

        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());

        offer.setStatus(OfferStatus.ACCEPTED);
        offer.setRespondedAt(now);
        Offer savedOffer = offerRepository.save(offer);

        app.setStatus(ApplicationStatus.HIRED);
        applicationRepository.save(app);
        historyRepository.save(
                new ApplicationStatusHistory(
                        app.getId(),
                        ApplicationStatus.OFFER,
                        ApplicationStatus.HIRED,
                        candidateUserId,
                        "Ứng viên xác nhận nhận Offer"));

        Long companyId = job.companyId() != null ? job.companyId() : 0L;
        employmentRecordRepository
                .findByApplicationId(app.getId())
                .orElseGet(
                        () ->
                                employmentRecordRepository.save(
                                        new EmploymentRecord(
                                                candidateUserId,
                                                companyId,
                                                app.getJobId(),
                                                app.getId(),
                                                savedOffer.getPosition(),
                                                savedOffer.getStartDate())));

        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);
        return RecruitmentMapper.toOfferResponse(
                savedOffer, app, job, candidate, resolveCompanyName(job), null);
    }

    @Override
    @Transactional(noRollbackFor = ConflictException.class)
    public OfferResponse declineMyOffer(
            Long offerId, Long candidateUserId, DeclineOfferRequest request) {
        Offer offer =
                offerRepository
                        .findById(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        Application app =
                applicationRepository
                        .findById(offer.getApplicationId())
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        OwnershipGuard.requireSelf(candidateUserId, app.getUserId(), OFFER_NOT_FOUND);

        String trimmedReason = request.reason() != null ? request.reason().trim() : "";
        if (trimmedReason.isEmpty()) {
            throw new ValidationException("Lý do từ chối Offer không được để trống.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (isOverdue(offer, now)) {
            markExpired(offer, app, now);
            throw new ConflictException(
                    "OFFER_EXPIRED", "Offer đã quá hạn phản hồi (EXPIRED), không thể từ chối.");
        }
        if (offer.getStatus() == OfferStatus.EXPIRED) {
            throw new ConflictException(
                    "OFFER_EXPIRED", "Offer đã hết hạn phản hồi (EXPIRED), không thể từ chối.");
        }
        if (offer.getStatus() != OfferStatus.SENT) {
            throw new ConflictException(
                    "OFFER_ALREADY_RESPONDED",
                    "Offer đã ở trạng thái " + offer.getStatus() + ", không thể thao tác lại.");
        }

        offer.setStatus(OfferStatus.DECLINED);
        offer.setRespondedAt(now);
        offer.setDeclineReason(trimmedReason);
        Offer savedOffer = offerRepository.save(offer);

        app.setStatus(ApplicationStatus.REJECTED);
        applicationRepository.save(app);
        historyRepository.save(
                new ApplicationStatusHistory(
                        app.getId(),
                        ApplicationStatus.OFFER,
                        ApplicationStatus.REJECTED,
                        candidateUserId,
                        "Ứng viên từ chối Offer: " + trimmedReason));

        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);
        return RecruitmentMapper.toOfferResponse(
                savedOffer, app, job, candidate, resolveCompanyName(job), null);
    }

    @Override
    public OfferResponse confirmOnboard(Long applicationId, UserPrincipal principal) {
        Application app =
                applicationRepository
                        .findById(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(APP_NOT_FOUND));
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), APP_NOT_FOUND);

        Offer offer =
                offerRepository
                        .findByApplicationId(applicationId)
                        .orElseThrow(
                                () ->
                                        new ConflictException(
                                                "OFFER_NOT_FOUND",
                                                "Đơn ứng tuyển này chưa có Offer."));
        if (offer.getStatus() != OfferStatus.ACCEPTED
                || app.getStatus() != ApplicationStatus.HIRED) {
            throw new ConflictException(
                    "ONBOARD_NOT_ELIGIBLE",
                    "Chỉ có thể xác nhận đi làm sau khi ứng viên đã chấp nhận Offer (HIRED).");
        }

        EmploymentRecord record =
                employmentRecordRepository
                        .findByApplicationId(applicationId)
                        .orElseGet(
                                () ->
                                        new EmploymentRecord(
                                                app.getUserId(),
                                                job.companyId() != null ? job.companyId() : 0L,
                                                app.getJobId(),
                                                applicationId,
                                                offer.getPosition(),
                                                offer.getStartDate()));

        if (record.getConfirmedAt() == null) {
            record.setConfirmedAt(OffsetDateTime.now(clock));
            record = employmentRecordRepository.save(record);
        }

        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        return RecruitmentMapper.toOfferResponse(
                offer, app, job, candidate, resolveCompanyName(job), record.getConfirmedAt());
    }

    @Override
    @Transactional(readOnly = true)
    public List<EmploymentRecordResponse> getMyEmploymentRecords(Long candidateUserId) {
        List<EmploymentRecord> records =
                employmentRecordRepository.findByUserIdOrderByStartDateDescCreatedAtDesc(
                        candidateUserId);
        if (records.isEmpty()) {
            return List.of();
        }
        Set<Long> jobIds =
                records.stream().map(EmploymentRecord::getJobId).collect(Collectors.toSet());
        Set<Long> companyIds =
                records.stream()
                        .map(EmploymentRecord::getCompanyId)
                        .filter(id -> id != null && id > 0)
                        .collect(Collectors.toSet());
        Map<Long, JobRecruitmentInfoDto> jobs = jobRecruitmentQueryService.getJobsByIds(jobIds);
        Map<Long, String> companyNames =
                jobRecruitmentQueryService.getCompanyNamesByIds(companyIds);

        return records.stream()
                .map(
                        rec -> {
                            String compName = companyNames.get(rec.getCompanyId());
                            if (compName == null || compName.isBlank()) {
                                JobRecruitmentInfoDto job = jobs.get(rec.getJobId());
                                compName = job != null ? job.companyName() : "";
                            }
                            return RecruitmentMapper.toEmploymentRecordResponse(rec, compName);
                        })
                .toList();
    }

    @Override
    public int expireOverdueOffers() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        List<Offer> overdue =
                offerRepository.findByStatusAndResponseDeadlineBefore(OfferStatus.SENT, now);
        if (overdue.isEmpty()) {
            return 0;
        }
        int expiredCount = 0;
        for (Offer offer : overdue) {
            Application app = applicationRepository.findById(offer.getApplicationId()).orElse(null);
            if (app != null) {
                markExpired(offer, app, now);
                expiredCount++;
            }
        }
        if (expiredCount > 0) {
            log.info("Expired {} overdue offer(s) at {}", expiredCount, now);
        }
        return expiredCount;
    }

    private boolean isOverdue(Offer offer, OffsetDateTime now) {
        return offer.getStatus() == OfferStatus.SENT && !offer.getResponseDeadline().isAfter(now);
    }

    private void markExpired(Offer offer, Application app, OffsetDateTime now) {
        offer.setStatus(OfferStatus.EXPIRED);
        offer.setUpdatedAt(now);
        offerRepository.save(offer);

        if (app.getStatus() == ApplicationStatus.OFFER) {
            app.setStatus(ApplicationStatus.REJECTED);
            applicationRepository.save(app);
            historyRepository.save(
                    new ApplicationStatusHistory(
                            app.getId(),
                            ApplicationStatus.OFFER,
                            ApplicationStatus.REJECTED,
                            0L,
                            "Offer quá hạn phản hồi (EXPIRED)"));
        }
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

    private static String resolveCompanyName(
            JobRecruitmentInfoDto job, Map<Long, String> companyNames) {
        if (job == null) {
            return "";
        }
        if (job.companyId() != null) {
            String mapped = companyNames.get(job.companyId());
            if (mapped != null && !mapped.isBlank()) {
                return mapped;
            }
        }
        return job.companyName() != null ? job.companyName() : "";
    }
}
