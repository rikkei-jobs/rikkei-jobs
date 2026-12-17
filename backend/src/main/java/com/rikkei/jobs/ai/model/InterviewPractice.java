package com.rikkei.jobs.ai.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * One AI-03 interview practice session owned by a candidate. {@code userId} and {@code jobId} are
 * scalar cross-module references (Rule 14: no cross-module physical FK).
 */
@Entity
@Table(name = "interview_practices")
public class InterviewPractice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "job_id", nullable = false)
    private Long jobId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PracticeStatus status = PracticeStatus.IN_PROGRESS;

    @Column(name = "overall_score", precision = 5, scale = 2)
    private BigDecimal overallScore;

    @Column(columnDefinition = "TEXT")
    private String summary;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    protected InterviewPractice() {}

    public InterviewPractice(Long userId, Long jobId, OffsetDateTime createdAt) {
        this.userId = userId;
        this.jobId = jobId;
        this.status = PracticeStatus.IN_PROGRESS;
        this.createdAt = createdAt;
    }

    /**
     * Completes the practice with its average score and deterministic strengths/weaknesses summary.
     */
    public void complete(BigDecimal score, String summary) {
        this.status = PracticeStatus.DONE;
        this.overallScore = score;
        this.summary = summary;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getJobId() {
        return jobId;
    }

    public PracticeStatus getStatus() {
        return status;
    }

    public BigDecimal getOverallScore() {
        return overallScore;
    }

    public String getSummary() {
        return summary;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
