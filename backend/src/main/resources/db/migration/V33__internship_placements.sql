-- Internship demand classification and IOC placement tracking.

ALTER TABLE jobs
    ADD COLUMN type VARCHAR(30) NOT NULL DEFAULT 'RECRUITMENT',
    ADD COLUMN preferred_batch VARCHAR(255),
    ADD COLUMN duration_weeks INTEGER;

ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_duration_weeks
        CHECK (duration_weeks IS NULL OR duration_weeks > 0);

CREATE INDEX idx_jobs_type_status
    ON jobs(type, status);

CREATE TABLE internship_placements (
                                       id BIGSERIAL PRIMARY KEY,
                                       job_id BIGINT NOT NULL,
                                       user_id BIGINT NOT NULL,
                                       application_id BIGINT NOT NULL,
                                       batch_id VARCHAR(255) NOT NULL,
                                       status VARCHAR(20) NOT NULL DEFAULT 'PLACED',
                                       placed_by BIGINT NOT NULL,
                                       placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

                                       CONSTRAINT chk_internship_placements_status
                                           CHECK (status IN ('PLACED', 'CANCELLED'))
);

CREATE INDEX idx_internship_placements_job_status
    ON internship_placements(job_id, status);

CREATE INDEX idx_internship_placements_user_batch
    ON internship_placements(user_id, batch_id);

CREATE INDEX idx_internship_placements_application
    ON internship_placements(application_id);

CREATE UNIQUE INDEX uq_internship_placements_active_application
    ON internship_placements(application_id)
    WHERE status = 'PLACED';

CREATE UNIQUE INDEX uq_internship_placements_active_user_batch
    ON internship_placements(user_id, batch_id)
    WHERE status = 'PLACED';
