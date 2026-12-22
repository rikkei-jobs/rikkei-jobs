package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

/**
 * NT-12 audit trail: one row per field changed by an ADMIN edit, always with the mandatory reason.
 * Table: change_logs. {@code admin_id} is a plain scalar reference to the identity module (no
 * cross-module foreign key, Rule 14).
 */
@Entity
@Table(name = "change_logs")
public class ChangeLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String entity;

    @Column(name = "entity_id", nullable = false)
    private Long entityId;

    @Column(nullable = false, length = 100)
    private String field;

    @Column(name = "old_value")
    private String oldValue;

    @Column(name = "new_value")
    private String newValue;

    @Column(nullable = false, length = 500)
    private String reason;

    @Column(name = "admin_id", nullable = false)
    private Long adminId;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected ChangeLog() {}

    public ChangeLog(
            String entity,
            Long entityId,
            String field,
            String oldValue,
            String newValue,
            String reason,
            Long adminId,
            OffsetDateTime createdAt) {
        this.entity = entity;
        this.entityId = entityId;
        this.field = field;
        this.oldValue = oldValue;
        this.newValue = newValue;
        this.reason = reason;
        this.adminId = adminId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getEntity() {
        return entity;
    }

    public Long getEntityId() {
        return entityId;
    }

    public String getField() {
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

    public Long getAdminId() {
        return adminId;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
