-- V77: DN-06 Candidate-to-Job skill match score cache (match_scores).
-- Module Recruitment: scalar job_id and user_id without cross-module FKs per Rule 14.

CREATE TABLE IF NOT EXISTS match_scores (
    job_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    score INTEGER NOT NULL,
    detail JSONB NOT NULL,
    stale BOOLEAN NOT NULL DEFAULT FALSE,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_match_scores PRIMARY KEY (job_id, user_id),
    CONSTRAINT chk_match_scores_score CHECK (score BETWEEN 0 AND 100)
);

CREATE INDEX IF NOT EXISTS idx_match_scores_user_stale
    ON match_scores (user_id)
    WHERE stale = FALSE;

CREATE INDEX IF NOT EXISTS idx_match_scores_job_stale
    ON match_scores (job_id)
    WHERE stale = FALSE;
