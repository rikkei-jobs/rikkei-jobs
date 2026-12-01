-- Migration V33: Portfolio projects and media (HS-03)
-- Module Candidate: portfolio_projects, portfolio_media
-- Cross-module references: user_id and internship_id are plain BIGINT scalars (no physical FK).
-- Intra-module reference: media.project_id references portfolio_projects(id) with ON DELETE CASCADE.

-- 1. Projects. IOC rows are created from a verified internship (TT-01) and are not deletable;
-- PERSONAL rows are owned and fully editable by the candidate.
CREATE TABLE IF NOT EXISTS portfolio_projects (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    source VARCHAR(10) NOT NULL,
    internship_id BIGINT,
    name VARCHAR(200) NOT NULL,
    role VARCHAR(150),
    description TEXT,
    tech_stack VARCHAR(500),
    repo_url VARCHAR(500),
    demo_url VARCHAR(500),
    start_date DATE,
    end_date DATE,
    visible BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_portfolio_projects_source
        CHECK (source IN ('IOC', 'PERSONAL')),
    CONSTRAINT chk_portfolio_projects_dates
        CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
    CONSTRAINT chk_portfolio_projects_internship
        CHECK ((source = 'IOC' AND internship_id IS NOT NULL)
            OR (source = 'PERSONAL' AND internship_id IS NULL)),
    CONSTRAINT chk_portfolio_projects_repo_url
        CHECK (repo_url IS NULL OR repo_url ~ '^https?://'),
    CONSTRAINT chk_portfolio_projects_demo_url
        CHECK (demo_url IS NULL OR demo_url ~ '^https?://')
);

CREATE INDEX IF NOT EXISTS idx_portfolio_projects_user_id
    ON portfolio_projects (user_id, sort_order, id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_portfolio_projects_user_internship
    ON portfolio_projects (user_id, internship_id)
    WHERE internship_id IS NOT NULL;

-- 2. Media. IMAGE rows are uploads (max 6 per project); EVIDENCE rows are links to stored files.
CREATE TABLE IF NOT EXISTS portfolio_media (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL,
    type VARCHAR(10) NOT NULL,
    url VARCHAR(500) NOT NULL,
    caption VARCHAR(255),
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_portfolio_media_project
        FOREIGN KEY (project_id)
        REFERENCES portfolio_projects (id)
        ON DELETE CASCADE,
    CONSTRAINT chk_portfolio_media_type
        CHECK (type IN ('IMAGE', 'EVIDENCE'))
);

CREATE INDEX IF NOT EXISTS idx_portfolio_media_project_id
    ON portfolio_media (project_id, sort_order, id);
