-- V73: DN-02 Job Description schema enrichment on jobs and job_skills.
-- Cross-module IDs (created_by -> users.id, skill_id -> skills.id) are plain scalars
-- without physical foreign keys per Rule 14.

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS position VARCHAR(150),
    ADD COLUMN IF NOT EXISTS level VARCHAR(30),
    ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS city VARCHAR(100),
    ADD COLUMN IF NOT EXISTS address VARCHAR(500),
    ADD COLUMN IF NOT EXISTS work_mode VARCHAR(30),
    ADD COLUMN IF NOT EXISTS salary_min NUMERIC(14, 2),
    ADD COLUMN IF NOT EXISTS salary_max NUMERIC(14, 2),
    ADD COLUMN IF NOT EXISTS requirements TEXT,
    ADD COLUMN IF NOT EXISTS benefits TEXT,
    ADD COLUMN IF NOT EXISTS created_by BIGINT,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

UPDATE jobs
SET city = LEFT(location, 100)
WHERE
    city IS NULL
    AND location IS NOT NULL;

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_type;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_type
        CHECK (type IN ('RECRUITMENT', 'FULLTIME', 'PARTTIME', 'INTERNSHIP'));

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_level;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_level
        CHECK (
            level IS NULL
            OR level IN ('INTERN', 'FRESHER', 'JUNIOR', 'MIDDLE', 'SENIOR')
        );

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_work_mode;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_work_mode
        CHECK (
            work_mode IS NULL
            OR work_mode IN ('ONSITE', 'HYBRID', 'REMOTE')
        );

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_quantity;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_quantity CHECK (quantity >= 1);

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_salary_bounds;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_salary_bounds
        CHECK (
            (salary_min IS NULL OR salary_min >= 0)
            AND (salary_max IS NULL OR salary_max >= 0)
            AND (
                salary_min IS NULL
                OR salary_max IS NULL
                OR salary_min <= salary_max
            )
        );

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS chk_jobs_status;
ALTER TABLE jobs
    ADD CONSTRAINT chk_jobs_status
        CHECK (status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CLOSED'));

CREATE INDEX IF NOT EXISTS idx_jobs_company_status_created
    ON jobs (company_id, status, created_at DESC, id DESC);

ALTER TABLE job_skills
    ADD COLUMN IF NOT EXISTS skill_id INTEGER;

ALTER TABLE job_skills DROP CONSTRAINT IF EXISTS chk_job_skills_required_level;
ALTER TABLE job_skills
    ADD CONSTRAINT chk_job_skills_required_level
        CHECK (required_level BETWEEN 0 AND 100);

ALTER TABLE job_skills DROP CONSTRAINT IF EXISTS uq_job_skills_job_skill_code;
ALTER TABLE job_skills
    ADD CONSTRAINT uq_job_skills_job_skill_code UNIQUE (job_id, skill_code);
