-- DN-04: indexes for the candidate job listing filters. jobs(status, deadline) already exists (V11).
CREATE INDEX IF NOT EXISTS idx_jobs_city ON jobs (city);
CREATE INDEX IF NOT EXISTS idx_job_skills_skill_id ON job_skills (skill_id);
