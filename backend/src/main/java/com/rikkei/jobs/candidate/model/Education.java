package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/** One education entry of a candidate. Table: educations (owned by candidate module). */
@Entity
@Table(name = "educations")
public class Education {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 200)
    private String school;

    @Column(length = 200)
    private String major;

    @Column(name = "from_date")
    private LocalDate fromDate;

    @Column(name = "to_date")
    private LocalDate toDate;

    @Column(precision = 4, scale = 2)
    private BigDecimal gpa;

    @Column(length = 500)
    private String note;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    protected Education() {}

    public Education(Long userId, OffsetDateTime now) {
        this.userId = userId;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void update(
            String school,
            String major,
            LocalDate fromDate,
            LocalDate toDate,
            BigDecimal gpa,
            String note,
            OffsetDateTime now) {
        this.school = school;
        this.major = major;
        this.fromDate = fromDate;
        this.toDate = toDate;
        this.gpa = gpa;
        this.note = note;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getSchool() {
        return school;
    }

    public String getMajor() {
        return major;
    }

    public LocalDate getFromDate() {
        return fromDate;
    }

    public LocalDate getToDate() {
        return toDate;
    }

    public BigDecimal getGpa() {
        return gpa;
    }

    public String getNote() {
        return note;
    }
}
