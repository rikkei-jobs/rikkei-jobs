-- DN-07: staff moderation of job descriptions and company lock history.
-- jobs.rejection_reason (from DN-02) already stores the reason shown to HR.
-- reviewed_by and staff_id are cross-module user ids, so they carry no foreign key.
ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS reviewed_by BIGINT,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS company_actions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies (id),
    action VARCHAR(20) NOT NULL,
    target_id BIGINT,
    reason VARCHAR(500),
    staff_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_company_actions_action
        CHECK (action IN ('LOCK', 'UNLOCK', 'APPROVE_JD', 'REJECT_JD'))
);

CREATE INDEX IF NOT EXISTS idx_company_actions_company_id
    ON company_actions (company_id, created_at DESC);
