-- Dev seed V50: Profile visibility sample data (HS-05)
-- Development only. candidate2 is public (see V32) and is already approved, so a recruiter sees
-- that profile. candidate1 stays PRIVATE, and candidate3 has a REJECTED review so the UI can show
-- the rejection reason and the resubmit path.

UPDATE candidate_profiles
SET visibility = 'PUBLIC', is_public = TRUE, consent_at = NOW() - INTERVAL '11 days'
WHERE user_id = 2;

UPDATE candidate_profiles
SET visibility = 'REJECTED',
    consent_at = NOW() - INTERVAL '6 days',
    is_public = TRUE
WHERE user_id = 3;

INSERT INTO profile_reviews (user_id, action, reason, actor_id, created_at)
SELECT
    seed.user_id,
    seed.action,
    seed.reason,
    seed.actor_id,
    seed.created_at
FROM (
    VALUES
        (2, 'SUBMIT', NULL::VARCHAR(500), 2, NOW() - INTERVAL '11 days'),
        (2, 'APPROVE', NULL::VARCHAR(500), 7, NOW() - INTERVAL '10 days'),
        (3, 'SUBMIT', NULL::VARCHAR(500), 3, NOW() - INTERVAL '6 days'),
        (3, 'REJECT', 'Mô tả dự án còn sơ sài, vui lòng bổ sung vai trò và kết quả cụ thể.'::VARCHAR(500), 7, NOW() - INTERVAL '5 days')
) AS seed (user_id, action, reason, actor_id, created_at)
WHERE NOT EXISTS (
    SELECT 1
    FROM profile_reviews AS existing
    WHERE existing.user_id = seed.user_id
        AND existing.action = seed.action
        AND existing.actor_id = seed.actor_id
);
