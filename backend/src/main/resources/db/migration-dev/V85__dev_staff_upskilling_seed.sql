-- Migration V85: Dev seed for staff upskilling monitoring (DT-04).
-- Loaded only in the 'dev' profile.
-- Profiles come from V32: user 1+3 are class KS25-CNTT1 / course K25, user 2 is KS25-CNTT2 / K25.
-- 1. candidate1 (user_id = 1): target JAVA_BACKEND_FRESHER (position 1, same as the ACTIVE path
--    seeded in V60) and deliberately ZERO enrollments, preserving the V60 invariant that the
--    DT-02 enrollment suites start from an empty enrollment list for candidate1.
-- 2. candidate2 (user_id = 2): enrollment Java IN_PROGRESS 60% score 75.00. The Docker COMPLETED
--    enrollment is already seeded by V60 and stays untouched. No target is seeded for candidate2:
--    the DG-02 self-assessment comparison expects the DEFAULT position when no target is saved,
--    and DT-04 must not change that behaviour.
-- 3. candidate3 (user_id = 3): enrollments SQL IN_PROGRESS 45% and Git ENROLLED, but deliberately
--    no target and no learning path, preserving the DT-03 "no target / no path -> 404" behaviour.

INSERT INTO candidate_targets (user_id, position_id, chosen_at)
VALUES (1, 1, NOW())
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO enrollments (user_id, lms_course_id, skill_id, status, progress, score, enrolled_at, completed_at, updated_at)
SELECT
    seed.user_id,
    seed.lms_course_id,
    skill.id,
    seed.status,
    seed.progress,
    seed.score,
    NOW(),
    NULL,
    NOW()
FROM (VALUES
    (3, 'LMS-C-SQL-01', 'SQL', 'IN_PROGRESS', 45, NULL::NUMERIC),
    (3, 'LMS-C-GIT-01', 'GIT', 'ENROLLED', 0, NULL::NUMERIC),
    (2, 'LMS-C-JAVA-02', 'JAVA', 'IN_PROGRESS', 60, 75.00::NUMERIC)
) AS seed (user_id, lms_course_id, skill_code, status, progress, score)
INNER JOIN skills AS skill ON skill.code = seed.skill_code
ON CONFLICT (user_id, lms_course_id) DO NOTHING;

SELECT setval(
    'enrollments_id_seq',
    COALESCE((SELECT MAX(id) FROM enrollments), 1));
