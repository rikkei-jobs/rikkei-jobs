package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.recruitment.dto.ApplicationStatusHistoryResponse;
import com.rikkei.jobs.recruitment.dto.EmploymentRecordResponse;
import com.rikkei.jobs.recruitment.dto.InterviewRoundResponse;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatusHistory;
import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.Offer;
import java.time.OffsetDateTime;

/** Package-private mapper keeping entity-to-DTO conversions centralized across services. */
final class RecruitmentMapper {

    private RecruitmentMapper() {}

    static InterviewRoundResponse toRoundResponse(InterviewRound round) {
        return new InterviewRoundResponse(
                round.getId(),
                round.getApplicationId(),
                round.getRoundNo(),
                round.getName(),
                round.getInterviewerEmail(),
                round.getScheduledAt(),
                round.getResult(),
                round.getScore(),
                round.getNote(),
                round.getCreatedAt(),
                round.getUpdatedAt());
    }

    static ApplicationStatusHistoryResponse toHistoryResponse(ApplicationStatusHistory history) {
        return new ApplicationStatusHistoryResponse(
                history.getId(),
                history.getFromStatus(),
                history.getToStatus(),
                history.getActorId(),
                history.getNote(),
                history.getCreatedAt());
    }

    static OfferResponse toOfferResponse(
            Offer offer,
            Application application,
            JobRecruitmentInfoDto job,
            UserSummaryDto candidate,
            String resolvedCompanyName,
            OffsetDateTime confirmedAt) {
        String jobTitle = job != null ? job.title() : "";
        Long companyId = job != null ? job.companyId() : null;
        String companyName =
                resolvedCompanyName != null && !resolvedCompanyName.isBlank()
                        ? resolvedCompanyName
                        : (job != null ? job.companyName() : "");
        String candidateName = candidate != null ? candidate.fullName() : "";
        String candidateEmail = candidate != null ? candidate.email() : "";
        return new OfferResponse(
                offer.getId(),
                offer.getApplicationId(),
                application.getJobId(),
                jobTitle,
                companyId,
                companyName,
                application.getUserId(),
                candidateName,
                candidateEmail,
                offer.getPosition(),
                offer.getSalary(),
                offer.getStartDate(),
                offer.getWorkLocation(),
                offer.getNote(),
                offer.getResponseDeadline(),
                offer.getStatus(),
                offer.getRespondedAt(),
                offer.getDeclineReason(),
                confirmedAt,
                offer.getCreatedAt(),
                offer.getUpdatedAt());
    }

    static EmploymentRecordResponse toEmploymentRecordResponse(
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
