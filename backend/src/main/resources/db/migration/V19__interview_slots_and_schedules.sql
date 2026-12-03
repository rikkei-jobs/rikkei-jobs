-- Migration V19: Interview Slots & Schedules Schema (UT-06)
-- Module Recruitment: interview_slots, interview_schedules
-- References interview_rounds(id) within the same recruitment module (Rule 14).

CREATE TABLE IF NOT EXISTS interview_slots (
    id BIGSERIAL PRIMARY KEY,
    round_id BIGINT NOT NULL REFERENCES interview_rounds(id) ON DELETE CASCADE,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_interview_slots_status CHECK (
        status IN ('OPEN', 'PICKED', 'CANCELLED')
    ),
    CONSTRAINT chk_interview_slots_range CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_interview_slots_round_id ON interview_slots(round_id, start_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_interview_slots_one_picked
ON interview_slots(round_id)
WHERE status = 'PICKED';

CREATE TABLE IF NOT EXISTS interview_schedules (
    id BIGSERIAL PRIMARY KEY,
    round_id BIGINT NOT NULL REFERENCES interview_rounds(id) ON DELETE CASCADE,
    slot_id BIGINT NOT NULL REFERENCES interview_slots(id) ON DELETE CASCADE,
    meet_url VARCHAR(500) NOT NULL,
    reminded_24h_at TIMESTAMPTZ,
    reminded_1h_at TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_interview_schedules_status CHECK (
        status IN ('SCHEDULED', 'DONE', 'CANCELLED')
    )
);

CREATE INDEX IF NOT EXISTS idx_interview_schedules_round_id ON interview_schedules(round_id);
CREATE INDEX IF NOT EXISTS idx_interview_schedules_status ON interview_schedules(status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_interview_schedules_one_scheduled
ON interview_schedules(round_id)
WHERE status = 'SCHEDULED';
