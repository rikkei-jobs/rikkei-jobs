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

/** One attachment of a portfolio project. Table: portfolio_media. */
@Entity
@Table(name = "portfolio_media")
public class PortfolioMedia {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id", nullable = false)
    private PortfolioProject project;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private PortfolioMediaType type;

    @Column(nullable = false, length = 500)
    private String url;

    @Column(length = 255)
    private String caption;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected PortfolioMedia() {}

    public PortfolioMedia(
            PortfolioProject project,
            PortfolioMediaType type,
            String url,
            String caption,
            int sortOrder,
            OffsetDateTime createdAt) {
        this.project = project;
        this.type = type;
        this.url = url;
        this.caption = caption;
        this.sortOrder = sortOrder;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public PortfolioProject getProject() {
        return project;
    }

    public PortfolioMediaType getType() {
        return type;
    }

    public String getUrl() {
        return url;
    }

    public String getCaption() {
        return caption;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }
}
