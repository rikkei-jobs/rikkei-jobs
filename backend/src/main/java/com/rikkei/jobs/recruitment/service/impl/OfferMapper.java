package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.recruitment.dto.EmploymentRecordResponse;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import java.time.OffsetDateTime;

/**
 * Shared UT-07 response mapper ensuring HR/STAFF ({@link RecruitmentProcessServiceImpl}) and
 * Candidate ({@link OfferServiceImpl}) compute consistent read-time {@link OfferStatus} (including
 * effective {@code EXPIRED} state past {@code responseDeadline} before hourly cron runs).
 */
public final class OfferMapper {

    private OfferMapper() {}

    public static OfferStatus computeEffectiveStatus(Offer offer, OffsetDateTime now) {
        if (offer.getStatus() == OfferStatus.SENT
                && offer.getResponseDeadline() != null
                && now != null
                && !offer.getResponseDeadline().isAfter(now)) {
            return OfferStatus.EXPIRED;
        }
        return offer.getStatus();
    }

    public static OfferResponse toOfferResponse(
            Offer offer,
            Application app,
            JobSummaryDto job,
            UserSummaryDto candidate,
            OffsetDateTime confirmedAt,
            OffsetDateTime now) {
        OfferStatus effectiveStatus = computeEffectiveStatus(offer, now);
        return new OfferResponse(
                offer.getId(),
                offer.getApplicationId(),
                app != null ? app.getJobId() : null,
                job != null && job.title() != null ? job.title() : "",
                job != null ? job.companyId() : null,
                job != null && job.companyName() != null ? job.companyName() : "",
                app != null ? app.getUserId() : null,
                candidate != null && candidate.fullName() != null ? candidate.fullName() : "",
                candidate != null && candidate.email() != null ? candidate.email() : "",
                offer.getPosition(),
                offer.getSalary(),
                offer.getStartDate(),
                offer.getWorkLocation(),
                offer.getNote(),
                offer.getResponseDeadline(),
                effectiveStatus,
                offer.getRespondedAt(),
                offer.getDeclineReason(),
                confirmedAt,
                offer.getCreatedAt(),
                offer.getUpdatedAt());
    }

    public static EmploymentRecordResponse toEmploymentRecordResponse(
            EmploymentRecord record, String companyName) {
        return new EmploymentRecordResponse(
                record.getId(),
                record.getUserId(),
                record.getCompanyId(),
                companyName != null ? companyName : "",
                record.getJobId(),
                record.getApplicationId(),
                record.getPosition(),
                record.getStartDate(),
                record.getConfirmedAt(),
                record.getCreatedAt());
    }
}
