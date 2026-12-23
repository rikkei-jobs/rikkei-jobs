-- DN-07 demo data: two JDs of company 1 waiting in the staff moderation queue.
INSERT INTO jobs (
    title, company_id, company_name, location, city, status, deadline, description,
    quantity, created_by, created_at, updated_at
)
SELECT
    demo.title,
    c.id,
    c.name,
    'Hà Nội',
    'Hà Nội',
    'PENDING',
    NOW() + INTERVAL '45 days',
    demo.description,
    2,
    4,
    NOW(),
    NOW()
FROM companies AS c
CROSS JOIN (
    VALUES
    (
        'DN07 Demo - Java Backend Developer',
        'Phát triển dịch vụ REST với Spring Boot.'
    ),
    (
        'DN07 Demo - React Frontend Developer',
        'Xây dựng giao diện quản trị bằng React và TypeScript.'
    )
) AS demo (title, description)
WHERE c.id = 1;

INSERT INTO job_skills (job_id, skill_id, skill_code, required_level, mandatory)
SELECT
    j.id,
    s.id,
    s.code,
    60,
    TRUE
FROM jobs AS j
INNER JOIN skills AS s
    ON s.code = CASE
        WHEN j.title = 'DN07 Demo - Java Backend Developer' THEN 'JAVA'
        ELSE 'REACTJS'
    END
WHERE j.title LIKE 'DN07 Demo - %';
