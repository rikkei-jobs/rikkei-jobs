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

/**
 * Candidate-owned conversation thread in AI-04. Cross-module IDs ({@code userId}, {@code jobId})
 * remain scalar columns (Rule 14).
 */
@Entity
@Table(name = "chat_conversations")
public class ChatConversation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 200)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ChatConversationMode mode;

    @Column(name = "job_id")
    private Long jobId;

    @Column(name = "practice_id")
    private Long practiceId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    protected ChatConversation() {}

    public ChatConversation(
            Long userId,
            String title,
            ChatConversationMode mode,
            Long jobId,
            Long practiceId,
            OffsetDateTime createdAt) {
        this.userId = userId;
        this.title = title;
        this.mode = mode;
        this.jobId = jobId;
        this.practiceId = practiceId;
        this.createdAt = createdAt;
        this.updatedAt = createdAt;
    }

    public void touch(OffsetDateTime timestamp) {
        this.updatedAt = timestamp;
    }

    public void renameTitle(String newTitle, OffsetDateTime timestamp) {
        this.title = newTitle;
        this.updatedAt = timestamp;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getTitle() {
        return title;
    }

    public ChatConversationMode getMode() {
        return mode;
    }

    public Long getJobId() {
        return jobId;
    }

    public Long getPracticeId() {
        return practiceId;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }
}
