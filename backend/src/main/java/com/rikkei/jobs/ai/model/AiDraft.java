package com.rikkei.jobs.ai.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * One AI-written CV proposal. Table: ai_drafts (owned by the ai module). The CV itself is never
 * modified here: only {@code ACCEPTED} drafts are applied, by the candidate module through its
 * public seam. {@code input_snapshot} keeps exactly the facts that were sent to the model so the
 * fabrication warnings stay auditable.
 */
@Entity
@Table(name = "ai_drafts")
public class AiDraft {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "cv_id", nullable = false)
    private Long cvId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AiDraftSection section;

    @Column(name = "project_id")
    private Long projectId;

    @Column(name = "target_job_id")
    private Long targetJobId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "input_snapshot", nullable = false, columnDefinition = "jsonb")
    private String inputSnapshot;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String output;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String warnings;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AiDraftStatus status = AiDraftStatus.DRAFT;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected AiDraft() {}

    public AiDraft(
            Long userId,
            Long cvId,
            AiDraftSection section,
            Long projectId,
            Long targetJobId,
            String inputSnapshot,
            String output,
            String warnings,
            OffsetDateTime createdAt) {
        this.userId = userId;
        this.cvId = cvId;
        this.section = section;
        this.projectId = projectId;
        this.targetJobId = targetJobId;
        this.inputSnapshot = inputSnapshot;
        this.output = output;
        this.warnings = warnings;
        this.status = AiDraftStatus.DRAFT;
        this.createdAt = createdAt;
    }

    /** Marks the draft as applied; the caller has already written the CV text. */
    public void accept() {
        this.status = AiDraftStatus.ACCEPTED;
    }

    /** Marks the draft as rejected; the CV content is untouched. */
    public void discard() {
        this.status = AiDraftStatus.DISCARDED;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getCvId() {
        return cvId;
    }

    public AiDraftSection getSection() {
        return section;
    }

    public Long getProjectId() {
        return projectId;
    }

    public Long getTargetJobId() {
        return targetJobId;
    }

    public String getInputSnapshot() {
        return inputSnapshot;
    }

    public String getOutput() {
        return output;
    }

    public String getWarnings() {
        return warnings;
    }

    public AiDraftStatus getStatus() {
        return status;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
