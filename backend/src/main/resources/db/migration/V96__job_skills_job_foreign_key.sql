-- V96: job_skills belongs to jobs (same module) but had no referential guard (NT-11 B05).
DELETE FROM job_skills AS js
WHERE NOT EXISTS (
    SELECT 1 FROM jobs AS j
    WHERE j.id = js.job_id
);

ALTER TABLE job_skills DROP CONSTRAINT IF EXISTS fk_job_skills_job;
ALTER TABLE job_skills
ADD CONSTRAINT fk_job_skills_job
FOREIGN KEY (job_id) REFERENCES jobs (id) ON DELETE CASCADE;
