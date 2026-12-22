package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * Candidate profile owned by the candidate module. Table: candidate_profiles.
 *
 * <p>HS-05 owns publication consent and review state. Ordinary HS-02 edits cannot change either.
 */
@Entity
@Table(name = "candidate_profiles")
public class CandidateProfile {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "is_public", nullable = false)
    private boolean publicProfile;

    @Column(name = "full_name", length = 100)
    private String fullName;

    @Column(name = "dob")
    private LocalDate dob;

    @Column(name = "gender", length = 10)
    private String gender;

    @Column(name = "phone", length = 20)
    private String phone;

    @Column(name = "email", length = 100)
    private String email;

    @Column(name = "address", length = 255)
    private String address;

    @Column(name = "avatar_url", length = 500)
    private String avatarUrl;

    @Column(name = "headline", length = 200)
    private String headline;

    @Column(name = "summary")
    private String summary;

    @Column(name = "program", length = 100)
    private String program;

    @Column(name = "class_code", length = 50)
    private String classCode;

    @Column(name = "course_name", length = 100)
    private String courseName;

    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ProfileVisibility visibility = ProfileVisibility.PRIVATE;

    @Column(name = "consent_at")
    private OffsetDateTime consentAt;

    @Column(name = "consent_withdrawn_at")
    private OffsetDateTime consentWithdrawnAt;

    @Version
    @Column(nullable = false)
    private Long version;

    protected CandidateProfile() {}

    public CandidateProfile(Long userId) {
        this(userId, OffsetDateTime.now());
    }

    public CandidateProfile(Long userId, OffsetDateTime now) {
        this.userId = userId;
        this.publicProfile = false;
        this.visibility = ProfileVisibility.PRIVATE;
        this.updatedAt = now;
    }

    /** Applies HS-02 fields. Publication consent is owned by HS-05 and never changed here. */
    public void updateEditableFields(
            String fullName,
            LocalDate dob,
            String gender,
            String phone,
            String email,
            String address,
            String avatarUrl,
            String headline,
            String summary,
            OffsetDateTime updatedAt) {
        this.fullName = fullName;
        this.dob = dob;
        this.gender = gender;
        this.phone = phone;
        this.email = email;
        this.address = address;
        this.avatarUrl = avatarUrl;
        this.headline = headline;
        this.summary = summary;
        this.updatedAt = updatedAt;
    }

    /** Fills LMS-owned fields; only the bootstrap path and the dev seed call this. */
    public void applyLmsData(
            String fullName, String email, String program, String classCode, String courseName) {
        this.fullName = fullName;
        this.email = email;
        this.program = program;
        this.classCode = classCode;
        this.courseName = courseName;
    }

    /**
     * Records the candidate's consent and moves PRIVATE/REJECTED to PENDING.
     *
     * <p>Submitting for review is itself an explicit statement of intent to be public, so the HS-02
     * {@code is_public} flag is switched on here. Without this the candidate could be approved and
     * still invisible to recruiters, which contradicts the workflow they just opted into.
     */
    public void submitForReview(OffsetDateTime now) {
        this.visibility = ProfileVisibility.PENDING;
        this.publicProfile = true;
        this.consentAt = now;
        this.updatedAt = now;
    }

    /** Withdraws a pending or public profile immediately; consent stays recorded for audit. */
    public void withdrawFromReview(OffsetDateTime now) {
        this.visibility = ProfileVisibility.PRIVATE;
        this.publicProfile = false;
        this.consentWithdrawnAt = now;
        this.updatedAt = now;
    }

    public void approve(OffsetDateTime now) {
        this.visibility = ProfileVisibility.PUBLIC;
        this.updatedAt = now;
    }

    public void reject(OffsetDateTime now) {
        this.visibility = ProfileVisibility.REJECTED;
        this.updatedAt = now;
    }

    /** True only when the candidate opted in AND a reviewer approved the profile. */
    public boolean isVisibleToRecruiters() {
        return publicProfile && visibility == ProfileVisibility.PUBLIC;
    }

    /**
     * NT-12: admin correction with mandatory audit reason (recorded in change_logs by the caller).
     * Publication consent and visibility are never changed here.
     */
    public void applyAdminEdits(
            String fullName,
            String headline,
            String summary,
            String email,
            String phone,
            String program,
            String classCode,
            String courseName,
            OffsetDateTime updatedAt) {
        this.fullName = fullName;
        this.headline = headline;
        this.summary = summary;
        this.email = email;
        this.phone = phone;
        this.program = program;
        this.classCode = classCode;
        this.courseName = courseName;
        this.updatedAt = updatedAt;
    }

    /** HS-06: staff corrects the candidate-written headline. Verified scores are untouched. */
    public void updateHeadlineByStaff(String headline, OffsetDateTime now) {
        this.headline = headline;
        this.updatedAt = now;
    }

    /** HS-06: staff corrects the candidate-written summary. Verified scores are untouched. */
    public void updateSummaryByStaff(String summary, OffsetDateTime now) {
        this.summary = summary;
        this.updatedAt = now;
    }

    /** AI-02: candidate accepts an AI-written summary. Visibility and consent stay untouched. */
    public void updateSummary(String summary, OffsetDateTime now) {
        this.summary = summary;
        this.updatedAt = now;
    }

    public ProfileVisibility getVisibility() {
        return visibility;
    }

    public OffsetDateTime getConsentAt() {
        return consentAt;
    }

    public OffsetDateTime getConsentWithdrawnAt() {
        return consentWithdrawnAt;
    }

    public Long getUserId() {
        return userId;
    }

    public boolean isPublicProfile() {
        return publicProfile;
    }

    public String getFullName() {
        return fullName;
    }

    public LocalDate getDob() {
        return dob;
    }

    public String getGender() {
        return gender;
    }

    public String getPhone() {
        return phone;
    }

    public String getEmail() {
        return email;
    }

    public String getAddress() {
        return address;
    }

    public String getAvatarUrl() {
        return avatarUrl;
    }

    public String getHeadline() {
        return headline;
    }

    public String getSummary() {
        return summary;
    }

    public String getProgram() {
        return program;
    }

    public String getClassCode() {
        return classCode;
    }

    public String getCourseName() {
        return courseName;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }
}
