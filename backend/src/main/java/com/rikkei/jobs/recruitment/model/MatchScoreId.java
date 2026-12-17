package com.rikkei.jobs.recruitment.model;

import java.io.Serializable;
import java.util.Objects;

/** Composite primary key {@code (job_id, user_id)} of {@code match_scores}. */
public class MatchScoreId implements Serializable {

    private static final long serialVersionUID = 1L;

    private Long jobId;
    private Long userId;

    public MatchScoreId() {}

    public MatchScoreId(Long jobId, Long userId) {
        this.jobId = jobId;
        this.userId = userId;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof MatchScoreId that)) {
            return false;
        }
        return Objects.equals(jobId, that.jobId) && Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(jobId, userId);
    }
}
