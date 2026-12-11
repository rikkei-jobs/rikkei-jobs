package com.rikkei.jobs.candidate.model;

/** The six sections a Rikkei-template CV can contain, in their canonical display order. */
public enum CvSectionType {
    SUMMARY("Giới thiệu", 0),
    SKILLS("Kỹ năng", 1),
    EDUCATION("Học vấn", 2),
    PROJECTS("Dự án", 3),
    CERTIFICATES("Chứng chỉ", 4),
    INTERNSHIP("Thực tập IOC", 5);

    private final String label;
    private final int defaultOrder;

    CvSectionType(String label, int defaultOrder) {
        this.label = label;
        this.defaultOrder = defaultOrder;
    }

    public String getLabel() {
        return label;
    }

    public int getDefaultOrder() {
        return defaultOrder;
    }
}
