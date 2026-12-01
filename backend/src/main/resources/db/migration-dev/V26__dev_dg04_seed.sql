-- Migration V26: DG-04 Dev Seed Alignment (UPDATE-only, preserves user-modified rows)
-- Active Profile: dev

-- 1. Assign seeded V24 interview rounds 1, 2, 3 to mentor1 and round 4 to mentor2 (keep rounds 5, 6 untouched)
UPDATE interview_rounds
SET interviewer_email = 'mentor1@rikkeijobs.test'
WHERE id = 1
    AND interviewer_email = 'tech-lead@rikkeisoft.test';

UPDATE interview_rounds
SET interviewer_email = 'mentor1@rikkeijobs.test'
WHERE id = 2
    AND interviewer_email = 'architect@rikkeisoft.test';

UPDATE interview_rounds
SET interviewer_email = 'mentor1@rikkeijobs.test'
WHERE id = 3
    AND interviewer_email = 'lead-backend@vti.test';

UPDATE interview_rounds
SET interviewer_email = 'mentor2@rikkeijobs.test'
WHERE id = 4
    AND interviewer_email = 'em@vti.test';

-- 2. Fix K12 inconsistent V8 seed row (candidate2 INTERVIEW evaluation pointing to candidate1's round 1)
UPDATE evaluations
SET interview_round_id = NULL
WHERE user_id = 2
    AND mentor_id = 6
    AND context = 'INTERVIEW'
    AND interview_round_id = 1
    AND status = 'SUBMITTED';

-- 3. Align V8 draft evaluation (candidate3) batch_id to string batch code (keep evaluation 1 at '1')
UPDATE evaluations
SET batch_id = 'IOC-JB-2026-09'
WHERE user_id = 3
    AND mentor_id = 6
    AND context = 'INTERNSHIP'
    AND batch_id = '1'
    AND interview_round_id IS NULL
    AND status = 'DRAFT';
