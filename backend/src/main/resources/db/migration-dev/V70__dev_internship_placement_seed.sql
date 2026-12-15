-- V70: Dev seed for internship demand and IOC placement tracking (TT-02).
-- Only loaded with the dev profile.
-- Company 1 belongs to hr1@rikkeijobs.test; staff user 7 is staff1@rikkeijobs.test.
-- Uses candidate3 (user_id = 3) so candidate1 (7 apps), candidate2 (0 apps),
-- application_cv_snapshots (7 rows), internships (1 row), internship_tasks (0 rows),
-- and hr2 jobs ([2, 8, 12]) remain untouched.

INSERT INTO jobs (
    id,
    title,
    company_id,
    company_name,
    location,
    salary_range,
    status,
    deadline,
    description,
    type,
    preferred_batch,
    duration_weeks
)
VALUES
    (
        13,
        'Thực tập sinh Java Backend',
        1,
        'Công ty Cổ phần Công nghệ Nam Phương',
        'TP. Hồ Chí Minh',
        'Hỗ trợ thực tập',
        'APPROVED',
        '2027-12-31 23:59:59+07',
        'Tuyển thực tập sinh Java Backend tham gia chương trình IOC.',
        'INTERNSHIP',
        'IOC-JB-2026-12',
        12
    ),
    (
        14,
        'Thực tập sinh Backend IOC (Đợt 09/2026)',
        1,
        'Công ty Cổ phần Công nghệ Nam Phương',
        'TP. Hồ Chí Minh',
        'Hỗ trợ thực tập',
        'APPROVED',
        '2027-12-31 23:59:59+07',
        'Tuyển thực tập sinh Backend IOC phối hợp cùng mentor hướng dẫn.',
        'INTERNSHIP',
        'IOC-JB-2026-09',
        12
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval(
    'jobs_id_seq',
    GREATEST(COALESCE((SELECT MAX(id) FROM jobs), 1), 14)
);

INSERT INTO applications (
    id,
    job_id,
    user_id,
    cv_id,
    cv_snapshot_url,
    cover_letter,
    status,
    version,
    created_at,
    updated_at
)
VALUES
    (
        8,
        13,
        3,
        1,
        '/api/v1/me/applications/8/cv-snapshot',
        'Ứng tuyển chương trình thực tập Java Backend IOC.',
        'HIRED',
        4,
        NOW() - INTERVAL '10 days',
        NOW()
    ),
    (
        9,
        14,
        3,
        1,
        '/api/v1/me/applications/9/cv-snapshot',
        'Ứng tuyển chương trình thực tập Backend IOC (Đợt 09/2026).',
        'HIRED',
        4,
        NOW() - INTERVAL '5 days',
        NOW()
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval(
    'applications_id_seq',
    GREATEST(COALESCE((SELECT MAX(id) FROM applications), 1), 9)
);

INSERT INTO internship_placements (
    id,
    job_id,
    user_id,
    application_id,
    batch_id,
    status,
    placed_by,
    placed_at
)
VALUES (
    1,
    14,
    3,
    9,
    'IOC-JB-2026-09',
    'PLACED',
    7,
    NOW() - INTERVAL '3 days'
)
ON CONFLICT (id) DO NOTHING;

SELECT setval(
    'internship_placements_id_seq',
    GREATEST(COALESCE((SELECT MAX(id) FROM internship_placements), 1), 1)
);
