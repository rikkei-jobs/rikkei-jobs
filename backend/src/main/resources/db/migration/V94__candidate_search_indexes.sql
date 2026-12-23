-- NT-16: indexes behind HR candidate search. job_skills(job_id) already exists (V11).
CREATE INDEX IF NOT EXISTS idx_skill_scores_skill_verified
    ON skill_scores (skill_id, verified_score);

CREATE INDEX IF NOT EXISTS idx_candidate_profiles_visibility
    ON candidate_profiles (visibility);

CREATE INDEX IF NOT EXISTS idx_match_scores_job_score
    ON match_scores (job_id, score DESC, user_id);
