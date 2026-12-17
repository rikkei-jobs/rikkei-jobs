package com.rikkei.jobs.recruitment.model;

/** Lifecycle states of an employment job offer (UT-07). */
public enum OfferStatus {
    SENT,
    ACCEPTED,
    DECLINED,
    EXPIRED;

    public boolean isTerminal() {
        return this == ACCEPTED || this == DECLINED || this == EXPIRED;
    }
}
