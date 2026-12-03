package com.rikkei.jobs.recruitment.model;

/** Lifecycle states of a job application across UT-01, UT-02, and UT-07. */
public enum ApplicationStatus {
    SUBMITTED,
    SCREENING,
    INTERVIEW,
    OFFER,
    HIRED,
    REJECTED,
    WITHDRAWN;

    public boolean isOpen() {
        return this == SUBMITTED || this == SCREENING || this == INTERVIEW || this == OFFER;
    }

    public boolean canWithdraw() {
        return this == SUBMITTED || this == SCREENING || this == INTERVIEW;
    }

    public boolean isTerminal() {
        return this == HIRED || this == REJECTED || this == WITHDRAWN;
    }
}
