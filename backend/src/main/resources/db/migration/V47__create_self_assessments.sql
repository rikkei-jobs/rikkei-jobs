-- Migration V47: Self Assessment (DG-02)
-- Module Assessment: evaluation_templates context widening, self_assessments, self_assessment_scores
-- Cross-module reference: user_id is a plain BIGINT scalar (no physical FK).
-- Intra-module references: template_id -> evaluation_templates(id), skill_id -> skills(id),
-- assessment_id -> self_assessments(id) with ON DELETE CASCADE.

-- 1. Widen evaluation_templates.context check constraint to allow SELF_ASSESSMENT
ALTER TABLE evaluation_templates
    DROP CONSTRAINT IF EXISTS chk_evaluation_templates_context;

ALTER TABLE evaluation_templates
    ADD CONSTRAINT chk_evaluation_templates_context
    CHECK (context IN ('INTERNSHIP', 'INTERVIEW', 'SELF_ASSESSMENT'));

-- 2. Candidate self-assessments
CREATE TABLE IF NOT EXISTS self_assessments (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    template_id BIGINT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_self_assessments_template
        FOREIGN KEY (template_id)
        REFERENCES evaluation_templates (id)
);

ALTER TABLE self_assessments
    DROP CONSTRAINT IF EXISTS uq_self_assessments_user_submitted;

CREATE INDEX IF NOT EXISTS idx_self_assessments_user_id
    ON self_assessments (user_id);

CREATE INDEX IF NOT EXISTS idx_self_assessments_template_id
    ON self_assessments (template_id);

CREATE INDEX IF NOT EXISTS idx_self_assessments_user_submitted
    ON self_assessments (user_id, submitted_at DESC);

-- 3. Scores per skill within a self-assessment
CREATE TABLE IF NOT EXISTS self_assessment_scores (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL,
    skill_id INTEGER NOT NULL,
    score INTEGER NOT NULL,
    note TEXT,

    CONSTRAINT fk_self_assessment_scores_assessment
        FOREIGN KEY (assessment_id)
        REFERENCES self_assessments (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_self_assessment_scores_skill
        FOREIGN KEY (skill_id)
        REFERENCES skills (id),
    CONSTRAINT uq_self_assessment_scores_assessment_skill
        UNIQUE (assessment_id, skill_id),
    CONSTRAINT chk_self_assessment_scores_score
        CHECK (score >= 0 AND score <= 100),
    CONSTRAINT chk_self_assessment_scores_note_length
        CHECK (note IS NULL OR char_length(note) <= 500)
);

CREATE INDEX IF NOT EXISTS idx_self_assessment_scores_assessment_id
    ON self_assessment_scores (assessment_id);

CREATE INDEX IF NOT EXISTS idx_self_assessment_scores_skill_id
    ON self_assessment_scores (skill_id);
