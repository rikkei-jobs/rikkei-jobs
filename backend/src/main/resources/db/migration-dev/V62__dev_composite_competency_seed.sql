-- Migration V62: Dev seed validation and historical adjustment sample for DG-03.
-- Loaded only in the 'dev' profile.
-- Preserves HS-01/DT-01/DT-02/DT-03 evidence, external_records, and visibility baselines.
-- DevSkillProfileBootstrap recomputes composite skill_scores and evaluates badges at startup.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users WHERE id = 1) THEN
        RAISE EXCEPTION 'DG-03 dev seed requires users.id = 1.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM users WHERE id = 8) THEN
        RAISE EXCEPTION 'DG-03 dev seed requires admin users.id = 8.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM skills WHERE code = 'JAVA') THEN
        RAISE EXCEPTION 'DG-03 dev seed requires skills catalog.';
    END IF;

    IF (SELECT COUNT(*) FROM score_weights) < 4 THEN
        RAISE EXCEPTION 'DG-03 dev seed requires default score_weights from V61.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM badges WHERE code = 'JAVA_MASTER')
        OR NOT EXISTS (SELECT 1 FROM badges WHERE code = 'IOC_COMPLETED') THEN
        RAISE EXCEPTION 'DG-03 dev seed requires JAVA_MASTER and IOC_COMPLETED badges from V61.';
    END IF;
END
$$;

-- Seed one closed historical adjustment for audit visibility without overriding candidate1 live scores.
INSERT INTO score_adjustments (
    id,
    user_id,
    skill_id,
    old_score,
    new_score,
    reason,
    admin_id,
    created_at,
    removed_at
)
SELECT
    1 AS id,
    1 AS user_id,
    s.id AS skill_id,
    79.07 AS old_score,
    86.00 AS new_score,
    'Điều chỉnh thử nghiệm trước khi đồng bộ lại dữ liệu chuẩn' AS reason,
    8 AS admin_id,
    NOW() - INTERVAL '20 days' AS created_at,
    NOW() - INTERVAL '19 days' AS removed_at
FROM skills AS s
WHERE s.code = 'JAVA'
ON CONFLICT (id) DO NOTHING;

SELECT setval('score_adjustments_id_seq', COALESCE((SELECT MAX(id) FROM score_adjustments), 1));
