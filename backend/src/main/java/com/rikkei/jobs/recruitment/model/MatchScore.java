package com.rikkei.jobs.recruitment.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Cached DN-06 candidate-to-job verified skill match score. Table: {@code match_scores}. */
@Entity
@Table(name = "match_scores")
@IdClass(MatchScoreId.class)
public class MatchScore {

    @Id
    @Column(name = "job_id", nullable = false)
    private Long jobId;

    @Id
    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false)
    private int score;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String detail;

    @Column(nullable = false)
    private boolean stale;

    @Column(name = "computed_at", nullable = false)
    private OffsetDateTime computedAt;

    protected MatchScore() {}

    public Long getJobId() {
        return jobId;
    }

    public Long getUserId() {
        return userId;
    }

    public int getScore() {
        return score;
    }

    public String getDetail() {
        return detail;
    }

    public boolean isStale() {
        return stale;
    }

    public OffsetDateTime getComputedAt() {
        return computedAt;
    }
}
