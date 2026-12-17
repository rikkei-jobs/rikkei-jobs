-- Migration V80: AI-03 Interview Practice (T023DDB)
-- Module AI: interview_practices, practice_questions.
-- Intra-module FK only: practice_questions.practice_id -> interview_practices(id).
-- user_id and job_id are scalar references (Rule 14: zero cross-module FKs).

CREATE TABLE IF NOT EXISTS interview_practices (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    job_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',
    overall_score NUMERIC(5, 2),
    summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_interview_practices_status
        CHECK (status IN ('IN_PROGRESS', 'DONE')),

    CONSTRAINT chk_interview_practices_overall_score
        CHECK (overall_score IS NULL OR (overall_score >= 0 AND overall_score <= 10))
);

CREATE INDEX IF NOT EXISTS idx_interview_practices_user_id_created_at
    ON interview_practices (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interview_practices_job_id
    ON interview_practices (job_id);

CREATE TABLE IF NOT EXISTS practice_questions (
    id BIGSERIAL PRIMARY KEY,
    practice_id BIGINT NOT NULL,
    q_order INT NOT NULL,
    question TEXT NOT NULL,
    type VARCHAR(20) NOT NULL,
    answer TEXT,
    score NUMERIC(4, 2),
    feedback TEXT,
    suggestion TEXT,

    CONSTRAINT fk_practice_questions_practice
        FOREIGN KEY (practice_id)
        REFERENCES interview_practices (id)
        ON DELETE CASCADE,

    CONSTRAINT chk_practice_questions_type
        CHECK (type IN ('TECH', 'BEHAVIOR')),

    CONSTRAINT chk_practice_questions_order
        CHECK (q_order BETWEEN 1 AND 5),

    CONSTRAINT chk_practice_questions_question_not_blank
        CHECK (BTRIM(question) <> ''),

    CONSTRAINT chk_practice_questions_score
        CHECK (score IS NULL OR (score >= 0 AND score <= 10))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_practice_questions_practice_order
    ON practice_questions (practice_id, q_order);
