-- UT-06: unanswered interview slots expire, and confirmed interviews with no outcome become no-shows.
ALTER TABLE interview_slots DROP CONSTRAINT chk_interview_slots_status;
ALTER TABLE interview_slots ADD CONSTRAINT chk_interview_slots_status
    CHECK (status IN ('OPEN', 'PICKED', 'CANCELLED', 'EXPIRED'));

ALTER TABLE interview_schedules DROP CONSTRAINT chk_interview_schedules_status;
ALTER TABLE interview_schedules ADD CONSTRAINT chk_interview_schedules_status
    CHECK (status IN ('SCHEDULED', 'DONE', 'CANCELLED', 'NO_SHOW'));

CREATE INDEX idx_interview_slots_open_end_at
    ON interview_slots (end_at)
    WHERE status = 'OPEN';

CREATE INDEX idx_interview_schedules_scheduled_slot
    ON interview_schedules (slot_id)
    WHERE status = 'SCHEDULED';
