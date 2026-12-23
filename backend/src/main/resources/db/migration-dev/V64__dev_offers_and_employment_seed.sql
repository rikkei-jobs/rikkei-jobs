-- Migration V64: Dev Seed for Offers & Employment Records (UT-07)
-- Only loaded in 'dev' profile. Attaches directly to existing V22 applications 4 (OFFER) and 5 (HIRED)
-- without inserting rows into applications or interview_rounds so V22/V24 counts stay untouched.

INSERT INTO offers (
    id,
    application_id,
    position,
    salary,
    start_date,
    work_location,
    note,
    response_deadline,
    status,
    responded_at,
    decline_reason,
    version,
    created_at,
    updated_at
)
VALUES
    (
        1,
        4,
        'Backend Engineer (Spring Boot)',
        '22.000.000 VND / tháng',
        CURRENT_DATE + 14,
        'Tầng 10, Tòa nhà AC, Duy Tân, Cầu Giấy, Hà Nội',
        'Thử việc 2 tháng hưởng 100% lương, phụ cấp ăn trưa và gửi xe.',
        NOW() + INTERVAL '5 days',
        'SENT',
        NULL,
        NULL,
        0,
        NOW() - INTERVAL '12 hours',
        NOW() - INTERVAL '12 hours'
    ),
    (
        2,
        5,
        'Frontend Developer (ReactJS)',
        '18.000.000 VND / tháng',
        CURRENT_DATE + 7,
        'Tầng 5, CMC Tower, Duy Tân, Hà Nội',
        'Đã thống nhất lộ trình onboard cùng nhóm Frontend.',
        NOW() + INTERVAL '2 days',
        'ACCEPTED',
        NOW() - INTERVAL '5 days',
        NULL,
        1,
        NOW() - INTERVAL '8 days',
        NOW() - INTERVAL '5 days'
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval('offers_id_seq', COALESCE((SELECT MAX(id) FROM offers), 1));

INSERT INTO employment_records (
    id,
    user_id,
    company_id,
    job_id,
    application_id,
    position,
    start_date,
    confirmed_at,
    version,
    created_at,
    updated_at
)
VALUES
    (
        1,
        1,
        4,
        4,
        5,
        'Frontend Developer (ReactJS)',
        CURRENT_DATE + 7,
        NULL,
        0,
        NOW() - INTERVAL '5 days',
        NOW() - INTERVAL '5 days'
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval('employment_records_id_seq', COALESCE((SELECT MAX(id) FROM employment_records), 1));
