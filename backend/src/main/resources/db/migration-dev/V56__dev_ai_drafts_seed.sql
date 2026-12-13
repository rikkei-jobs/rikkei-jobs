-- Dev seed V56: AI-02 CV draft history sample for candidate1 (user 1).
-- Development only. Gives the HS-04 compare dialog a ready-made history: one ACCEPTED summary
-- draft and one DISCARDED project draft whose warnings show fabricated facts being flagged.
-- These rows are historical records; the CV and profile content are untouched.

INSERT INTO ai_drafts (user_id, cv_id, section, project_id, target_job_id, input_snapshot, output, warnings, status, created_at)
SELECT
    seed.user_id,
    cv.id,
    seed.section,
    CASE WHEN seed.section = 'PROJECT' THEN project.id END AS project_id,
    seed.target_job_id,
    seed.input_snapshot,
    seed.output,
    seed.warnings,
    seed.status,
    seed.created_at
FROM (
    VALUES
        (
            1,
            'hs04-dev-cand1-backend-token-01',
            'SUMMARY',
            NULL::BIGINT,
            1::BIGINT,
            '{"snapshot": {"section": "SUMMARY", "currentText": "Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.", "headline": "Lập trình viên Backend", "targetPosition": "Java Backend Fresher", "skills": [{"code": "JAVA", "name": "Lập trình Java", "score": 85, "level": "ADVANCED", "verified": true}, {"code": "SPRING_BOOT", "name": "Framework Spring Boot", "score": 75, "level": "ADVANCED", "verified": true}, {"code": "SQL", "name": "Cơ sở dữ liệu & SQL", "score": 80, "level": "ADVANCED", "verified": true}, {"code": "GIT", "name": "Quản lý phiên bản Git", "score": 90, "level": "EXPERT", "verified": true}, {"code": "REST_API", "name": "Thiết kế API RESTful", "score": 70, "level": "ADVANCED", "verified": true}, {"code": "OOP", "name": "Lập trình hướng đối tượng", "score": 82, "level": "ADVANCED", "verified": true}]}, "jobSkills": [{"code": "JAVA", "name": "Lập trình Java", "requiredLevel": 75, "mandatory": true}, {"code": "SPRING_BOOT", "name": "Framework Spring Boot", "requiredLevel": 70, "mandatory": true}, {"code": "SQL", "name": "Cơ sở dữ liệu & SQL", "requiredLevel": 60, "mandatory": true}]}'::JSONB,
            'Lập trình viên Backend với nền tảng Java, Spring Boot và SQL, đã xây dựng REST API trên nền tảng kiến thức OOP vững vàng.',
            '[{"kind": "UNSUPPORTED_CLAIM", "value": "Kubernetes"}]'::JSONB,
            'ACCEPTED',
            '2026-11-20 09:15:00+07'::TIMESTAMPTZ
        ),
        (
            1,
            'hs04-dev-cand1-frontend-token-02',
            'PROJECT',
            NULL::BIGINT,
            4::BIGINT,
            '{"snapshot": {"section": "PROJECT", "currentText": "Ứng dụng web giúp sinh viên theo dõi chi tiêu hằng tháng, có biểu đồ và phân loại danh mục.", "headline": "Lập trình viên Backend", "targetPosition": "Frontend ReactJS Fresher", "skills": [{"code": "HTML_CSS", "name": "Giao diện web HTML5 & CSS3", "score": 70, "level": "ADVANCED", "verified": true}, {"code": "JAVASCRIPT", "name": "Lập trình JavaScript", "score": 70, "level": "ADVANCED", "verified": true}, {"code": "REACTJS", "name": "Thư viện ReactJS", "score": 68, "level": "INTERMEDIATE", "verified": true}], "project": {"id": null, "name": "Ứng dụng quản lý chi tiêu", "role": "Fullstack Developer", "techStack": "React, TypeScript, Node.js", "description": "Ứng dụng web giúp sinh viên theo dõi chi tiêu hằng tháng, có biểu đồ và phân loại danh mục.", "verified": false}}, "jobSkills": [{"code": "JAVASCRIPT", "name": "Lập trình JavaScript", "requiredLevel": 65, "mandatory": true}, {"code": "HTML_CSS", "name": "Giao diện web HTML5 & CSS3", "requiredLevel": 60, "mandatory": true}, {"code": "REACTJS", "name": "Thư viện ReactJS", "requiredLevel": 70, "mandatory": true}]}'::JSONB,
            'Phát triển giao diện React với TypeScript, phục vụ hơn 500 người dùng mỗi tháng.',
            '[{"kind": "NUMERIC_CLAIM", "value": "500"}]'::JSONB,
            'DISCARDED',
            '2026-11-20 10:02:00+07'::TIMESTAMPTZ
        )
) AS seed (user_id, token, section, project_id, target_job_id, input_snapshot, output, warnings, status, created_at)
INNER JOIN cvs AS cv ON seed.token = cv.public_token
LEFT JOIN LATERAL (
    SELECT pp.id
    FROM portfolio_projects AS pp
    WHERE pp.user_id = seed.user_id
        AND pp.source = 'PERSONAL'
    ORDER BY pp.sort_order, pp.id
    LIMIT 1
) AS project ON seed.section = 'PROJECT'
WHERE NOT EXISTS (SELECT 1 FROM ai_drafts);

SELECT setval('ai_drafts_id_seq', COALESCE((SELECT MAX(id) FROM ai_drafts), 1));
