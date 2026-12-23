package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

/**
 * NT-12: a candidate report that one of their evidences holds wrong data. Table: data_reports.
 * {@code userId} / {@code evidenceId} / {@code resolvedBy} are plain scalar references (no
 * cross-module foreign keys, Rule 14).
 */
@Entity
@Table(name = "data_reports")
public class DataReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "evidence_id", nullable = false)
    private Long evidenceId;

    @Column(nullable = false)
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DataReportStatus status;

    @Column private String resolution;

    @Column(name = "resolved_by")
    private Long resolvedBy;

    @Column(name = "resolved_at")
    private OffsetDateTime resolvedAt;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected DataReport() {}

    public DataReport(Long userId, Long evidenceId, String content, OffsetDateTime createdAt) {
        this.userId = userId;
        this.evidenceId = evidenceId;
        this.content = content;
        this.status = DataReportStatus.OPEN;
        this.createdAt = createdAt;
    }

    public void resolve(
            DataReportStatus newStatus,
            String resolution,
            Long resolvedBy,
            OffsetDateTime resolvedAt) {
        this.status = newStatus;
        this.resolution = resolution;
        this.resolvedBy = resolvedBy;
        this.resolvedAt = resolvedAt;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getEvidenceId() {
        return evidenceId;
    }

    public String getContent() {
        return content;
    }

    public DataReportStatus getStatus() {
        return status;
    }

    public String getResolution() {
        return resolution;
    }

    public Long getResolvedBy() {
        return resolvedBy;
    }

    public OffsetDateTime getResolvedAt() {
        return resolvedAt;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
