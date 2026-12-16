package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;

@Entity
@Table(name = "score_adjustments")
public class ScoreAdjustment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "skill_id", nullable = false)
    private Integer skillId;

    @Column(name = "old_score", precision = 5, scale = 2)
    private BigDecimal oldScore;

    @Column(name = "new_score", nullable = false, precision = 5, scale = 2)
    private BigDecimal newScore;

    @Column(name = "reason", nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(name = "admin_id", nullable = false)
    private Long adminId;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "removed_at")
    private OffsetDateTime removedAt;

    public ScoreAdjustment() {}

    public ScoreAdjustment(
            Long userId,
            Integer skillId,
            BigDecimal oldScore,
            BigDecimal newScore,
            String reason,
            Long adminId,
            OffsetDateTime createdAt) {
        this.userId = userId;
        this.skillId = skillId;
        this.oldScore = oldScore == null ? null : oldScore.setScale(2, RoundingMode.HALF_UP);
        this.newScore = newScore == null ? null : newScore.setScale(2, RoundingMode.HALF_UP);
        this.reason = reason;
        this.adminId = adminId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public Integer getSkillId() {
        return skillId;
    }

    public BigDecimal getOldScore() {
        return oldScore;
    }

    public BigDecimal getNewScore() {
        return newScore;
    }

    public String getReason() {
        return reason;
    }

    public Long getAdminId() {
        return adminId;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getRemovedAt() {
        return removedAt;
    }

    public void remove(OffsetDateTime now) {
        this.removedAt = now;
    }

    public boolean isActive() {
        return removedAt == null;
    }
}
