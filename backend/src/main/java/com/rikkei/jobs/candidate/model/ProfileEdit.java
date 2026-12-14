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
 * One staff correction of a candidate-written field (HS-06). Table: profile_edits (owned by the
 * candidate module). Verified scores are never recorded here because staff cannot change them.
 */
@Entity
@Table(name = "profile_edits")
public class ProfileEdit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private ProfileEditField field;

    @Column(name = "old_value", columnDefinition = "TEXT")
    private String oldValue;

    @Column(name = "new_value", columnDefinition = "TEXT")
    private String newValue;

    @Column(nullable = false, length = 500)
    private String reason;

    @Column(name = "staff_id", nullable = false)
    private Long staffId;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected ProfileEdit() {}

    public ProfileEdit(
            Long userId,
            ProfileEditField field,
            String oldValue,
            String newValue,
            String reason,
            Long staffId,
            OffsetDateTime createdAt) {
        this.userId = userId;
        this.field = field;
        this.oldValue = oldValue;
        this.newValue = newValue;
        this.reason = reason;
        this.staffId = staffId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public ProfileEditField getField() {
        return field;
    }

    public String getOldValue() {
        return oldValue;
    }

    public String getNewValue() {
        return newValue;
    }

    public String getReason() {
        return reason;
    }

    public Long getStaffId() {
        return staffId;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
