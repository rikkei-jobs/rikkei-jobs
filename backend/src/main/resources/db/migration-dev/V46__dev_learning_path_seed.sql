-- Migration V46: Dev seed for the supplementary learning path (DT-03).
-- Loaded only in the 'dev' profile. Seeds one ACTIVE path for candidate1 against target position 1
-- (Java Backend Fresher) whose DT-01 gap is CLEAN_CODE 60 and DOCKER 60: step 1 is the mapped Docker
-- course, already completed through DT-02 (progress 100, score 92), so the path shows 0% -> 50%
-- completion once GET /me/learning-path derives the step status from the enrollment. The CLEAN_CODE
-- skill has no course mapping, so it never becomes a step (same rule as POST generation).

INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status)
VALUES (1, 'POSITION', 1, 71, 'ACTIVE')
ON CONFLICT (user_id) WHERE status = 'ACTIVE' DO NOTHING;

WITH active_path AS (
    SELECT id FROM learning_paths WHERE user_id = 1 AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1
)
INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id, status, done_at)
SELECT active_path.id, 1, skill.id, 'LMS-C-DOCKER-01', 'DONE', NOW()
FROM active_path
INNER JOIN skills AS skill ON skill.code = 'DOCKER'
ON CONFLICT (path_id, lms_course_id) DO NOTHING;

INSERT INTO enrollments (user_id, lms_course_id, skill_id, status, progress, score, completed_at)
SELECT 1, 'LMS-C-DOCKER-01', skill.id, 'COMPLETED', 100, 92.00, NOW()
FROM skills AS skill
WHERE skill.code = 'DOCKER'
ON CONFLICT (user_id, lms_course_id) DO NOTHING;

SELECT setval(
    'learning_paths_id_seq',
    COALESCE((SELECT MAX(id) FROM learning_paths), 1));

SELECT setval(
    'learning_path_steps_id_seq',
    COALESCE((SELECT MAX(id) FROM learning_path_steps), 1));
