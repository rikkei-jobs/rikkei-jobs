-- V71: Create evaluation_links table for one-click mentor evaluation links from lms-pm (TT-04)
-- Cross-module IDs (user_id, evaluation_id) are plain BIGINT scalars (no physical FK per Rule 14).

CREATE TABLE IF NOT EXISTS evaluation_links (
    id BIGSERIAL PRIMARY KEY,
    token_hash VARCHAR(64) NOT NULL,
    mentor_email VARCHAR(100) NOT NULL,
    user_id BIGINT NOT NULL,
    batch_id VARCHAR(255) NOT NULL,
    evaluation_id BIGINT,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_evaluation_links_token_hash UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS idx_evaluation_links_user_batch
    ON evaluation_links (user_id, batch_id);

CREATE INDEX IF NOT EXISTS idx_evaluation_links_expires_at
    ON evaluation_links (expires_at);
