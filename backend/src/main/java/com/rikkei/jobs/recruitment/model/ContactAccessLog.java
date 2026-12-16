package com.rikkei.jobs.recruitment.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * Audit trail record written each time an authorized HR views a candidate's contact details via
 * {@code GET /api/v1/candidates/{userId}/contact} (UT-03).
 */
@Entity
@Table(name = "contact_access_logs")
public class ContactAccessLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "company_id", nullable = false)
    private Long companyId;

    @Column(name = "hr_id", nullable = false)
    private Long hrId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "via", nullable = false, length = 30)
    private ContactAccessVia via;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected ContactAccessLog() {}

    public ContactAccessLog(
            Long companyId,
            Long hrId,
            Long userId,
            ContactAccessVia via,
            OffsetDateTime createdAt) {
        this.companyId = companyId;
        this.hrId = hrId;
        this.userId = userId;
        this.via = via;
        this.createdAt = createdAt;
    }

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = OffsetDateTime.now(ZoneOffset.UTC);
        }
    }

    public Long getId() {
        return id;
    }

    public Long getCompanyId() {
        return companyId;
    }

    public Long getHrId() {
        return hrId;
    }

    public Long getUserId() {
        return userId;
    }

    public ContactAccessVia getVia() {
        return via;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
