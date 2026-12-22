-- Migration V88: Admin governance foundations (NT-12)
-- skills.active lets ADMIN retire a catalogue skill without deleting history (HS-01 table).
-- change_logs is the immutable audit trail for reason-bearing admin edits.
-- data_reports lets candidates flag wrong evidence (plain scalar references, no cross-module FK).

ALTER TABLE skills ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

-- An evidence corrected by ADMIN is kept as-is when external data is recomputed.
ALTER TABLE skill_evidences ADD COLUMN IF NOT EXISTS admin_edited BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS change_logs (
    id BIGSERIAL PRIMARY KEY,
    entity VARCHAR(50) NOT NULL,
    entity_id BIGINT NOT NULL,
    field VARCHAR(100) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    reason VARCHAR(500) NOT NULL,
    admin_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_logs_entity_created
    ON change_logs (entity, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_change_logs_entity_id
    ON change_logs (entity, entity_id);

CREATE TABLE IF NOT EXISTS data_reports (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    evidence_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'RESOLVED', 'REJECTED')),
    resolution TEXT,
    resolved_by BIGINT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_data_reports_status_created
    ON data_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_data_reports_user_id
    ON data_reports (user_id);
