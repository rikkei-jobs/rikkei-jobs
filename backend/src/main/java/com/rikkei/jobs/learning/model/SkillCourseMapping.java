package com.rikkei.jobs.learning.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.OffsetDateTime;

/**
 * Mapping of a missing skill to an LMS course with a lesson hint and the proficiency band the
 * course is appropriate for. Table: skill_course_mappings. {@code skillId} references the
 * assessment module, {@code lmsCourseId} references the external LMS; both are plain scalar ids
 * that never carry a cross-module foreign key.
 */
@Entity
@Table(
        name = "skill_course_mappings",
        uniqueConstraints = {
            @UniqueConstraint(
                    name = "uq_skill_course_mappings_skill_course",
                    columnNames = {"skill_id", "lms_course_id"})
        })
public class SkillCourseMapping {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "skill_id", nullable = false)
    private Integer skillId;

    @Column(name = "lms_course_id", nullable = false, length = 100)
    private String lmsCourseId;

    @Column(name = "course_name", nullable = false)
    private String courseName;

    @Column(name = "lesson_hint")
    private String lessonHint;

    @Column(name = "level_from", nullable = false, length = 20)
    private String levelFrom;

    @Column(name = "level_to", nullable = false, length = 20)
    private String levelTo;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected SkillCourseMapping() {}

    public Long getId() {
        return id;
    }

    public Integer getSkillId() {
        return skillId;
    }

    public String getLmsCourseId() {
        return lmsCourseId;
    }

    public String getCourseName() {
        return courseName;
    }

    public String getLessonHint() {
        return lessonHint;
    }

    public String getLevelFrom() {
        return levelFrom;
    }

    public String getLevelTo() {
        return levelTo;
    }
}
