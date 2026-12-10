-- Migration V41: Supplementary training and LMS course enrollment (DT-02)
-- Module Learning: skill_course_mappings, enrollments
-- No cross-module foreign keys: user_id / skill_id / lms_course_id are plain scalar references.
-- skill_course_mappings maps a missing skill to an LMS course with a lesson hint and the level
-- band the course is appropriate for. enrollments tracks the candidate progress reported by LMS.

CREATE TABLE IF NOT EXISTS skill_course_mappings (
    id BIGSERIAL PRIMARY KEY,
    skill_id INT NOT NULL,
    lms_course_id VARCHAR(100) NOT NULL,
    course_name VARCHAR(255) NOT NULL,
    lesson_hint TEXT,
    level_from VARCHAR(20) NOT NULL DEFAULT 'BASIC'
        CHECK (level_from IN ('BASIC', 'INTERMEDIATE', 'ADVANCED', 'EXPERT')),
    level_to VARCHAR(20) NOT NULL DEFAULT 'EXPERT'
        CHECK (level_to IN ('BASIC', 'INTERMEDIATE', 'ADVANCED', 'EXPERT')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_skill_course_mappings_skill_course UNIQUE (skill_id, lms_course_id)
);

CREATE INDEX IF NOT EXISTS idx_skill_course_mappings_skill_id
    ON skill_course_mappings (skill_id);

CREATE INDEX IF NOT EXISTS idx_skill_course_mappings_course_id
    ON skill_course_mappings (lms_course_id);

CREATE TABLE IF NOT EXISTS enrollments (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    lms_course_id VARCHAR(100) NOT NULL,
    skill_id INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ENROLLED'
        CHECK (status IN ('ENROLLED', 'IN_PROGRESS', 'COMPLETED')),
    progress INT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    score NUMERIC(5, 2) CHECK (score BETWEEN 0 AND 100),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_enrollments_user_course UNIQUE (user_id, lms_course_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_user_id ON enrollments (user_id);

CREATE INDEX IF NOT EXISTS idx_enrollments_status ON enrollments (status);
