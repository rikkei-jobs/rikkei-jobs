-- Migration V37: Candidate CV builder (HS-04)
-- Module Candidate: cvs, cv_sections
-- Cross-module references: user_id is a plain BIGINT scalar (no physical FK to identity.users).
-- Intra-module reference: cv_sections.cv_id references cvs(id) with ON DELETE CASCADE.
--
-- A CV stores only the selection the candidate made (which sections and which profile items);
-- the content itself (profile, skills, educations, certificates, portfolio, internships) is read
-- from the live tables every time the CV is previewed or exported, so editing the profile is
-- reflected on the next PDF download without duplicating data.

CREATE TABLE IF NOT EXISTS cvs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    name VARCHAR(120) NOT NULL,
    target_position VARCHAR(200),
    template VARCHAR(20) NOT NULL DEFAULT 'RIKKEI',
    public_token VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_cvs_template CHECK (template IN ('RIKKEI')),
    CONSTRAINT chk_cvs_public_token CHECK (public_token ~ '^[A-Za-z0-9_-]{20,64}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cvs_public_token ON cvs (public_token);
CREATE INDEX IF NOT EXISTS idx_cvs_user_id ON cvs (user_id, id);

-- One row per section of a CV. item_ids selects individual profile items (educations,
-- certificates, portfolio projects, skill ids); an empty array means "every item of the section".
CREATE TABLE IF NOT EXISTS cv_sections (
    id BIGSERIAL PRIMARY KEY,
    cv_id BIGINT NOT NULL,
    section VARCHAR(20) NOT NULL,
    item_ids JSONB NOT NULL DEFAULT '[]'::JSONB,
    sort_order INT NOT NULL DEFAULT 0,
    included BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_cv_sections_cv
        FOREIGN KEY (cv_id)
        REFERENCES cvs (id)
        ON DELETE CASCADE,
    CONSTRAINT uq_cv_sections_cv_section UNIQUE (cv_id, section),
    CONSTRAINT chk_cv_sections_section
        CHECK (section IN ('SUMMARY', 'SKILLS', 'EDUCATION', 'PROJECTS', 'CERTIFICATES', 'INTERNSHIP')),
    CONSTRAINT chk_cv_sections_item_ids CHECK (jsonb_typeof(item_ids) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_cv_sections_cv_id ON cv_sections (cv_id, sort_order, id);
