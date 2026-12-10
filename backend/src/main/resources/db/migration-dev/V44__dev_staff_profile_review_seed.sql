-- Dev seed V44: Staff profile review queue sample data (HS-06)
-- Development only. Builds on V36 (HS-05): candidate3 is REJECTED there; here candidate1 and
-- candidate3 are waiting in the PENDING queue and candidate2 is already PUBLIC.
-- candidate1 submitted earliest so the staff queue shows the oldest submission first.
-- The rejectedTimes values come from real profile_reviews REJECT rows seeded below.

UPDATE candidate_profiles
SET visibility = 'PENDING', is_public = TRUE, consent_at = NOW() - INTERVAL '2 days'
WHERE user_id = 1;

UPDATE candidate_profiles
SET visibility = 'PENDING', is_public = TRUE, consent_at = NOW() - INTERVAL '1 day'
WHERE user_id = 3;

INSERT INTO profile_reviews (user_id, action, reason, actor_id, created_at)
SELECT *
FROM (
    VALUES
        (1, 'SUBMIT', NULL::VARCHAR(500), 1, NOW() - INTERVAL '2 days'),
        (3, 'SUBMIT', NULL::VARCHAR(500), 3, NOW() - INTERVAL '1 day')
) AS seed (user_id, action, reason, actor_id, created_at)
WHERE NOT EXISTS (
    SELECT 1 FROM profile_reviews
    WHERE user_id IN (1, 3) AND action = 'SUBMIT' AND created_at > NOW() - INTERVAL '3 days'
);

-- One historical staff correction so the audit trail has a visible example in dev.
INSERT INTO profile_edits (user_id, field, old_value, new_value, reason, staff_id, created_at)
SELECT *
FROM (
    VALUES
        (2, 'SUMMARY', 'Sinh viên năm cuối, có nền tảng lập trình.'::TEXT,
         'Sinh viên kỹ sư phần mềm, tập trung vào React và TypeScript.'::TEXT,
         'Sửa lại phần giới thiệu cho rõ trọng tâm chuyên môn.'::VARCHAR(500),
         7, NOW() - INTERVAL '9 days')
) AS seed (user_id, field, old_value, new_value, reason, staff_id, created_at)
WHERE NOT EXISTS (SELECT 1 FROM profile_edits);
