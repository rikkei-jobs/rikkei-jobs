package com.rikkei.jobs.candidate.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * A candidate CV assembled from the live profile at export time (HS-04). Table: cvs.
 *
 * <p>The row stores only the selection (name, target position, template, public token) and the
 * section selection; the content itself is never duplicated here, so editing the profile is
 * reflected on the next preview or PDF download.
 */
@Entity
@Table(name = "cvs")
public class Cv {

    public static final String DEFAULT_TEMPLATE = "RIKKEI";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "target_position", length = 200)
    private String targetPosition;

    @Column(nullable = false, length = 20)
    private String template = DEFAULT_TEMPLATE;

    @Column(name = "public_token", nullable = false, length = 64)
    private String publicToken;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @OneToMany(mappedBy = "cv", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC, id ASC")
    private List<CvSection> sections = new ArrayList<>();

    protected Cv() {}

    public Cv(
            Long userId,
            String name,
            String targetPosition,
            String template,
            String publicToken,
            OffsetDateTime now) {
        this.userId = userId;
        this.name = name;
        this.targetPosition = targetPosition;
        this.template = template == null ? DEFAULT_TEMPLATE : template;
        this.publicToken = publicToken;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** Replaces the section selection; unknown rows are dropped, missing ones are inserted. */
    public void replaceSections(List<CvSection> next, OffsetDateTime now) {
        sections.removeIf(
                existing -> next.stream().noneMatch(s -> s.getSection() == existing.getSection()));
        for (CvSection candidate : next) {
            CvSection existing =
                    sections.stream()
                            .filter(s -> s.getSection() == candidate.getSection())
                            .findFirst()
                            .orElse(null);
            if (existing == null) {
                candidate.attachTo(this);
                sections.add(candidate);
            } else {
                existing.updateSelection(
                        candidate.getItemIds(),
                        candidate.getSortOrder(),
                        candidate.isIncluded(),
                        now);
            }
        }
        this.updatedAt = now;
    }

    public void touch(OffsetDateTime now) {
        this.updatedAt = now;
    }

    /** Renames the CV or retargets it to another position. */
    public void update(String name, String targetPosition, OffsetDateTime now) {
        this.name = name;
        this.targetPosition = targetPosition;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getName() {
        return name;
    }

    public String getTargetPosition() {
        return targetPosition;
    }

    public String getTemplate() {
        return template;
    }

    public String getPublicToken() {
        return publicToken;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public List<CvSection> getSections() {
        return sections;
    }
}
