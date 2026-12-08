
-- Migration V31: Composite Competency Score and Verified Badges
-- Module Candidate: score_weights, badges, user_badges, score_adjustments.
-- Cross-module references: user_id, skill_id, admin_id are plain BIGINT scalars.

-- =========================================================
-- 1. SCORE WEIGHTS
-- =========================================================

CREATE TABLE IF NOT EXISTS score_weights
(
    source VARCHAR(30) PRIMARY KEY,
    weight INTEGER NOT NULL,

    CONSTRAINT chk_score_weights_weight
    CHECK (weight >= 0)
    );

-- Default weights: LMS 30%, EXAM 20%, INTERNSHIP 25%, MENTOR 25%.

INSERT INTO score_weights (source, weight)
VALUES
    ('LMS', 30),
    ('EXAM', 20),
    ('INTERNSHIP', 25),
    ('MENTOR', 25)
    ON CONFLICT (source) DO NOTHING;


-- =========================================================
-- 2. BADGES
-- =========================================================

CREATE TABLE IF NOT EXISTS badges
(
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    name VARCHAR(150) NOT NULL,
    icon VARCHAR(255),
    rule JSONB NOT NULL,

    CONSTRAINT uq_badges_code
    UNIQUE (code)
    );

CREATE INDEX IF NOT EXISTS idx_badges_code
    ON badges (code);


-- =========================================================
-- 3. USER BADGES
-- =========================================================

CREATE TABLE IF NOT EXISTS user_badges
(
    user_id BIGINT NOT NULL,
    badge_id BIGINT NOT NULL,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,

    CONSTRAINT pk_user_badges
    PRIMARY KEY (user_id, badge_id, granted_at),

    CONSTRAINT fk_user_badges_badge
    FOREIGN KEY (badge_id)
    REFERENCES badges (id),

    CONSTRAINT chk_user_badges_revoked_at
    CHECK (revoked_at IS NULL OR revoked_at >= granted_at)
    );

CREATE INDEX IF NOT EXISTS idx_user_badges_user_id
    ON user_badges (user_id);

CREATE INDEX IF NOT EXISTS idx_user_badges_badge_id
    ON user_badges (badge_id);

CREATE INDEX IF NOT EXISTS idx_user_badges_active
    ON user_badges (user_id, badge_id)
    WHERE revoked_at IS NULL;


-- =========================================================
-- 4. SCORE ADJUSTMENTS
-- =========================================================

CREATE TABLE IF NOT EXISTS score_adjustments
(
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    skill_id BIGINT NOT NULL,
    old_score NUMERIC(5, 2),
    new_score NUMERIC(5, 2) NOT NULL,
    reason TEXT NOT NULL,
    admin_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    removed_at TIMESTAMPTZ,

    CONSTRAINT chk_score_adjustments_old_score
    CHECK (old_score IS NULL OR (old_score >= 0 AND old_score <= 100)),

    CONSTRAINT chk_score_adjustments_new_score
    CHECK (new_score >= 0 AND new_score <= 100),

    CONSTRAINT chk_score_adjustments_removed_at
    CHECK (removed_at IS NULL OR removed_at >= created_at)
    );

CREATE INDEX IF NOT EXISTS idx_score_adjustments_user_skill
    ON score_adjustments (user_id, skill_id);

CREATE INDEX IF NOT EXISTS idx_score_adjustments_admin_id
    ON score_adjustments (admin_id);

CREATE INDEX IF NOT EXISTS idx_score_adjustments_active
    ON score_adjustments (user_id, skill_id)
    WHERE removed_at IS NULL;
