package com.rikkei.jobs.learning.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Objects;

/**
 * Supplementary training enrollment of one candidate in one LMS course. Table: enrollments. Every
 * column references another module by plain scalar id (no cross-module foreign key).
 */
@Entity
@Table(
        name = "enrollments",
        uniqueConstraints = {
            @UniqueConstraint(
                    name = "uq_enrollments_user_course",
                    columnNames = {"user_id", "lms_course_id"})
        })
public class Enrollment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "lms_course_id", nullable = false, length = 100)
    private String lmsCourseId;

    @Column(name = "skill_id", nullable = false)
    private Integer skillId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private EnrollmentStatus status;

    @Column(name = "progress", nullable = false)
    private int progress;

    @Column(name = "score", precision = 5, scale = 2)
    private BigDecimal score;

    @Column(name = "enrolled_at", nullable = false)
    private OffsetDateTime enrolledAt;

    @Column(name = "completed_at")
    private OffsetDateTime completedAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    protected Enrollment() {}

    public Enrollment(Long userId, String lmsCourseId, Integer skillId, OffsetDateTime enrolledAt) {
        this.userId = userId;
        this.lmsCourseId = lmsCourseId;
        this.skillId = skillId;
        this.status = EnrollmentStatus.ENROLLED;
        this.progress = 0;
        this.enrolledAt = enrolledAt;
        this.updatedAt = enrolledAt;
    }

    /**
     * Applies progress reported by the LMS. Status becomes COMPLETED the first time the course is
     * reported completed; {@code completedAt} is stamped only once. A completed enrollment is never
     * downgraded by a stale progress report. Only updates {@code updatedAt} when status, progress,
     * or score actually changes so no-op refreshes do not trigger dirty JPA writes or bump {@code
     * version}.
     *
     * @return {@code true} if status, progress, or score changed
     */
    public boolean applyProgress(
            EnrollmentStatus reportedStatus,
            int reportedProgress,
            BigDecimal reportedScore,
            OffsetDateTime now) {
        EnrollmentStatus previousStatus = this.status;
        int previousProgress = this.progress;
        BigDecimal previousScore = this.score;

        int normalizedProgress = Math.max(0, Math.min(100, reportedProgress));
        this.progress = Math.max(this.progress, normalizedProgress);
        if (reportedScore != null
                && (this.score == null || this.score.compareTo(reportedScore) != 0)) {
            this.score = reportedScore;
        }
        if (reportedStatus == EnrollmentStatus.COMPLETED
                || this.progress >= 100
                || this.status == EnrollmentStatus.COMPLETED) {
            if (this.status != EnrollmentStatus.COMPLETED) {
                this.status = EnrollmentStatus.COMPLETED;
                this.completedAt = now;
            }
        } else if (this.progress > 0) {
            this.status = EnrollmentStatus.IN_PROGRESS;
        }

        boolean changed =
                this.status != previousStatus
                        || this.progress != previousProgress
                        || !Objects.equals(this.score, previousScore);
        if (changed) {
            this.updatedAt = now;
        }
        return changed;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getLmsCourseId() {
        return lmsCourseId;
    }

    public Integer getSkillId() {
        return skillId;
    }

    public EnrollmentStatus getStatus() {
        return status;
    }

    public int getProgress() {
        return progress;
    }

    public BigDecimal getScore() {
        return score;
    }

    public OffsetDateTime getEnrolledAt() {
        return enrolledAt;
    }

    public OffsetDateTime getCompletedAt() {
        return completedAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public Long getVersion() {
        return version;
    }
}
