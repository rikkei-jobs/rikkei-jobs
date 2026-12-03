-- Dev seed V34: Portfolio sample data (HS-03)
-- Development only. There is no internship dev seed yet, so this file creates one verified IOC
-- internship for candidate1 first and then references it from the IOC portfolio project.

INSERT INTO internships (user_id, batch_id, batch_name, group_name, topic_name, mentor_email, start_date, end_date, final_score)
SELECT
    seed.user_id,
    seed.batch_id,
    seed.batch_name,
    seed.group_name,
    seed.topic_name,
    seed.mentor_email,
    seed.start_date,
    seed.end_date,
    seed.final_score
FROM (
    VALUES
        (1, 'IOC-JB-2026-09', 'IOC Java Backend 09/2026', 'Nhóm Java 01', 'Hệ thống quản lý đơn hàng', 'mentor1@rikkeijobs.test', DATE '2026-09-01', DATE '2026-12-15', 8.5)
) AS seed (user_id, batch_id, batch_name, group_name, topic_name, mentor_email, start_date, end_date, final_score)
WHERE
    NOT EXISTS (
        SELECT 1
        FROM internships
        WHERE user_id = 1 AND batch_id = 'IOC-JB-2026-09'
    );

INSERT INTO portfolio_projects (user_id, source, internship_id, name, role, description, tech_stack, repo_url, demo_url, start_date, end_date, visible, sort_order)
SELECT
    seed.user_id,
    seed.source,
    ioc.id,
    seed.name,
    seed.role,
    seed.description,
    seed.tech_stack,
    seed.repo_url,
    seed.demo_url,
    seed.start_date,
    seed.end_date,
    seed.visible,
    seed.sort_order
FROM (
    VALUES
        (1, 'IOC'::VARCHAR(10), 'IOC Java Backend 09/2026'::VARCHAR(200), 'Backend Developer'::VARCHAR(150), 'Xây dựng API quản lý đơn hàng bằng Spring Boot trong đợt thực tập IOC, phụ trách thiết kế bảng và viết kiểm thử tích hợp.'::TEXT, 'Java, Spring Boot, PostgreSQL'::VARCHAR(500), 'https://github.com/rikkeijobs-demo/ioc-backend'::VARCHAR(500), NULL::VARCHAR(500), DATE '2026-09-01', DATE '2026-12-15', TRUE, 0),
        (1, 'PERSONAL', 'Ứng dụng quản lý chi tiêu', 'Fullstack Developer', 'Ứng dụng web giúp sinh viên theo dõi chi tiêu hằng tháng, có biểu đồ và phân loại danh mục.', 'React, TypeScript, Node.js', 'https://github.com/rikkeijobs-demo/spending-tracker', 'https://spending-demo.example.com', DATE '2026-05-01', DATE '2026-08-30', TRUE, 1),
        (2, 'PERSONAL', 'Trang thư viện ảnh', 'Frontend Developer', 'Trang web hiển thị và tìm kiếm ảnh theo thẻ, tối ưu theo màn hình nhỏ.', 'React, CSS, Vite', NULL, NULL, DATE '2026-03-01', DATE '2026-06-30', TRUE, 0)
) AS seed (user_id, source, name, role, description, tech_stack, repo_url, demo_url, start_date, end_date, visible, sort_order)
LEFT JOIN internships AS ioc
    ON seed.user_id = ioc.user_id
    AND seed.source = 'IOC'
    AND ioc.batch_id = 'IOC-JB-2026-09'
WHERE
    -- IOC rows need the verified internship; without it internship_id would be NULL and the
    -- chk_portfolio_projects_internship check would abort the migration.
    (seed.source <> 'IOC' OR ioc.id IS NOT NULL)
    AND NOT EXISTS (
        SELECT 1
        FROM portfolio_projects AS existing
        WHERE existing.user_id = seed.user_id AND existing.name = seed.name
    );

INSERT INTO portfolio_media (project_id, type, url, caption, sort_order)
SELECT
    project.id,
    'IMAGE' AS type,
    '/api/v1/files/' || project.id AS url,
    'Ảnh minh hoạ dự án' AS caption,
    0 AS sort_order
FROM portfolio_projects AS project
WHERE
    project.user_id IN (1, 2)
    AND NOT EXISTS (
        SELECT 1
        FROM portfolio_media AS existing
        WHERE existing.project_id = project.id
    );
