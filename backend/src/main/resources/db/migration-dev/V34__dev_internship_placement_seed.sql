-- V34: Dev seed for internship demand and IOC placement tracking.
-- Only loaded with the dev profile.
-- Company 1 belongs to hr1@rikkeijobs.test.
-- Staff user 7 is staff1@rikkeijobs.test.

-- 1. Internship demand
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
VALUES (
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
       )
    ON CONFLICT (id) DO NOTHING;

SELECT setval(
           'jobs_id_seq',
           GREATEST(COALESCE((SELECT MAX(id) FROM jobs), 1), 13)
       );

-- 2. Applications:
-- Nguyễn Văn An: HIRED and already placed.
-- Trần Thị Bình: HIRED and waiting for placement.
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
        1,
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
        13,
        2,
        1,
        '/api/v1/me/applications/9/cv-snapshot',
        'Ứng tuyển chương trình thực tập Java Backend IOC.',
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

-- 3. Internship data synchronized from the supplied PM mock.
-- Nguyễn Văn An already belongs to IOC-JB-2026-09.
INSERT INTO internships (
    user_id,
    batch_id,
    batch_name,
    group_name,
    topic_name,
    mentor_email,
    start_date,
    end_date,
    final_score,
    synced_at
)
VALUES (
           1,
           'IOC-JB-2026-09',
           'IOC Java Backend 09/2026',
           'Nhóm 2',
           'Hệ thống đặt lịch phòng họp',
           'mentor1@rikkeijobs.test',
           '2026-09-07',
           '2026-10-30',
           8.5,
           NOW()
       )
    ON CONFLICT (user_id, batch_id) DO NOTHING;

-- 4. Internship tasks from the supplied PM mock.
INSERT INTO internship_tasks (
    internship_id,
    title,
    accepted_score,
    accepted_at
)
SELECT
    i.id,
    task.title,
    task.accepted_score,
    task.accepted_at
FROM internships i
         CROSS JOIN (
    VALUES
        (
            'API đặt phòng và kiểm trùng lịch',
            9.0::NUMERIC(5, 2),
            '2026-09-25 17:00:00+07'::TIMESTAMPTZ
        ),
        (
            'Phân quyền quản trị phòng',
            8.0::NUMERIC(5, 2),
            '2026-10-09 17:00:00+07'::TIMESTAMPTZ
        ),
        (
            'Báo cáo tần suất sử dụng phòng',
            8.5::NUMERIC(5, 2),
            '2026-10-23 17:00:00+07'::TIMESTAMPTZ
        )
) AS task(title, accepted_score, accepted_at)
WHERE i.user_id = 1
  AND i.batch_id = 'IOC-JB-2026-09'
    ON CONFLICT (internship_id, title) DO NOTHING;
