-- Migration V67: Composite Index for Kanban Board Queries (UT-04)
-- Module Recruitment: optimizes single-query grouping by (job_id, status, created_at DESC).

CREATE INDEX IF NOT EXISTS idx_applications_job_status
    ON applications (job_id, status, created_at DESC);
