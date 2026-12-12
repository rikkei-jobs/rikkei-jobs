-- Migration V49: Candidate profile visibility workflow (HS-05)
-- Module Candidate: candidate_profiles (extended), profile_reviews (new)
-- Cross-module references: actor_id and user_id are plain BIGINT scalars (no physical FK).
--
-- Two independent flags gate recruiter visibility:
--   is_public  = the candidate's own intent to be public (HS-02, editable checkbox)
--   visibility = the review gate (HS-05): PRIVATE -> PENDING -> PUBLIC | REJECTED
-- A recruiter sees the profile only when BOTH are satisfied.

-- 1. Review state, consent timestamps and the audit trail.
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS visibility VARCHAR(10);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ;
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS consent_withdrawn_at TIMESTAMPTZ;
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;

-- Legacy opt-in is not staff approval. Existing profiles must explicitly enter the new workflow.
UPDATE candidate_profiles
SET visibility = 'PRIVATE', is_public = FALSE
WHERE visibility IS NULL;

ALTER TABLE candidate_profiles ALTER COLUMN visibility SET DEFAULT 'PRIVATE';
ALTER TABLE candidate_profiles ALTER COLUMN visibility SET NOT NULL;

ALTER TABLE candidate_profiles DROP CONSTRAINT IF EXISTS chk_candidate_profiles_visibility;
ALTER TABLE candidate_profiles
    ADD CONSTRAINT chk_candidate_profiles_visibility
    CHECK (visibility IN ('PRIVATE', 'PENDING', 'PUBLIC', 'REJECTED'));

CREATE INDEX IF NOT EXISTS idx_candidate_profiles_visibility
    ON candidate_profiles (visibility, consent_at, user_id);

CREATE INDEX IF NOT EXISTS idx_candidate_profiles_visibility_updated_at
    ON candidate_profiles (visibility, updated_at);

-- 2. Every transition is recorded with who did it and when.
CREATE TABLE IF NOT EXISTS profile_reviews (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    action VARCHAR(10) NOT NULL,
    reason VARCHAR(500),
    actor_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_profile_reviews_action
        CHECK (action IN ('SUBMIT', 'APPROVE', 'REJECT', 'WITHDRAW')),
    CONSTRAINT chk_profile_reviews_reject_reason
        CHECK (action <> 'REJECT' OR (reason IS NOT NULL AND LENGTH(TRIM(reason)) > 0))
);

CREATE INDEX IF NOT EXISTS idx_profile_reviews_user_id_created_at
    ON profile_reviews (user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_profile_reviews_latest_rejection
    ON profile_reviews (user_id, action, created_at DESC, id DESC);
