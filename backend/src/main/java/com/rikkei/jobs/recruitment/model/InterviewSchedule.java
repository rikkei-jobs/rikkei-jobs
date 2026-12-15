package com.rikkei.jobs.recruitment.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/** Confirmed interview meeting schedule with Rikkei Meet URL and reminder audit timestamps. */
@Entity
@Table(name = "interview_schedules")
public class InterviewSchedule {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "interview_schedules_seq")
    @SequenceGenerator(
            name = "interview_schedules_seq",
            sequenceName = "interview_schedules_id_seq",
            allocationSize = 1)
    private Long id;

    @Column(name = "round_id", nullable = false)
    private Long roundId;

    @Column(name = "slot_id", nullable = false)
    private Long slotId;

    @Column(name = "meet_url", nullable = false, length = 500)
    private String meetUrl;

    @Column(name = "reminded_24h_at")
    private OffsetDateTime reminded24hAt;

    @Column(name = "reminded_1h_at")
    private OffsetDateTime reminded1hAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private InterviewScheduleStatus status = InterviewScheduleStatus.SCHEDULED;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    public InterviewSchedule() {}

    public InterviewSchedule(Long roundId, Long slotId, String meetUrl) {
        this(roundId, slotId, meetUrl, null, null);
    }

    public InterviewSchedule(
            Long roundId,
            Long slotId,
            String meetUrl,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt) {
        this.roundId = roundId;
        this.slotId = slotId;
        this.meetUrl = meetUrl;
        this.status = InterviewScheduleStatus.SCHEDULED;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    @PrePersist
    public void prePersist() {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = createdAt;
        }
        if (status == null) {
            status = InterviewScheduleStatus.SCHEDULED;
        }
    }

    @PreUpdate
    public void preUpdate() {
        if (updatedAt == null) {
            updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getRoundId() {
        return roundId;
    }

    public void setRoundId(Long roundId) {
        this.roundId = roundId;
    }

    public Long getSlotId() {
        return slotId;
    }

    public void setSlotId(Long slotId) {
        this.slotId = slotId;
    }

    public String getMeetUrl() {
        return meetUrl;
    }

    public void setMeetUrl(String meetUrl) {
        this.meetUrl = meetUrl;
    }

    public OffsetDateTime getReminded24hAt() {
        return reminded24hAt;
    }

    public void setReminded24hAt(OffsetDateTime reminded24hAt) {
        this.reminded24hAt = reminded24hAt;
    }

    public OffsetDateTime getReminded1hAt() {
        return reminded1hAt;
    }

    public void setReminded1hAt(OffsetDateTime reminded1hAt) {
        this.reminded1hAt = reminded1hAt;
    }

    public InterviewScheduleStatus getStatus() {
        return status;
    }

    public void setStatus(InterviewScheduleStatus status) {
        this.status = status;
    }

    public Long getVersion() {
        return version;
    }

    public void setVersion(Long version) {
        this.version = version;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(OffsetDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
