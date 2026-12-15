-- Migration V60: Dev seed for the supplementary learning path (DT-03).
-- Loaded only in the 'dev' profile.
-- 1. candidate1 (user_id = 1):
--    - 1 ARCHIVED path (POSITION 2 FRONTEND_REACTJS_FRESHER, readiness_at_start = 20) + 1 PENDING step (REACTJS -> LMS-C-REACT-01).
--    - 1 ACTIVE path (POSITION 1 JAVA_BACKEND_FRESHER, readiness_at_start = 71) + 1 PENDING step (DOCKER -> LMS-C-DOCKER-01).
--    - Keeps 0 enrollments and 0 LMS external_records for candidate1 so DT-02 enrollment tests stay untouched.
-- 2. candidate2 (user_id = 2):
--    - 1 ACTIVE path (POSITION 1 JAVA_BACKEND_FRESHER, readiness_at_start = 14) + 1 DONE step (DOCKER -> LMS-C-DOCKER-01)
--      + 1 COMPLETED enrollment (LMS-C-DOCKER-01, progress = 100, score = 92.00).
--    - Keeps 0 LMS external_records and 0 extra skill_scores for candidate2 so self-assessment / CV / job-rec tests stay untouched.

INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status, created_at, updated_at)
SELECT
    1 AS user_id,
    'POSITION' AS target_type,
    2 AS target_id,
    20 AS readiness_at_start,
    'ARCHIVED' AS status,
    NOW() - INTERVAL '7 days' AS created_at,
    NOW() - INTERVAL '7 days' AS updated_at
WHERE NOT EXISTS (
    SELECT 1
    FROM learning_paths AS lp
    WHERE lp.user_id = 1
        AND lp.target_type = 'POSITION'
        AND lp.target_id = 2
        AND lp.status = 'ARCHIVED'
);

WITH c1_archived AS (
    SELECT lp.id
    FROM learning_paths AS lp
    WHERE lp.user_id = 1
        AND lp.target_type = 'POSITION'
        AND lp.target_id = 2
        AND lp.status = 'ARCHIVED'
    ORDER BY lp.id DESC
    LIMIT 1
)

INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id, status, done_at)
SELECT
    c1_archived.id AS path_id,
    1 AS step_order,
    skill.id AS skill_id,
    'LMS-C-REACT-01' AS lms_course_id,
    'PENDING' AS status,
    NULL AS done_at
FROM c1_archived
INNER JOIN skills AS skill ON skill.code = 'REACTJS'
ON CONFLICT (path_id, lms_course_id) DO NOTHING;

INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status)
VALUES (1, 'POSITION', 1, 71, 'ACTIVE')
ON CONFLICT (user_id) WHERE status = 'ACTIVE' DO NOTHING;

WITH c1_active AS (
    SELECT lp.id
    FROM learning_paths AS lp
    WHERE lp.user_id = 1 AND lp.status = 'ACTIVE'
    ORDER BY lp.id DESC
    LIMIT 1
)

INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id, status, done_at)
SELECT
    c1_active.id AS path_id,
    1 AS step_order,
    skill.id AS skill_id,
    'LMS-C-DOCKER-01' AS lms_course_id,
    'PENDING' AS status,
    NULL AS done_at
FROM c1_active
INNER JOIN skills AS skill ON skill.code = 'DOCKER'
ON CONFLICT (path_id, lms_course_id) DO NOTHING;

INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status)
VALUES (2, 'POSITION', 1, 14, 'ACTIVE')
ON CONFLICT (user_id) WHERE status = 'ACTIVE' DO NOTHING;

WITH c2_active AS (
    SELECT lp.id
    FROM learning_paths AS lp
    WHERE lp.user_id = 2 AND lp.status = 'ACTIVE'
    ORDER BY lp.id DESC
    LIMIT 1
)

INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id, status, done_at)
SELECT
    c2_active.id AS path_id,
    1 AS step_order,
    skill.id AS skill_id,
    'LMS-C-DOCKER-01' AS lms_course_id,
    'DONE' AS status,
    NOW() AS done_at
FROM c2_active
INNER JOIN skills AS skill ON skill.code = 'DOCKER'
ON CONFLICT (path_id, lms_course_id) DO NOTHING;

INSERT INTO enrollments (user_id, lms_course_id, skill_id, status, progress, score, completed_at)
SELECT
    2 AS user_id,
    'LMS-C-DOCKER-01' AS lms_course_id,
    skill.id AS skill_id,
    'COMPLETED' AS status,
    100 AS progress,
    92.00 AS score,
    NOW() AS completed_at
FROM skills AS skill
WHERE skill.code = 'DOCKER'
ON CONFLICT (user_id, lms_course_id) DO NOTHING;

SELECT setval(
    'learning_paths_id_seq',
    COALESCE((SELECT MAX(id) FROM learning_paths), 1));

SELECT setval(
    'learning_path_steps_id_seq',
    COALESCE((SELECT MAX(id) FROM learning_path_steps), 1));

SELECT setval(
    'enrollments_id_seq',
    COALESCE((SELECT MAX(id) FROM enrollments), 1));
