-- V79: DN-03 Candidate sourcing shortlists and job invitations.
-- Module Recruitment: scalar job_id, user_id, created_by without cross-module FKs per Rule 14.

CREATE TABLE IF NOT EXISTS shortlists (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    note VARCHAR(500),
    created_by BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_shortlists_job_user UNIQUE (job_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_shortlists_job_created
    ON shortlists (job_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS job_invitations (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    message VARCHAR(1000) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'SENT',
    created_by BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_job_invitations_job_user UNIQUE (job_id, user_id),
    CONSTRAINT chk_job_invitations_status CHECK (status IN ('SENT', 'APPLIED', 'DECLINED')),
    CONSTRAINT chk_job_invitations_message_not_blank CHECK (LENGTH(TRIM(message)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_job_invitations_user_created
    ON job_invitations (user_id, status, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_job_invitations_job_status
    ON job_invitations (job_id, status);
