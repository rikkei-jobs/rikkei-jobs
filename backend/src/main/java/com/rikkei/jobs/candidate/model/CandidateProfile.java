package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * Candidate profile owned by the candidate module. Table: candidate_profiles.
 *
 * <p>Visibility is stored in the pre-existing {@code is_public} column (V3) so HS-01 and HS-04 read
 * a single source of truth. The HS-02 {@code PRIVATE|PUBLIC} wording maps onto that boolean.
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

    protected CandidateProfile() {}

    public CandidateProfile(Long userId) {
        this.userId = userId;
        this.publicProfile = false;
        this.updatedAt = OffsetDateTime.now();
    }

    /** Applies the HS-02 editable fields. LMS-derived columns are intentionally not part of it. */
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
            boolean publicProfile,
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
        this.publicProfile = publicProfile;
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
