-- Migration V32: Dev seed for DG-03 competency demo data.
-- Loaded only in the 'dev' profile.
-- Creates verified evidence for the demo candidate (user_id = 1).
-- score_weights and badges are already seeded by V31.
-- skill_scores are calculated by SkillRecomputeService.
-- user_badges are created/revoked by BadgeEvaluationService after recompute.
-- score_adjustments are audit records and must be created through the admin API.

-- =========================================================
-- 1. ENSURE DEMO CANDIDATE AND SKILL CATALOG EXIST
-- =========================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users WHERE id = 1) THEN
        RAISE EXCEPTION
            'DG-03 dev seed requires users.id = 1. Update the demo user ID in this migration.';
END IF;

    IF NOT EXISTS (SELECT 1 FROM skills) THEN
        RAISE EXCEPTION
            'DG-03 dev seed requires skills to be seeded first.';
END IF;
END
$$;

-- =========================================================
-- 2. SEED VERIFIED EVIDENCE FOR EVERY EXISTING SKILL
-- =========================================================
-- Each skill receives one evidence item from each DG-03 source.
-- Evidence weight = 1.00; source weights are read from score_weights (V31).

INSERT INTO skill_evidences (
    user_id,
    skill_id,
    source,
    source_ref,
    title,
    score,
    weight,
    recorded_at,
    verified,
    external_record_id
)
SELECT
    1,
    s.id,
    demo.source,
    demo.source_ref || '-SKILL-' || s.id,
    demo.title,
    demo.score,
    demo.evidence_weight,
    NOW() - INTERVAL '30 days',
    TRUE,
    NULL
FROM skills s
    CROSS JOIN (
    VALUES
    (
    'LMS',
    'DG03-DEMO-LMS',
    'DG-03 Demo - Hoàn thành khóa học LMS',
    88.00::NUMERIC,
    1.00::NUMERIC
    ),
    (
    'EXAM',
    'DG03-DEMO-EXAM',
    'DG-03 Demo - Kết quả bài kiểm tra',
    82.00::NUMERIC,
    1.00::NUMERIC
    ),
    (
    'INTERNSHIP',
    'DG03-DEMO-INTERNSHIP',
    'DG-03 Demo - Kết quả thực tập',
    86.00::NUMERIC,
    1.00::NUMERIC
    ),
    (
    'MENTOR',
    'DG03-DEMO-MENTOR',
    'DG-03 Demo - Đánh giá xác thực từ mentor',
    90.00::NUMERIC,
    1.00::NUMERIC
    )
    ) AS demo(source, source_ref, title, score, evidence_weight)
WHERE NOT EXISTS (
    SELECT 1
    FROM skill_evidences existing
    WHERE existing.user_id = 1
  AND existing.skill_id = s.id
  AND existing.source = demo.source
  AND existing.source_ref = demo.source_ref || '-SKILL-' || s.id
    );

-- =========================================================
-- 3. RECOMPUTE AFTER MIGRATION
-- =========================================================
-- Run manually with an authenticated demo candidate:
-- POST /api/v1/profiles/me/skills/recompute
--
-- This will:
-- 1. Recalculate source-level skill scores.
-- 2. Recalculate composite verified scores.
-- 3. Evaluate and grant/revoke badges.
--
-- Do not insert directly into skill_scores or user_badges.
-- Do not fabricate score_adjustments; use the admin API for real adjustments.

-- =========================================================
-- 3. ENSURE DG-03 BADGES EXIST
-- =========================================================
INSERT INTO badges (code, name, icon, rule)
VALUES
    (
        'JAVA_MASTER',
        'Java Thành thạo',
        'java',
        '{
            "type": "SKILL_SCORE",
            "skillCode": "JAVA",
            "minScore": 85,
            "minSources": 2
        }'::jsonb
    ),
    (
        'IOC_COMPLETED',
        'Hoàn thành IOC',
        'trophy',
        '{
            "type": "INTERNSHIP_FINAL_SCORE",
            "minScore": 7,
            "sourceCodePrefix": "IOC-JB-"
        }'::jsonb
    )
    ON CONFLICT (code) DO UPDATE
                              SET
                                  name = EXCLUDED.name,
                              icon = EXCLUDED.icon,
                              rule = EXCLUDED.rule;
