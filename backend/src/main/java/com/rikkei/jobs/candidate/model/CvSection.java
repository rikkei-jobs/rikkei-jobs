package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * One selected section of a CV. Table: cv_sections.
 *
 * <p>{@code itemIds} selects individual profile items (education, certificate, portfolio or skill
 * identifiers); an empty list means "every item of the section" for sections whose items are
 * naturally scoped to the profile (skills, educations, certificates, projects, internships).
 */
@Entity
@Table(name = "cv_sections")
public class CvSection {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cv_id", nullable = false)
    private Cv cv;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CvSectionType section;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "item_ids", nullable = false, columnDefinition = "jsonb")
    private List<Long> itemIds = List.of();

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(nullable = false)
    private boolean included = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    protected CvSection() {}

    public CvSection(
            CvSectionType section,
            List<Long> itemIds,
            int sortOrder,
            boolean included,
            OffsetDateTime now) {
        this.section = section;
        this.itemIds = itemIds == null ? List.of() : List.copyOf(itemIds);
        this.sortOrder = sortOrder;
        this.included = included;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void attachTo(Cv cv) {
        this.cv = cv;
    }

    void updateSelection(List<Long> itemIds, int sortOrder, boolean included, OffsetDateTime now) {
        this.itemIds = itemIds == null ? List.of() : List.copyOf(itemIds);
        this.sortOrder = sortOrder;
        this.included = included;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public CvSectionType getSection() {
        return section;
    }

    public List<Long> getItemIds() {
        return itemIds;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public boolean isIncluded() {
        return included;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }
}
