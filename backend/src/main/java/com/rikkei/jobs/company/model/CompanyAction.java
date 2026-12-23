package com.rikkei.jobs.company.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

/** One immutable entry of the staff action history of a company. */
@Entity
@Table(name = "company_actions")
public class CompanyAction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "company_id", nullable = false)
    private Long companyId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CompanyActionType action;

    @Column(name = "target_id")
    private Long targetId;

    @Column(length = 500)
    private String reason;

    // Scalar user id of the STAFF member (Rule 14: no cross-module foreign key).
    @Column(name = "staff_id", nullable = false)
    private Long staffId;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected CompanyAction() {}

    public CompanyAction(
            Long companyId,
            CompanyActionType action,
            Long targetId,
            String reason,
            Long staffId,
            OffsetDateTime createdAt) {
        this.companyId = companyId;
        this.action = action;
        this.targetId = targetId;
        this.reason = reason;
        this.staffId = staffId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public CompanyActionType getAction() {
        return action;
    }

    public Long getTargetId() {
        return targetId;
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
