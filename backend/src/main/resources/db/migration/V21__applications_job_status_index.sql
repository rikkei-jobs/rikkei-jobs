-- Migration V21: Composite Index on applications(job_id, status) for UT-04 Kanban Board
-- Eliminates N+1 and speeds up grouping/filtering applications per Job Description across all 6 Kanban columns.

CREATE INDEX IF NOT EXISTS idx_applications_job_status
    ON applications(job_id, status, created_at DESC);
