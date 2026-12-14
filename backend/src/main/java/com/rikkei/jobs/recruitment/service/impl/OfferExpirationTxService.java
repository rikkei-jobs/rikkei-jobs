package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.ApplicationStatusHistory;
import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Isolated per-offer expiration transaction service using {@link Propagation#REQUIRES_NEW} and
 * canonical {@code Application -> Offer} lock ordering to avoid AB-BA deadlocks and Spring proxy
 * self-invocation pitfalls.
 */
@Service
public class OfferExpirationTxService {

    private final ApplicationRepository applicationRepository;
    private final OfferRepository offerRepository;
    private final ApplicationStatusHistoryRepository historyRepository;

    public OfferExpirationTxService(
            ApplicationRepository applicationRepository,
            OfferRepository offerRepository,
            ApplicationStatusHistoryRepository historyRepository) {
        this.applicationRepository = applicationRepository;
        this.offerRepository = offerRepository;
        this.historyRepository = historyRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, rollbackFor = Exception.class)
    public boolean expireSingleOffer(Long offerId, Long applicationId, OffsetDateTime now) {
        if (offerId == null || applicationId == null || now == null) {
            return false;
        }
        Application app = applicationRepository.findByIdForUpdate(applicationId).orElse(null);
        if (app == null) {
            return false;
        }
        Offer offer = offerRepository.findByIdForUpdate(offerId).orElse(null);
        if (offer == null || !applicationId.equals(offer.getApplicationId())) {
            return false;
        }
        if (offer.getStatus() != OfferStatus.SENT
                || offer.getResponseDeadline() == null
                || offer.getResponseDeadline().isAfter(now)) {
            return false;
        }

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
        return true;
    }
}
