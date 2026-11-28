package com.rikkei.jobs.candidate.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/** One portfolio project of a candidate. Table: portfolio_projects (owned by candidate module). */
@Entity
@Table(name = "portfolio_projects")
public class PortfolioProject {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private PortfolioSource source;

    /** Verified internship this IOC project came from; null for PERSONAL rows. */
    @Column(name = "internship_id")
    private Long internshipId;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(length = 150)
    private String role;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "tech_stack", length = 500)
    private String techStack;

    @Column(name = "repo_url", length = 500)
    private String repoUrl;

    @Column(name = "demo_url", length = 500)
    private String demoUrl;

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(nullable = false)
    private boolean visible;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC, id ASC")
    private List<PortfolioMedia> media = new ArrayList<>();

    protected PortfolioProject() {}

    public PortfolioProject(
            Long userId, PortfolioSource source, Long internshipId, OffsetDateTime now) {
        this.userId = userId;
        this.source = source;
        this.internshipId = internshipId;
        this.visible = true;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /**
     * Applies the editable project fields. IOC rows accept only description, role and visibility;
     * the service enforces that before calling this method.
     */
    public void updateDetails(
            String name,
            String role,
            String description,
            String techStack,
            String repoUrl,
            String demoUrl,
            LocalDate startDate,
            LocalDate endDate,
            boolean visible,
            OffsetDateTime now) {
        this.name = name;
        this.role = role;
        this.description = description;
        this.techStack = techStack;
        this.repoUrl = repoUrl;
        this.demoUrl = demoUrl;
        this.startDate = startDate;
        this.endDate = endDate;
        this.visible = visible;
        this.updatedAt = now;
    }

    public void setVisible(boolean visible, OffsetDateTime now) {
        this.visible = visible;
        this.updatedAt = now;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }

    public void touch(OffsetDateTime now) {
        this.updatedAt = now;
    }

    public boolean isIoc() {
        return source == PortfolioSource.IOC;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public PortfolioSource getSource() {
        return source;
    }

    public Long getInternshipId() {
        return internshipId;
    }

    public String getName() {
        return name;
    }

    public String getRole() {
        return role;
    }

    public String getDescription() {
        return description;
    }

    public String getTechStack() {
        return techStack;
    }

    public String getRepoUrl() {
        return repoUrl;
    }

    public String getDemoUrl() {
        return demoUrl;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public boolean isVisible() {
        return visible;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public List<PortfolioMedia> getMedia() {
        return media;
    }
}
