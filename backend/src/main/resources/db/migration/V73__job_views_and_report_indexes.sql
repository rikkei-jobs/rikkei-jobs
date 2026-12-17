-- Migration V73: Job Views Schema (DN-04 fallback) and Recruitment Report Aggregation Indexes (UT-05)
-- Creates job_views idempotently in case DN-04 has not been merged yet, and adds composite
-- indexes supporting SQL GROUP BY funnel & daily trend aggregations across job_views,
-- applications, and application_status_history without cross-module joins.

CREATE TABLE IF NOT EXISTS job_views (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL,
    viewer_user_id BIGINT,
    viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_views_job_viewed_at
    ON job_views (job_id, viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_views_viewed_at
    ON job_views (viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_applications_job_created_at
    ON applications (job_id, created_at DESC, user_id);

CREATE INDEX IF NOT EXISTS idx_app_status_history_status_created_at
    ON application_status_history (to_status, created_at DESC, application_id);
