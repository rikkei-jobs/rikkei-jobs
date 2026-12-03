-- Migration V15: Recruitment Applications & Interview Rounds Schema (UT-01 & UT-02 Foundation)
-- Module Recruitment: applications, application_status_history, interview_rounds
-- Cross-module references (job_id, user_id, cv_id, actor_id) are plain BIGINT scalars (Rule 14).

CREATE TABLE IF NOT EXISTS applications (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    cv_id BIGINT,
    cv_snapshot_url VARCHAR(500) NOT NULL,
    cover_letter TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_applications_status CHECK (
        status IN ('SUBMITTED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED', 'WITHDRAWN')
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_active_unique
ON applications(job_id, user_id)
WHERE status IN ('SUBMITTED', 'SCREENING', 'INTERVIEW', 'OFFER');

CREATE INDEX IF NOT EXISTS idx_applications_user_status ON applications(user_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id);

CREATE TABLE IF NOT EXISTS application_status_history (
    id BIGSERIAL PRIMARY KEY,
    application_id BIGINT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    from_status VARCHAR(30),
    to_status VARCHAR(30) NOT NULL,
    actor_id BIGINT NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_history_app_id ON application_status_history(application_id, created_at ASC);

CREATE TABLE IF NOT EXISTS interview_rounds (
    id BIGSERIAL PRIMARY KEY,
    application_id BIGINT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    round_no INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    interviewer_email VARCHAR(150) NOT NULL,
    scheduled_at TIMESTAMPTZ,
    result VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    score NUMERIC(5, 2),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_interview_rounds_result CHECK (
        result IN ('PENDING', 'PASS', 'FAIL')
    ),
    CONSTRAINT uk_interview_rounds_app_round UNIQUE (application_id, round_no)
);

CREATE INDEX IF NOT EXISTS idx_interview_rounds_app_id ON interview_rounds(application_id, round_no ASC);
