package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewResult;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import java.util.Comparator;
import java.util.List;

/** Shared evaluator for UT-07 offer eligibility based on UT-02 interview state. */
final class OfferEligibilityEvaluator {

    private OfferEligibilityEvaluator() {}

    static boolean canSendOffer(
            ApplicationStatus status, List<InterviewRound> rounds, boolean hasExistingOffer) {
        if (hasExistingOffer || status != ApplicationStatus.INTERVIEW) {
            return false;
        }
        if (rounds == null || rounds.isEmpty()) {
            return false;
        }
        boolean hasPending =
                rounds.stream().anyMatch(r -> r.getResult() == InterviewResult.PENDING);
        if (hasPending) {
            return false;
        }
        InterviewRound lastRound =
                rounds.stream()
                        .max(Comparator.comparingInt(InterviewRound::getRoundNo))
                        .orElse(null);
        return lastRound != null && lastRound.getResult() == InterviewResult.PASS;
    }
}
