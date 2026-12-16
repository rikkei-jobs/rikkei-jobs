-- Migration V72: Dev Seed for Contact Requests and Access Logs (UT-03)
-- Only loaded in 'dev' profile.
-- Seeded accounts:
--   candidate1 (id=1): PRIVATE, applied to company 1 (job 1,6) and company 2 (job 2,8).
--   candidate2 (id=2): PUBLIC approved profile, 0 applications.
--   hr1 (id=4, company_id=1): pending contact request for candidate2 on job 1, plus 1 application access log for candidate1.

INSERT INTO contact_requests (
    id,
    company_id,
    user_id,
    job_id,
    requested_by,
    reason,
    status,
    reject_reason,
    reviewed_by,
    reviewed_at,
    version,
    created_at,
    updated_at
)
OVERRIDING SYSTEM VALUE
VALUES (
    1,
    1,
    2,
    1,
    4,
    'Ứng viên có điểm kỹ năng ReactJS và Java nổi bật, doanh nghiệp muốn liên hệ mời tham gia phỏng vấn trực tiếp.',
    'PENDING',
    NULL,
    NULL,
    NULL,
    0,
    NOW() - INTERVAL '4 hours',
    NOW() - INTERVAL '4 hours'
)
ON CONFLICT (id) DO NOTHING;

SELECT setval('contact_requests_id_seq', COALESCE((SELECT MAX(id) FROM contact_requests), 1));

INSERT INTO contact_access_logs (
    id,
    company_id,
    hr_id,
    user_id,
    via,
    created_at
)
OVERRIDING SYSTEM VALUE
VALUES (
    1,
    1,
    4,
    1,
    'APPLICATION',
    NOW() - INTERVAL '2 hours'
)
ON CONFLICT (id) DO NOTHING;

SELECT setval('contact_access_logs_id_seq', COALESCE((SELECT MAX(id) FROM contact_access_logs), 1));
