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

/** One recorded profile visibility transition. Table: profile_reviews (owned by the candidate). */
@Entity
@Table(name = "profile_reviews")
public class ProfileReview {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ProfileReviewAction action;

    @Column(length = 500)
    private String reason;

    /** Candidate themselves for SUBMIT/WITHDRAW; the staff user for APPROVE/REJECT. */
    @Column(name = "actor_id", nullable = false)
    private Long actorId;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected ProfileReview() {}

    public ProfileReview(
            Long userId,
            ProfileReviewAction action,
            String reason,
            Long actorId,
            OffsetDateTime createdAt) {
        this.userId = userId;
        this.action = action;
        this.reason = reason;
        this.actorId = actorId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public ProfileReviewAction getAction() {
        return action;
    }

    public String getReason() {
        return reason;
    }

    public Long getActorId() {
        return actorId;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
