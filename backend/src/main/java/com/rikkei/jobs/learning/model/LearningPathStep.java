package com.rikkei.jobs.learning.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.OffsetDateTime;

/**
 * One ordered step of a learning path (DT-03): a suggested LMS course for a missing skill. Table:
 * learning_path_steps. The status mirrors the DT-02 enrollment of {@code lmsCourseId}: no
 * enrollment is PENDING, enrolled/in progress is DOING, a completed enrollment is DONE with {@code
 * doneAt} stamped from the enrollment completion.
 */
@Entity
@Table(
        name = "learning_path_steps",
        uniqueConstraints = {
            @UniqueConstraint(
                    name = "uq_learning_path_steps_path_order",
                    columnNames = {"path_id", "step_order"}),
            @UniqueConstraint(
                    name = "uq_learning_path_steps_path_course",
                    columnNames = {"path_id", "lms_course_id"})
        })
public class LearningPathStep {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "path_id", nullable = false)
    private LearningPath path;

    @Column(name = "step_order", nullable = false)
    private int stepOrder;

    @Column(name = "skill_id", nullable = false)
    private Integer skillId;

    @Column(name = "lms_course_id", nullable = false, length = 100)
    private String lmsCourseId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private LearningPathStepStatus status;

    @Column(name = "done_at")
    private OffsetDateTime doneAt;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    protected LearningPathStep() {}

    public LearningPathStep(
            LearningPath path,
            int stepOrder,
            Integer skillId,
            String lmsCourseId,
            OffsetDateTime now) {
        this.path = path;
        this.stepOrder = stepOrder;
        this.skillId = skillId;
        this.lmsCourseId = lmsCourseId;
        this.status = LearningPathStepStatus.PENDING;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /**
     * Syncs this step with the enrollment progress reported by the LMS through DT-02. DONE is
     * terminal: {@code doneAt} is stamped once and never rewritten.
     */
    public void syncWithEnrollment(
            LearningPathStepStatus derivedStatus, OffsetDateTime completedAt, OffsetDateTime now) {
        if (this.status == LearningPathStepStatus.DONE) {
            return;
        }
        this.status = derivedStatus;
        if (derivedStatus == LearningPathStepStatus.DONE) {
            this.doneAt = completedAt != null ? completedAt : now;
        }
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public LearningPath getPath() {
        return path;
    }

    public int getStepOrder() {
        return stepOrder;
    }

    public Integer getSkillId() {
        return skillId;
    }

    public String getLmsCourseId() {
        return lmsCourseId;
    }

    public LearningPathStepStatus getStatus() {
        return status;
    }

    public OffsetDateTime getDoneAt() {
        return doneAt;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }
}
