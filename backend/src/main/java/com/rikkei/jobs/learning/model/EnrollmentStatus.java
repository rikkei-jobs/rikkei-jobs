package com.rikkei.jobs.learning.model;

/** Lifecycle of one LMS course enrollment tracked by the platform. */
public enum EnrollmentStatus {
    /** The candidate enrolled but has not started the course yet. */
    ENROLLED,
    /** The candidate is actively studying the course. */
    IN_PROGRESS,
    /** The course is completed and, when scored, feeds verified skill evidence. */
    COMPLETED
}
