-- Migration V36: Dev seed for self-assessment default template and historical demo comparison (DG-02).
-- Loaded only in the 'dev' profile.
-- candidate1 (user_id = 1) is left with zero self_assessments so first-time submission can be tested.
-- candidate2 (user_id = 2) gets one historical assessment (10 days ago) covering OVER, UNDER, MATCH (gap = +15),
-- and self-only skills so all comparison states and re-submission are immediately testable.

-- 1. Default self-assessment template
INSERT INTO evaluation_templates (
    name,
    position,
    context,
    active,
    created_at,
    updated_at
)
SELECT
    'Tự đánh giá năng lực – Mặc định' AS name,
    'DEFAULT' AS position,
    'SELF_ASSESSMENT' AS context,
    TRUE AS active,
    NOW() AS created_at,
    NOW() AS updated_at
WHERE NOT EXISTS (
    SELECT 1
    FROM evaluation_templates AS existing
    WHERE existing.position = 'DEFAULT'
      AND existing.context = 'SELF_ASSESSMENT'
)
ON CONFLICT (name, context) DO NOTHING;

SELECT setval(
    'evaluation_templates_id_seq',
    COALESCE((SELECT MAX(id) FROM evaluation_templates), 1)
);

-- 2. Criteria for DEFAULT self-assessment template (total weight = 100%)
INSERT INTO evaluation_criteria (template_id, skill_id, description, weight)
SELECT
    t.id AS template_id,
    s.id AS skill_id,
    c.description,
    c.weight
FROM evaluation_templates AS t
CROSS JOIN (
    VALUES
        ('JAVA', 'Tự đánh giá kiến thức Java Core, OOP và Collections.', 30.00),
        ('SPRING_BOOT', 'Tự đánh giá khả năng sử dụng Spring Boot, Dependency Injection và xây dựng REST API.', 25.00),
        ('SQL', 'Tự đánh giá kiến thức cơ sở dữ liệu, thiết kế bảng và truy vấn SQL.', 20.00),
        ('GIT', 'Tự đánh giá khả năng sử dụng Git, quản lý branch và xử lý merge.', 10.00),
        ('TEAMWORK', 'Tự đánh giá khả năng làm việc nhóm và phối hợp với các thành viên.', 15.00)
) AS c (skill_code, description, weight)
INNER JOIN skills AS s ON c.skill_code = s.code
WHERE t.position = 'DEFAULT'
  AND t.context = 'SELF_ASSESSMENT'
  AND t.active = TRUE
ON CONFLICT (template_id, skill_id) DO NOTHING;

SELECT setval(
    'evaluation_criteria_id_seq',
    COALESCE((SELECT MAX(id) FROM evaluation_criteria), 1)
);

-- 3. Historical self-assessment for candidate2 (user_id = 2, > 7 days ago) + matching SELF skill_evidences
WITH inserted_sa AS (
    INSERT INTO self_assessments (user_id, template_id, submitted_at)
    SELECT
        2 AS user_id,
        t.id AS template_id,
        NOW() - INTERVAL '10 days' AS submitted_at
    FROM evaluation_templates AS t
    WHERE t.position = 'DEFAULT'
      AND t.context = 'SELF_ASSESSMENT'
      AND t.active = TRUE
      AND NOT EXISTS (
          SELECT 1
          FROM self_assessments AS existing
          WHERE existing.user_id = 2
      )
    ORDER BY t.id ASC
    LIMIT 1
    RETURNING id, submitted_at
),

inserted_scores AS (
    INSERT INTO self_assessment_scores (assessment_id, skill_id, score, note)
    SELECT
        sa.id AS assessment_id,
        s.id AS skill_id,
        v.score,
        v.note
    FROM inserted_sa AS sa
    CROSS JOIN (
        VALUES
            ('JAVA', 85, 'Đã làm bài tập Java Core nhưng cần cải thiện hiệu năng.'),
            ('SPRING_BOOT', 70, 'Đã tự học Spring Boot và xây dựng CRUD API cơ bản.'),
            ('SQL', 60, 'Nắm được truy vấn JOIN và thiết kế bảng cơ bản.'),
            ('GIT', 95, 'Thành thạo Git branching, rebase và xử lý xung đột.'),
            ('TEAMWORK', 55, 'Cần chủ động giao tiếp và trao đổi hơn khi làm việc nhóm.')
    ) AS v (skill_code, score, note)
    INNER JOIN skills AS s ON v.skill_code = s.code
    ON CONFLICT (assessment_id, skill_id) DO NOTHING
    RETURNING skill_id, score
)

INSERT INTO skill_evidences (
    user_id,
    skill_id,
    source,
    source_ref,
    title,
    score,
    weight,
    recorded_at,
    verified
)
SELECT
    2 AS user_id,
    s.id AS skill_id,
    'SELF' AS source,
    NULL AS source_ref,
    'Tự đánh giá' AS title,
    v.score,
    1 AS weight,
    sa.submitted_at AS recorded_at,
    FALSE AS verified
FROM inserted_sa AS sa
CROSS JOIN (
    VALUES
        ('JAVA', 85),
        ('SPRING_BOOT', 70),
        ('SQL', 60),
        ('GIT', 95),
        ('TEAMWORK', 55)
) AS v (skill_code, score)
INNER JOIN skills AS s ON v.skill_code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM skill_evidences AS existing_ev
    WHERE existing_ev.user_id = 2
      AND existing_ev.skill_id = s.id
      AND existing_ev.source = 'SELF'
      AND existing_ev.recorded_at = sa.submitted_at
);

SELECT setval(
    'self_assessments_id_seq',
    COALESCE((SELECT MAX(id) FROM self_assessments), 1)
);

SELECT setval(
    'self_assessment_scores_id_seq',
    COALESCE((SELECT MAX(id) FROM self_assessment_scores), 1)
);

SELECT setval(
    'skill_evidences_id_seq',
    COALESCE((SELECT MAX(id) FROM skill_evidences), 1)
);
