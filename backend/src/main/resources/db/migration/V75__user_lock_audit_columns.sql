-- V75: DN-05 User Lock Audit Columns (locked_reason, locked_at) and company HR lookup index.
-- Module Identity: users

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS locked_reason VARCHAR(500),
    ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;

ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_locked_reason_not_blank;
ALTER TABLE users
    ADD CONSTRAINT chk_users_locked_reason_not_blank
        CHECK (locked_reason IS NULL OR LENGTH(TRIM(locked_reason)) > 0);

CREATE INDEX IF NOT EXISTS idx_users_company_role_id
    ON users (company_id, role_id, id)
    WHERE company_id IS NOT NULL;
