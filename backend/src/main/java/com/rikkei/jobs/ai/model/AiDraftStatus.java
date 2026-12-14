package com.rikkei.jobs.ai.model;

/** Lifecycle of one AI proposal: it only reaches the CV through an explicit accept. */
public enum AiDraftStatus {
    DRAFT,
    ACCEPTED,
    DISCARDED
}
