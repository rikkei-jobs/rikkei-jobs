-- V69: Internship placement schema and DN-02 internship demand columns on jobs (TT-02)
-- Cross-module IDs (job_id, user_id, application_id, placed_by) are plain BIGINT scalars (no physical FK per Rule 14).

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS type VARCHAR(30) NOT NULL DEFAULT 'RECRUITMENT',
    ADD COLUMN IF NOT EXISTS preferred_batch VARCHAR(255),
    ADD COLUMN IF NOT EXISTS duration_weeks INTEGER;

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_type;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_type CHECK (type IN ('RECRUITMENT', 'INTERNSHIP'));

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_duration_weeks;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_duration_weeks CHECK (duration_weeks IS NULL OR duration_weeks > 0);

CREATE INDEX IF NOT EXISTS idx_jobs_type_status
    ON jobs (type, status, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS internship_placements (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    application_id BIGINT NOT NULL,
    batch_id VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PLACED',
    placed_by BIGINT NOT NULL,
    placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_internship_placements_status
        CHECK (status IN ('PLACED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_internship_placements_job_status
    ON internship_placements (job_id, status);

CREATE INDEX IF NOT EXISTS idx_internship_placements_user_status
    ON internship_placements (user_id, status);

CREATE INDEX IF NOT EXISTS idx_internship_placements_batch_status
    ON internship_placements (batch_id, status);

-- Prevent double-placement while still allowing re-placement into a new batch after CANCELLED:
-- (Note: mock lms-pm has no DELETE batch-member endpoint, so re-placing into the exact same batchId
-- after CANCELLED will be rejected by mock with 409 ALREADY_MEMBER unless mock state is reset.)
CREATE UNIQUE INDEX IF NOT EXISTS uq_internship_placements_active_application
    ON internship_placements (application_id)
    WHERE status = 'PLACED';

CREATE UNIQUE INDEX IF NOT EXISTS uq_internship_placements_active_user_batch
    ON internship_placements (user_id, batch_id)
    WHERE status = 'PLACED';
