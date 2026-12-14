-- AI-02: AI writes CV summary/project description from verified profile data.
-- One row per AI proposal. Only user-visible text (output) is stored; the CV itself is
-- never modified until the candidate accepts a draft (candidate module then applies it).

CREATE TABLE IF NOT EXISTS ai_drafts (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL CHECK (user_id > 0),
    cv_id BIGINT NOT NULL CHECK (cv_id > 0),
    section VARCHAR(16) NOT NULL CHECK (section IN ('SUMMARY', 'PROJECT')),
    project_id BIGINT CHECK (project_id > 0),
    target_job_id BIGINT CHECK (target_job_id > 0),
    input_snapshot JSONB NOT NULL CHECK (jsonb_typeof(input_snapshot) = 'object'),
    output TEXT NOT NULL CHECK (length(btrim(output)) > 0),
    warnings JSONB NOT NULL DEFAULT '[]'::JSONB CHECK (jsonb_typeof(warnings) = 'array'),
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'ACCEPTED', 'DISCARDED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_ai_drafts_project_ref
        CHECK ((section = 'PROJECT') = (project_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_ai_drafts_cv_id_status_created_at
    ON ai_drafts (cv_id, status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_ai_drafts_user_id
    ON ai_drafts (user_id);
