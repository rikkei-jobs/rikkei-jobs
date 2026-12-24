-- Migration V98: Dev Seed for AI-04 Career Assistant & Default 30/day AI Config
-- Only loaded in 'dev' profile.

INSERT INTO ai_config (
    id,
    provider,
    model,
    temperature,
    max_tokens,
    daily_limit_per_user,
    enabled
)
VALUES (
    1,
    'MOCK',
    'mock',
    0.30,
    1024,
    30,
    TRUE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO chat_conversations (
    id,
    user_id,
    title,
    mode,
    job_id,
    practice_id,
    created_at,
    updated_at
)
OVERRIDING SYSTEM VALUE
VALUES (
    1,
    1,
    'Mình nên học gì để làm Java Backend Developer?',
    'CAREER',
    NULL,
    NULL,
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '1 hour'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO chat_messages (
    id,
    conversation_id,
    role,
    content,
    tokens,
    created_at
)
OVERRIDING SYSTEM VALUE
VALUES
    (
        1,
        1,
        'USER',
        'Mình nên học gì để làm Java Backend Developer?',
        12,
        NOW() - INTERVAL '2 hours'
    ),
    (
        2,
        1,
        'ASSISTANT',
        E'### Lộ trình gợi ý cho Java Backend Developer\n\nDựa trên hồ sơ năng lực của bạn, bạn nên ưu tiên theo 3 chặng sau:\n\n1. **Nền tảng Java & OOP**: nắm chắc Collections, Stream API, Exception và xử lý bất đồng bộ.\n2. **Spring Boot & REST API**: thực hành Spring Web, Spring Data JPA, validation và bảo mật JWT.\n3. **Cơ sở dữ liệu & Docker**: viết SQL tối ưu truy vấn, tránh N+1 và đóng gói dịch vụ bằng Docker Compose.',
        96,
        NOW() - INTERVAL '1 hour'
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval(
    'chat_conversations_id_seq',
    COALESCE((SELECT MAX(id) FROM chat_conversations), 1)
);

SELECT setval(
    'chat_messages_id_seq',
    COALESCE((SELECT MAX(id) FROM chat_messages), 1)
);
