-- Migration V25: DG-04 Mentor Evaluation Schema Hardening
-- Module Assessment: widen evaluations.batch_id to VARCHAR(255) matching internships.batch_id
-- and add composite index on (mentor_id, status). Preserves all existing rows and legacy duplicates.

ALTER TABLE evaluations
    ALTER COLUMN batch_id TYPE VARCHAR(255)
    USING batch_id::TEXT;

CREATE INDEX IF NOT EXISTS idx_evaluations_mentor_id_status
    ON evaluations (mentor_id, status);
