-- Migration V66: Dev Seed for Interview Slots & Schedules (UT-06)
-- Only loaded in 'dev' profile. Attaches directly to existing V24 rounds 1 and 2
-- without inserting rows into applications, application_status_history, or interview_rounds.

INSERT INTO interview_slots (
    id,
    round_id,
    start_at,
    end_at,
    status,
    version,
    created_at,
    updated_at
)
VALUES
    (
        1,
        2,
        NOW() + INTERVAL '1 day',
        NOW() + INTERVAL '1 day' + INTERVAL '1 hour',
        'OPEN',
        0,
        NOW(),
        NOW()
    ),
    (
        2,
        2,
        NOW() + INTERVAL '2 days',
        NOW() + INTERVAL '2 days' + INTERVAL '1 hour',
        'OPEN',
        0,
        NOW(),
        NOW()
    ),
    (
        3,
        2,
        NOW() + INTERVAL '3 days',
        NOW() + INTERVAL '3 days' + INTERVAL '1 hour',
        'OPEN',
        0,
        NOW(),
        NOW()
    ),
    (
        4,
        1,
        NOW() - INTERVAL '2 days',
        NOW() - INTERVAL '2 days' + INTERVAL '1 hour',
        'PICKED',
        1,
        NOW() - INTERVAL '3 days',
        NOW() - INTERVAL '2 days'
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval('interview_slots_id_seq', COALESCE((SELECT MAX(id) FROM interview_slots), 1));

INSERT INTO interview_schedules (
    id,
    round_id,
    slot_id,
    meet_url,
    reminded_24h_at,
    reminded_1h_at,
    status,
    version,
    created_at,
    updated_at
)
VALUES
    (
        1,
        1,
        4,
        'https://meet.rikkei.edu.vn/room-seed0001',
        NOW() - INTERVAL '3 days',
        NOW() - INTERVAL '2 days' - INTERVAL '1 hour',
        'DONE',
        0,
        NOW() - INTERVAL '3 days',
        NOW() - INTERVAL '2 days'
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval('interview_schedules_id_seq', COALESCE((SELECT MAX(id) FROM interview_schedules), 1));
