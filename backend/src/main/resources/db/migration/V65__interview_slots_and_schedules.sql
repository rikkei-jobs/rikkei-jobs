-- Migration V65: Interview Slots & Schedules Schema (UT-06)
-- Module Recruitment: interview_slots, interview_schedules.
-- Intra-module references only: round_id -> interview_rounds(id), slot_id -> interview_slots(id) (Rule 14).

CREATE TABLE IF NOT EXISTS interview_slots (
    id BIGSERIAL PRIMARY KEY,
    round_id BIGINT NOT NULL,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_interview_slots_round
        FOREIGN KEY (round_id)
        REFERENCES interview_rounds (id)
        ON DELETE CASCADE,

    CONSTRAINT chk_interview_slots_status
        CHECK (status IN ('OPEN', 'PICKED', 'CANCELLED')),

    CONSTRAINT chk_interview_slots_range
        CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_interview_slots_round_id_start_at
    ON interview_slots (round_id, start_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_interview_slots_one_picked
    ON interview_slots (round_id)
    WHERE status = 'PICKED';

CREATE TABLE IF NOT EXISTS interview_schedules (
    id BIGSERIAL PRIMARY KEY,
    round_id BIGINT NOT NULL,
    slot_id BIGINT NOT NULL,
    meet_url VARCHAR(500) NOT NULL,
    reminded_24h_at TIMESTAMPTZ,
    reminded_1h_at TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_interview_schedules_round
        FOREIGN KEY (round_id)
        REFERENCES interview_rounds (id)
        ON DELETE CASCADE,

    CONSTRAINT fk_interview_schedules_slot
        FOREIGN KEY (slot_id)
        REFERENCES interview_slots (id)
        ON DELETE CASCADE,

    CONSTRAINT chk_interview_schedules_status
        CHECK (status IN ('SCHEDULED', 'DONE', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_interview_schedules_round_id
    ON interview_schedules (round_id);

CREATE INDEX IF NOT EXISTS idx_interview_schedules_status_created
    ON interview_schedules (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interview_schedules_slot_id
    ON interview_schedules (slot_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_interview_schedules_one_scheduled
    ON interview_schedules (round_id)
    WHERE status = 'SCHEDULED';
