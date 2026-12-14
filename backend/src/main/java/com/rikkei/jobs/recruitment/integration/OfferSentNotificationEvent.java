package com.rikkei.jobs.recruitment.integration;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * Domain event published when HR sends an Offer in UT-07 so email delivery occurs strictly after
 * transaction commit via {@link OfferNotificationListener}.
 */
public record OfferSentNotificationEvent(
        Long offerId,
        Long applicationId,
        Long candidateUserId,
        String candidateEmail,
        String candidateName,
        String position,
        String companyName,
        String salary,
        LocalDate startDate,
        String workLocation,
        OffsetDateTime responseDeadline) {}
