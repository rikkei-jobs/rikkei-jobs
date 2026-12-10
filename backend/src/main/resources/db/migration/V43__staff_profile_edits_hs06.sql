-- Migration V43: Staff profile correction audit trail (HS-06)
-- Module Candidate: profile_edits (new)
-- Cross-module references: user_id and staff_id are plain BIGINT scalars (no physical FK).
--
-- HS-06 lets STAFF correct only the candidate-written self-declared fields (headline, summary,
-- self-declared skill scores). Every correction carries a mandatory reason and preserves the
-- old and new values so the candidate and auditors can see exactly what changed. Verified
-- scores are never rewritten here; they stay owned by the mentor/exam recompute path.

CREATE TABLE IF NOT EXISTS profile_edits (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    field VARCHAR(40) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    reason VARCHAR(500) NOT NULL,
    staff_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_profile_edits_field
        CHECK (field IN ('HEADLINE', 'SUMMARY', 'SELF_SKILL')),
    CONSTRAINT chk_profile_edits_reason
        CHECK (LENGTH(TRIM(reason)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_profile_edits_user_id_created_at
    ON profile_edits (user_id, created_at DESC, id DESC);

-- Queue ordering/filtering stays on candidate_profiles: visibility + submission time first,
-- then the LMS-owned class/course columns used by the HS-06 queue filters.
CREATE INDEX IF NOT EXISTS idx_candidate_profiles_class_code
    ON candidate_profiles (visibility, class_code, consent_at, user_id);

CREATE INDEX IF NOT EXISTS idx_candidate_profiles_course_name
    ON candidate_profiles (visibility, course_name, consent_at, user_id);
