-- Migration V58: Dev seed for supplementary training and LMS enrollment (DT-02).
-- Loaded only in the 'dev' profile. Course ids mirror mock/data.json so the suggestion table and
-- the mock LMS catalogue stay aligned. level_from / level_to describe the proficiency band the
-- course is appropriate for (BASIC, INTERMEDIATE, ADVANCED, EXPERT).

-- 1. Skill -> LMS course suggestions with lesson hints and level bands
INSERT INTO skill_course_mappings (skill_id, lms_course_id, course_name, lesson_hint, level_from, level_to)
SELECT
    course.skill_id,
    course.lms_course_id,
    course.course_name,
    course.lesson_hint,
    course.level_from,
    course.level_to
FROM (
    SELECT
        skill.id AS skill_id,
        offering.lms_course_id,
        offering.course_name,
        offering.lesson_hint,
        offering.level_from,
        offering.level_to
    FROM (VALUES
        ('DOCKER', 'LMS-C-DOCKER-01', 'Docker căn bản',
            'Bài 1-3: image, container và vòng đời container; bài 4-5: Dockerfile và docker compose.',
            'BASIC', 'INTERMEDIATE'),
        ('LINUX', 'LMS-C-DOCKER-01', 'Docker căn bản',
            'Bài 1-3: image, container và vòng đời container; bài 4-5: Dockerfile và docker compose.',
            'BASIC', 'INTERMEDIATE'),
        ('JAVA', 'LMS-C-JAVA-02', 'Java nâng cao',
            'Bài 2: collections và generics; bài 4: xử lý luồng; bài 6: tối ưu hiệu năng.',
            'INTERMEDIATE', 'EXPERT'),
        ('OOP', 'LMS-C-JAVA-02', 'Java nâng cao',
            'Bài 2: collections và generics; bài 4: xử lý luồng; bài 6: tối ưu hiệu năng.',
            'INTERMEDIATE', 'EXPERT'),
        ('SQL', 'LMS-C-SQL-01', 'SQL thực hành',
            'Bài 1-4: SELECT, JOIN và hàm tổng hợp; bài 5: index và phân tích truy vấn.',
            'BASIC', 'INTERMEDIATE'),
        ('SPRING_BOOT', 'LMS-C-SPRING-01', 'Spring Boot từ cơ bản',
            'Bài 1-3: REST controller và dependency injection; bài 5: cấu hình và kiểm thử.',
            'BASIC', 'INTERMEDIATE'),
        ('REST_API', 'LMS-C-SPRING-01', 'Spring Boot từ cơ bản',
            'Bài 1-3: REST controller và dependency injection; bài 5: cấu hình và kiểm thử.',
            'BASIC', 'INTERMEDIATE'),
        ('REACTJS', 'LMS-C-REACT-01', 'ReactJS cơ bản',
            'Bài 2-4: component, props và state; bài 6: hooks và gọi API.',
            'BASIC', 'INTERMEDIATE'),
        ('JAVASCRIPT', 'LMS-C-REACT-01', 'ReactJS cơ bản',
            'Bài 2-4: component, props và state; bài 6: hooks và gọi API.',
            'BASIC', 'INTERMEDIATE'),
        ('GIT', 'LMS-C-GIT-01', 'Git cho người mới',
            'Bài 1-3: commit, branch và merge; bài 4: xử lý xung đột và pull request.',
            'BASIC', 'INTERMEDIATE')
    ) AS offering (skill_code, lms_course_id, course_name, lesson_hint, level_from, level_to)
    INNER JOIN skills AS skill ON offering.skill_code = skill.code
) AS course
ON CONFLICT (skill_id, lms_course_id) DO NOTHING;

SELECT setval(
    'skill_course_mappings_id_seq',
    COALESCE((SELECT MAX(id) FROM skill_course_mappings), 1));

-- 2. Course completion evidence: map each LMS course id to the skills it certifies.
-- Completion is recorded in external_records (source LMS, source_code = course id) so the regular
-- skill recompute keeps regenerating verified evidences instead of deleting them.
INSERT INTO skill_mappings (source, source_code, skill_id, weight)
SELECT
    mapping.source,
    mapping.source_code,
    skill.id,
    mapping.weight
FROM (VALUES
    ('LMS', 'LMS-C-JAVA-02', 'JAVA', 0.7),
    ('LMS', 'LMS-C-JAVA-02', 'OOP', 0.3),
    ('LMS', 'LMS-C-SQL-01', 'SQL', 1.0),
    ('LMS', 'LMS-C-SPRING-01', 'SPRING_BOOT', 0.7),
    ('LMS', 'LMS-C-SPRING-01', 'REST_API', 0.3),
    ('LMS', 'LMS-C-REACT-01', 'REACTJS', 0.7),
    ('LMS', 'LMS-C-REACT-01', 'JAVASCRIPT', 0.3),
    ('LMS', 'LMS-C-GIT-01', 'GIT', 1.0),
    ('LMS', 'LMS-C-DOCKER-01', 'DOCKER', 0.7),
    ('LMS', 'LMS-C-DOCKER-01', 'LINUX', 0.3)
) AS mapping (source, source_code, skill_code, weight)
INNER JOIN skills AS skill ON mapping.skill_code = skill.code
ON CONFLICT DO NOTHING;
