package com.rikkei.jobs.recruitment.scheduler;

import com.rikkei.jobs.recruitment.service.OfferService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Hourly scheduled job that expires overdue SENT offers and rejects their applications (UT-07). */
@Component
public class OfferExpirationScheduler {

    private final OfferService offerService;

    public OfferExpirationScheduler(OfferService offerService) {
        this.offerService = offerService;
    }

    @Scheduled(cron = "0 0 * * * *")
    public void expireOverdueOffersHourly() {
        offerService.expireOverdueOffers();
    }
}
