-- NT-16: plans of the search queries without (rolled back) and with the V94 indexes.
-- Run after seed.sql and after one search for the JD, so match_scores has its rows.
\set job_id `echo "$NT16_JOB_ID"`
ANALYZE match_scores;

BEGIN;
DROP INDEX idx_match_scores_job_score;
DROP INDEX idx_skill_scores_skill_verified;
DROP INDEX idx_candidate_profiles_visibility;
\echo '===== BEFORE: ranked page'
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM match_scores WHERE job_id = :job_id ORDER BY score DESC, user_id LIMIT 20;
\echo '===== BEFORE: candidates holding a skill'
EXPLAIN (ANALYZE, BUFFERS)
SELECT user_id FROM skill_scores WHERE skill_id = 1 AND verified_score > 0;
\echo '===== BEFORE: public candidates'
EXPLAIN (ANALYZE, BUFFERS)
SELECT user_id FROM candidate_profiles WHERE visibility = 'PUBLIC' AND is_public;
ROLLBACK;

\echo '===== AFTER: ranked page'
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM match_scores WHERE job_id = :job_id ORDER BY score DESC, user_id LIMIT 20;
\echo '===== AFTER: candidates holding a skill'
EXPLAIN (ANALYZE, BUFFERS)
SELECT user_id FROM skill_scores WHERE skill_id = 1 AND verified_score > 0;
\echo '===== AFTER: public candidates'
EXPLAIN (ANALYZE, BUFFERS)
SELECT user_id FROM candidate_profiles WHERE visibility = 'PUBLIC' AND is_public;
