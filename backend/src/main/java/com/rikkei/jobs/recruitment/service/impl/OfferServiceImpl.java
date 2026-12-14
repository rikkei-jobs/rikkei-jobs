package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CreateOfferRequest;
import com.rikkei.jobs.recruitment.dto.DeclineOfferRequest;
import com.rikkei.jobs.recruitment.dto.EmploymentRecordResponse;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.integration.OfferSentNotificationEvent;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.ApplicationStatusHistory;
import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.repository.EmploymentRecordRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository.OverdueOfferRef;
import com.rikkei.jobs.recruitment.service.OfferService;
import com.rikkei.jobs.recruitment.service.RecruitmentProcessService;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service implementing UT-07 Offer lifecycle: HR send offer, candidate accept/decline with
 * canonical AB-BA lock order ({@code Application -> Offer}), hourly expiration delegation, and HR
 * onboarding confirmation.
 */
@Service
@Transactional(readOnly = true)
public class OfferServiceImpl implements OfferService {

    private static final Logger log = LoggerFactory.getLogger(OfferServiceImpl.class);
    private static final String OFFER_NOT_FOUND = "Không tìm thấy Offer.";
    private static final String APP_NOT_FOUND = "Không tìm thấy đơn ứng tuyển.";

    private final OfferRepository offerRepository;
    private final ApplicationRepository applicationRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final EmploymentRecordRepository employmentRecordRepository;
    private final JobVerificationClient jobVerificationClient;
    private final IdentityPublicService identityPublicService;
    private final RecruitmentProcessService recruitmentProcessService;
    private final OfferExpirationTxService offerExpirationTxService;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    public OfferServiceImpl(
            OfferRepository offerRepository,
            ApplicationRepository applicationRepository,
            ApplicationStatusHistoryRepository historyRepository,
            EmploymentRecordRepository employmentRecordRepository,
            JobVerificationClient jobVerificationClient,
            IdentityPublicService identityPublicService,
            RecruitmentProcessService recruitmentProcessService,
            OfferExpirationTxService offerExpirationTxService,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.offerRepository = offerRepository;
        this.applicationRepository = applicationRepository;
        this.historyRepository = historyRepository;
        this.employmentRecordRepository = employmentRecordRepository;
        this.jobVerificationClient = jobVerificationClient;
        this.identityPublicService = identityPublicService;
        this.recruitmentProcessService = recruitmentProcessService;
        this.offerExpirationTxService = offerExpirationTxService;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public OfferResponse sendOffer(
            Long applicationId, UserPrincipal principal, CreateOfferRequest request) {
        validatePositiveId(applicationId, APP_NOT_FOUND);
        Application app =
                applicationRepository
                        .findByIdForUpdate(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(APP_NOT_FOUND));
        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        requireHrCompanyAccess(principal, job.companyId());

        if (offerRepository.findByApplicationId(applicationId).isPresent()) {
            throw new ConflictException(
                    "OFFER_ALREADY_EXISTS", "Đơn ứng tuyển này đã có Offer trước đó.");
        }

        if (!recruitmentProcessService.isOfferAllowed(applicationId)) {
            throw new ConflictException(
                    "OFFER_NOT_ELIGIBLE",
                    "Chỉ được gửi Offer khi đơn đang ở trạng thái INTERVIEW và vòng phỏng vấn cuối cùng đạt PASS.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (request == null
                || request.responseDeadline() == null
                || !request.responseDeadline().isAfter(now)) {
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
                        request.responseDeadline(),
                        now,
                        now);
        Offer savedOffer = offerRepository.saveAndFlush(offer);

        ApplicationStatus previousStatus = app.getStatus();
        app.setStatus(ApplicationStatus.OFFER);
        app.setUpdatedAt(now);
        applicationRepository.saveAndFlush(app);
        historyRepository.save(
                new ApplicationStatusHistory(
                        applicationId,
                        previousStatus,
                        ApplicationStatus.OFFER,
                        principal.getId(),
                        "HR gửi Offer vị trí " + savedOffer.getPosition(),
                        now));

        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        eventPublisher.publishEvent(
                new OfferSentNotificationEvent(
                        savedOffer.getId(),
                        applicationId,
                        app.getUserId(),
                        candidate != null ? candidate.email() : null,
                        candidate != null ? candidate.fullName() : null,
                        savedOffer.getPosition(),
                        job.companyName(),
                        savedOffer.getSalary(),
                        savedOffer.getStartDate(),
                        savedOffer.getWorkLocation(),
                        savedOffer.getResponseDeadline()));

        return OfferMapper.toOfferResponse(savedOffer, app, job, candidate, null, now);
    }

    @Override
    public List<OfferResponse> getMyOffers(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return List.of();
        }
        List<Application> myApps =
                applicationRepository.findByUserIdOrderByCreatedAtDescIdDesc(candidateUserId);
        if (myApps.isEmpty()) {
            return List.of();
        }
        Map<Long, Application> appsById =
                myApps.stream().collect(Collectors.toMap(app -> app.getId(), Function.identity()));
        List<Offer> offers =
                offerRepository.findByApplicationIdInOrderByCreatedAtDescIdDesc(appsById.keySet());
        if (offers.isEmpty()) {
            return List.of();
        }

        Set<Long> jobIds = myApps.stream().map(app -> app.getJobId()).collect(Collectors.toSet());
        Map<Long, JobSummaryDto> jobsById = jobVerificationClient.getJobSummaries(jobIds);
        Map<Long, OffsetDateTime> confirmedByAppId =
                employmentRecordRepository.findByApplicationIdIn(appsById.keySet()).stream()
                        .filter(
                                rec ->
                                        rec.getConfirmedAt() != null
                                                && rec.getApplicationId() != null)
                        .collect(
                                Collectors.toMap(
                                        rec -> rec.getApplicationId(),
                                        rec -> rec.getConfirmedAt(),
                                        (first, second) -> first));
        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);
        OffsetDateTime now = OffsetDateTime.now(clock);

        return offers.stream()
                .map(
                        offer -> {
                            Application app = appsById.get(offer.getApplicationId());
                            JobSummaryDto job = app != null ? jobsById.get(app.getJobId()) : null;
                            return OfferMapper.toOfferResponse(
                                    offer,
                                    app,
                                    job,
                                    candidate,
                                    app != null ? confirmedByAppId.get(app.getId()) : null,
                                    now);
                        })
                .toList();
    }

    @Override
    public OfferResponse getMyOfferDetail(Long offerId, Long candidateUserId) {
        validatePositiveId(offerId, OFFER_NOT_FOUND);
        Offer offer =
                offerRepository
                        .findById(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        Application app =
                applicationRepository
                        .findById(offer.getApplicationId())
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        OwnershipGuard.requireSelf(candidateUserId, app.getUserId(), OFFER_NOT_FOUND);

        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);
        OffsetDateTime confirmedAt =
                employmentRecordRepository
                        .findByApplicationId(app.getId())
                        .map(rec -> rec.getConfirmedAt())
                        .orElse(null);
        return OfferMapper.toOfferResponse(
                offer, app, job, candidate, confirmedAt, OffsetDateTime.now(clock));
    }

    @Override
    @Transactional(noRollbackFor = ConflictException.class, rollbackFor = Exception.class)
    public OfferResponse acceptMyOffer(Long offerId, Long candidateUserId) {
        validatePositiveId(offerId, OFFER_NOT_FOUND);
        Long applicationId =
                offerRepository
                        .findApplicationIdById(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));

        // Canonical AB-BA lock order: always acquire Application lock before Offer lock.
        Application app =
                applicationRepository
                        .findByIdForUpdate(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        Offer offer =
                offerRepository
                        .findByIdForUpdate(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        if (!applicationId.equals(offer.getApplicationId())) {
            throw new ResourceNotFoundException(OFFER_NOT_FOUND);
        }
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

        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());

        offer.setStatus(OfferStatus.ACCEPTED);
        offer.setRespondedAt(now);
        offer.setUpdatedAt(now);
        Offer savedOffer = offerRepository.saveAndFlush(offer);

        app.setStatus(ApplicationStatus.HIRED);
        app.setUpdatedAt(now);
        applicationRepository.saveAndFlush(app);
        historyRepository.save(
                new ApplicationStatusHistory(
                        app.getId(),
                        ApplicationStatus.OFFER,
                        ApplicationStatus.HIRED,
                        candidateUserId,
                        "Ứng viên xác nhận nhận Offer",
                        now));

        Long companyId = job.companyId() != null ? job.companyId() : 0L;
        employmentRecordRepository
                .findByApplicationId(app.getId())
                .orElseGet(
                        () ->
                                employmentRecordRepository.saveAndFlush(
                                        new EmploymentRecord(
                                                candidateUserId,
                                                companyId,
                                                app.getJobId(),
                                                app.getId(),
                                                savedOffer.getPosition(),
                                                savedOffer.getStartDate(),
                                                now,
                                                now)));

        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);
        return OfferMapper.toOfferResponse(savedOffer, app, job, candidate, null, now);
    }

    @Override
    @Transactional(noRollbackFor = ConflictException.class, rollbackFor = Exception.class)
    public OfferResponse declineMyOffer(
            Long offerId, Long candidateUserId, DeclineOfferRequest request) {
        validatePositiveId(offerId, OFFER_NOT_FOUND);
        Long applicationId =
                offerRepository
                        .findApplicationIdById(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));

        // Canonical AB-BA lock order: always acquire Application lock before Offer lock.
        Application app =
                applicationRepository
                        .findByIdForUpdate(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        Offer offer =
                offerRepository
                        .findByIdForUpdate(offerId)
                        .orElseThrow(() -> new ResourceNotFoundException(OFFER_NOT_FOUND));
        if (!applicationId.equals(offer.getApplicationId())) {
            throw new ResourceNotFoundException(OFFER_NOT_FOUND);
        }
        OwnershipGuard.requireSelf(candidateUserId, app.getUserId(), OFFER_NOT_FOUND);

        String trimmedReason =
                request != null && request.reason() != null ? request.reason().trim() : "";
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
        if (app.getStatus() != ApplicationStatus.OFFER) {
            throw new ConflictException(
                    "INVALID_APPLICATION_STATUS", "Đơn ứng tuyển không còn ở trạng thái OFFER.");
        }

        offer.setStatus(OfferStatus.DECLINED);
        offer.setRespondedAt(now);
        offer.setDeclineReason(trimmedReason);
        offer.setUpdatedAt(now);
        Offer savedOffer = offerRepository.saveAndFlush(offer);

        app.setStatus(ApplicationStatus.REJECTED);
        app.setUpdatedAt(now);
        applicationRepository.saveAndFlush(app);
        historyRepository.save(
                new ApplicationStatusHistory(
                        app.getId(),
                        ApplicationStatus.OFFER,
                        ApplicationStatus.REJECTED,
                        candidateUserId,
                        "Ứng viên từ chối Offer: " + trimmedReason,
                        now));

        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        UserSummaryDto candidate = identityPublicService.getUserById(candidateUserId);
        return OfferMapper.toOfferResponse(savedOffer, app, job, candidate, null, now);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public OfferResponse confirmOnboard(Long applicationId, UserPrincipal principal) {
        validatePositiveId(applicationId, APP_NOT_FOUND);
        Application app =
                applicationRepository
                        .findByIdForUpdate(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(APP_NOT_FOUND));
        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        requireHrCompanyAccess(principal, job.companyId());

        Offer offer =
                offerRepository
                        .findByApplicationIdForUpdate(applicationId)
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

        OffsetDateTime now = OffsetDateTime.now(clock);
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
                                                offer.getStartDate(),
                                                now,
                                                now));

        if (record.getConfirmedAt() == null) {
            record.setConfirmedAt(now);
            record.setUpdatedAt(now);
            record = employmentRecordRepository.saveAndFlush(record);
        }

        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        return OfferMapper.toOfferResponse(
                offer, app, job, candidate, record.getConfirmedAt(), now);
    }

    @Override
    public List<EmploymentRecordResponse> getMyEmploymentRecords(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return List.of();
        }
        List<EmploymentRecord> records =
                employmentRecordRepository.findByUserIdOrderByStartDateDescCreatedAtDesc(
                        candidateUserId);
        if (records.isEmpty()) {
            return List.of();
        }
        Set<Long> jobIds = records.stream().map(rec -> rec.getJobId()).collect(Collectors.toSet());
        Map<Long, JobSummaryDto> jobsById = jobVerificationClient.getJobSummaries(jobIds);

        return records.stream()
                .map(
                        rec -> {
                            JobSummaryDto job = jobsById.get(rec.getJobId());
                            String compName = job != null ? job.companyName() : "";
                            return OfferMapper.toEmploymentRecordResponse(rec, compName);
                        })
                .toList();
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public int expireOverdueOffers() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        List<OverdueOfferRef> overdue = offerRepository.findOverdueOfferIds(OfferStatus.SENT, now);
        if (overdue.isEmpty()) {
            return 0;
        }
        int expiredCount = 0;
        for (OverdueOfferRef ref : overdue) {
            try {
                if (offerExpirationTxService.expireSingleOffer(
                        ref.getId(), ref.getApplicationId(), now)) {
                    expiredCount++;
                }
            } catch (RuntimeException ex) {
                log.warn(
                        "Failed to expire overdue offerId={} applicationId={} cause={}",
                        ref.getId(),
                        ref.getApplicationId(),
                        ex.getClass().getSimpleName());
            }
        }
        if (expiredCount > 0) {
            log.info("Expired {} overdue offer(s) at {}", expiredCount, now);
        }
        return expiredCount;
    }

    private static void validatePositiveId(Long id, String notFoundMessage) {
        if (id == null || id <= 0) {
            throw new ResourceNotFoundException(notFoundMessage);
        }
    }

    private static void requireHrCompanyAccess(UserPrincipal principal, Long targetCompanyId) {
        if (principal == null || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_HR)) {
            throw new ResourceNotFoundException(APP_NOT_FOUND);
        }
        OwnershipGuard.requireCompanyAccess(principal, targetCompanyId, APP_NOT_FOUND);
    }

    private static boolean isOverdue(Offer offer, OffsetDateTime now) {
        return offer.getStatus() == OfferStatus.SENT
                && offer.getResponseDeadline() != null
                && !offer.getResponseDeadline().isAfter(now);
    }

    private void markExpired(Offer offer, Application app, OffsetDateTime now) {
        offer.setStatus(OfferStatus.EXPIRED);
        offer.setUpdatedAt(now);
        offerRepository.saveAndFlush(offer);

        if (app.getStatus() == ApplicationStatus.OFFER) {
            app.setStatus(ApplicationStatus.REJECTED);
            app.setUpdatedAt(now);
            applicationRepository.saveAndFlush(app);
            historyRepository.save(
                    new ApplicationStatusHistory(
                            app.getId(),
                            ApplicationStatus.OFFER,
                            ApplicationStatus.REJECTED,
                            0L,
                            "Offer quá hạn phản hồi (EXPIRED)",
                            now));
        }
    }
}
