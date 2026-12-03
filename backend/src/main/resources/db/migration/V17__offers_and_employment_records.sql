-- Migration V17: Job Offers & Employment Records Schema (UT-07)
-- Module Recruitment: offers, employment_records
-- Cross-module references (user_id, company_id, job_id) are plain BIGINT scalars (Rule 14).

CREATE TABLE IF NOT EXISTS offers (
    id BIGSERIAL PRIMARY KEY,
    application_id BIGINT NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE,
    position VARCHAR(200) NOT NULL,
    salary VARCHAR(150) NOT NULL,
    start_date DATE NOT NULL,
    work_location VARCHAR(255) NOT NULL,
    note TEXT,
    response_deadline TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'SENT',
    responded_at TIMESTAMPTZ,
    decline_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_offers_status CHECK (
        status IN ('SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED')
    )
);

CREATE INDEX IF NOT EXISTS idx_offers_status_deadline ON offers(status, response_deadline);
CREATE INDEX IF NOT EXISTS idx_offers_application_id ON offers(application_id);

CREATE TABLE IF NOT EXISTS employment_records (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    company_id BIGINT NOT NULL,
    job_id BIGINT NOT NULL,
    application_id BIGINT UNIQUE REFERENCES applications(id) ON DELETE SET NULL,
    position VARCHAR(200) NOT NULL,
    start_date DATE NOT NULL,
    confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employment_records_user_id ON employment_records(user_id);
CREATE INDEX IF NOT EXISTS idx_employment_records_app_id ON employment_records(application_id);
