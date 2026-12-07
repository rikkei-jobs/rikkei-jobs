package com.rikkei.jobs.recruitment.repository;

import java.time.Instant;

/** Native projection loading all Kanban cards + next upcoming interview in 1 SQL query (UT-04). */
public interface BoardApplicationProjection {

    Long getApplicationId();

    Long getCandidateUserId();

    String getStatus();

    Instant getAppliedAt();

    Instant getNextInterviewAt();
}
