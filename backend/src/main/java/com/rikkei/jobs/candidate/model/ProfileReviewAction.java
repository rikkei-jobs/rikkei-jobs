package com.rikkei.jobs.candidate.model;

/** One recorded visibility transition. Mirrors the {@code profile_reviews.action} column. */
public enum ProfileReviewAction {
    SUBMIT,
    APPROVE,
    REJECT,
    WITHDRAW
}
