-- NT-16 load data: 1,000 PUBLIC candidates (5-15 skills each) and 50 APPROVED JDs of company 1.
-- Safe to run twice: earlier NT-16 rows are removed first. Dev database only.
BEGIN;

DELETE FROM match_scores
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'nt16-%@load.test');
DELETE FROM skill_scores
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'nt16-%@load.test');
DELETE FROM candidate_profiles
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'nt16-%@load.test');
DELETE FROM users WHERE email LIKE 'nt16-%@load.test';
DELETE FROM job_skills WHERE job_id IN (SELECT id FROM jobs WHERE title LIKE 'NT16 %');
DELETE FROM match_scores WHERE job_id IN (SELECT id FROM jobs WHERE title LIKE 'NT16 %');
DELETE FROM jobs WHERE title LIKE 'NT16 %';

INSERT INTO users (email, full_name, role_id, status)
SELECT
    'nt16-' || n || '@load.test',
    'Ứng viên tải ' || n,
    (SELECT id FROM roles WHERE name = 'CANDIDATE'),
    'ACTIVE'
FROM generate_series(1, 1000) AS n;

INSERT INTO candidate_profiles (
    user_id, full_name, headline, class_code, course_name, is_public, visibility
)
SELECT
    id,
    full_name,
    'Lập trình viên',
    'KS25-CNTT',
    'Java Backend',
    TRUE,
    'PUBLIC'
FROM users
WHERE email LIKE 'nt16-%@load.test';

INSERT INTO skill_scores (user_id, skill_id, verified_score)
SELECT
    u.id,
    picked.id,
    floor(random() * 101)
FROM users AS u
CROSS JOIN LATERAL (
    SELECT s.id
    FROM skills AS s
    ORDER BY random() + u.id * 0
    LIMIT 5 + (u.id % 11)
) AS picked
WHERE u.email LIKE 'nt16-%@load.test';

INSERT INTO jobs (title, company_id, company_name, location, status, deadline, description)
SELECT
    'NT16 JD ' || n,
    1,
    'Rikkeisoft',
    'Hà Nội',
    'APPROVED',
    now() + INTERVAL '365 days',
    'Tin tuyển dụng sinh cho kiểm thử tải.'
FROM generate_series(1, 50) AS n;

INSERT INTO job_skills (job_id, skill_code, required_level, mandatory)
SELECT
    j.id,
    picked.code,
    40 + floor(random() * 41)::INT,
    picked.position <= 3
FROM jobs AS j
CROSS JOIN LATERAL (
    SELECT
        s.code,
        row_number() OVER () AS position
    FROM (SELECT code FROM skills ORDER BY random() + j.id * 0 LIMIT 5) AS s
) AS picked
WHERE j.title LIKE 'NT16 %';

-- The benchmark signs in as hr1, whose seed account otherwise demands a password change first.
UPDATE users SET must_change_password = FALSE WHERE email = 'hr1@rikkeijobs.test';

COMMIT;

ANALYZE users, candidate_profiles, skill_scores, jobs, job_skills;

SELECT
    (SELECT count(*) FROM candidate_profiles WHERE visibility = 'PUBLIC') AS public_profiles,
    (SELECT count(*) FROM jobs WHERE title LIKE 'NT16 %') AS load_jobs;
