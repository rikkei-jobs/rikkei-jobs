-- Migration V97: AI Career Assistant Chat Conversations & Messages (AI-04)
-- Module AI: chat_conversations, chat_messages (plus shared ai_usage from V17).
-- Intra-module FK only: chat_conversations.practice_id -> interview_practices(id),
-- chat_messages.conversation_id -> chat_conversations(id).
-- user_id and job_id remain scalar references (Rule 14: zero cross-module FKs).

CREATE TABLE IF NOT EXISTS chat_conversations (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    title VARCHAR(200) NOT NULL,
    mode VARCHAR(20) NOT NULL,
    job_id BIGINT,
    practice_id BIGINT REFERENCES interview_practices (id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_chat_conversations_mode
        CHECK (mode IN ('CAREER', 'INTERVIEW')),

    CONSTRAINT chk_chat_conversations_title_not_blank
        CHECK (BTRIM(title) <> '')
);

CREATE INDEX IF NOT EXISTS idx_chat_conversations_user_updated
    ON chat_conversations (user_id, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_chat_conversations_practice_id
    ON chat_conversations (practice_id);

CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGSERIAL PRIMARY KEY,
    conversation_id BIGINT NOT NULL,
    role VARCHAR(16) NOT NULL,
    content TEXT NOT NULL,
    tokens INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_chat_messages_conversation
        FOREIGN KEY (conversation_id)
        REFERENCES chat_conversations (id)
        ON DELETE CASCADE,

    CONSTRAINT chk_chat_messages_role
        CHECK (role IN ('USER', 'ASSISTANT')),

    CONSTRAINT chk_chat_messages_content_not_blank
        CHECK (BTRIM(content) <> ''),

    CONSTRAINT chk_chat_messages_tokens
        CHECK (tokens IS NULL OR tokens >= 0)
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation_created
    ON chat_messages (conversation_id, created_at ASC, id ASC);
