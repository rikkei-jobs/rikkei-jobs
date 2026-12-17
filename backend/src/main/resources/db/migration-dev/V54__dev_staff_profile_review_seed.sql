-- Dev seed V54: Staff profile review audit trail sample data (HS-06)
-- Development only. Preserves V50 visibility states (candidate1=PRIVATE, candidate2=PUBLIC,
-- candidate3=REJECTED) and adds no users so visibility/CV/evaluation suites remain deterministic.
-- Seeds one historical profile_edits sample row for candidate2 (matching V32 summary).

INSERT INTO profile_edits (user_id, field, old_value, new_value, reason, staff_id, created_at)
SELECT
    seed.user_id,
    seed.field,
    seed.old_value,
    seed.new_value,
    seed.reason,
    seed.staff_id,
    seed.created_at
FROM (
    VALUES
        (
            2,
            'SUMMARY',
            'Sinh viên năm cuối, có nền tảng lập trình.'::TEXT,
            'Sinh viên kỹ sư phần mềm, tập trung vào React và TypeScript.'::TEXT,
            'Sửa lại phần giới thiệu cho rõ trọng tâm chuyên môn.'::VARCHAR(500),
            7,
            NOW() - INTERVAL '9 days'
        )
) AS seed (user_id, field, old_value, new_value, reason, staff_id, created_at)
WHERE NOT EXISTS (
    SELECT 1
    FROM profile_edits
);

SELECT setval(
    'profile_edits_id_seq',
    COALESCE((SELECT MAX(id) FROM profile_edits), 1)
);
