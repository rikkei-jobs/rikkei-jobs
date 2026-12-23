-- V72: Dev seed for IOC internship tasks and in-progress intern detail (TT-03).
-- Only loaded with the dev profile.
-- Preserves users = 9, evaluations = 3, and candidate2 = 0 internships.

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
    3,
    'IOC-JB-2026-09',
    'IOC Java Backend 09/2026',
    'Nhóm 2',
    'Hệ thống đặt lịch phòng họp',
    'mentor-ioc@rikkei.edu.vn',
    DATE '2026-09-07',
    DATE '2026-12-30',
    NULL,
    TIMESTAMPTZ '2026-10-25T09:00:00+07:00'
)
ON CONFLICT (user_id, batch_id) DO NOTHING;

INSERT INTO internship_tasks (
    internship_id,
    title,
    accepted_score,
    accepted_at
)
SELECT
    i.id,
    seed.title,
    seed.accepted_score,
    seed.accepted_at
FROM internships AS i
CROSS JOIN (
    VALUES
        (
            'API đặt phòng và kiểm trùng lịch',
            9.00,
            TIMESTAMPTZ '2026-09-25T17:00:00+07:00'
        ),
        (
            'Phân quyền quản trị phòng',
            8.00,
            TIMESTAMPTZ '2026-10-09T17:00:00+07:00'
        ),
        (
            'Báo cáo tần suất sử dụng phòng',
            8.50,
            TIMESTAMPTZ '2026-10-23T17:00:00+07:00'
        )
) AS seed (title, accepted_score, accepted_at)
WHERE i.user_id = 1 AND i.batch_id = 'IOC-JB-2026-09'
ON CONFLICT (internship_id, title) DO NOTHING;

INSERT INTO internship_tasks (
    internship_id,
    title,
    accepted_score,
    accepted_at
)
SELECT
    i.id,
    seed.title,
    seed.accepted_score,
    seed.accepted_at
FROM internships AS i
CROSS JOIN (
    VALUES
        (
            'Thiết kế schema thực tập IOC',
            8.50,
            TIMESTAMPTZ '2026-10-13T10:00:00+07:00'
        ),
        (
            'Xây dựng API chi tiết thực tập',
            9.00,
            TIMESTAMPTZ '2026-10-15T16:30:00+07:00'
        ),
        (
            'Viết kiểm thử tích hợp API',
            8.00,
            TIMESTAMPTZ '2026-10-21T14:00:00+07:00'
        )
) AS seed (title, accepted_score, accepted_at)
WHERE i.user_id = 3 AND i.batch_id = 'IOC-JB-2026-09'
ON CONFLICT (internship_id, title) DO NOTHING;

SELECT setval(
    'internships_id_seq',
    COALESCE((SELECT MAX(id) FROM internships), 1)
);

SELECT setval(
    'internship_tasks_id_seq',
    COALESCE((SELECT MAX(id) FROM internship_tasks), 1)
);
