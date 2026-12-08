package com.rikkei.jobs.internship.model;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "internship_placements")
public class InternshipPlacement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "job_id", nullable = false)
    private Long jobId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "application_id", nullable = false)
    private Long applicationId;

    @Column(name = "batch_id", nullable = false, length = 255)
    private String batchId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InternshipPlacementStatus status = InternshipPlacementStatus.PLACED;

    @Column(name = "placed_by", nullable = false)
    private Long placedBy;

    @Column(name = "placed_at", nullable = false)
    private OffsetDateTime placedAt;

    public InternshipPlacement() {}

    public Long getId() {
        return id;
    }

    public Long getJobId() {
        return jobId;
    }

    public void setJobId(Long jobId) {
        this.jobId = jobId;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public Long getApplicationId() {
        return applicationId;
    }

    public void setApplicationId(Long applicationId) {
        this.applicationId = applicationId;
    }

    public String getBatchId() {
        return batchId;
    }

    public void setBatchId(String batchId) {
        this.batchId = batchId;
    }

    public InternshipPlacementStatus getStatus() {
        return status;
    }

    public void setStatus(InternshipPlacementStatus status) {
        this.status = status;
    }

    public Long getPlacedBy() {
        return placedBy;
    }

    public void setPlacedBy(Long placedBy) {
        this.placedBy = placedBy;
    }

    public OffsetDateTime getPlacedAt() {
        return placedAt;
    }

    public void setPlacedAt(OffsetDateTime placedAt) {
        this.placedAt = placedAt;
    }
}
