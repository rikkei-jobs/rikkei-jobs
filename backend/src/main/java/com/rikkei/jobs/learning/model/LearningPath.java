package com.rikkei.jobs.learning.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * One supplementary learning roadmap generated for a candidate target (DT-03). Table:
 * learning_paths. {@code targetType}/{@code targetId} and {@code userId} are plain scalar
 * references to the candidate/company modules (no cross-module foreign key); {@code steps} stays
 * inside the learning module.
 */
@Entity
@Table(name = "learning_paths")
public class LearningPath {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "target_type", nullable = false, length = 20)
    private String targetType;

    @Column(name = "target_id", nullable = false)
    private Long targetId;

    @Column(name = "readiness_at_start", nullable = false)
    private int readinessAtStart;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private LearningPathStatus status;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @OneToMany(mappedBy = "path", fetch = FetchType.LAZY)
    @OrderBy("stepOrder ASC")
    private List<LearningPathStep> steps = new ArrayList<>();

    protected LearningPath() {}

    public LearningPath(
            Long userId,
            String targetType,
            Long targetId,
            int readinessAtStart,
            OffsetDateTime now) {
        this.userId = userId;
        this.targetType = targetType;
        this.targetId = targetId;
        this.readinessAtStart = readinessAtStart;
        this.status = LearningPathStatus.ACTIVE;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** Archives this path when a newer roadmap supersedes it. */
    public void archive(OffsetDateTime now) {
        this.status = LearningPathStatus.ARCHIVED;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getTargetType() {
        return targetType;
    }

    public Long getTargetId() {
        return targetId;
    }

    public int getReadinessAtStart() {
        return readinessAtStart;
    }

    public LearningPathStatus getStatus() {
        return status;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public Long getVersion() {
        return version;
    }

    public List<LearningPathStep> getSteps() {
        return steps;
    }
}
