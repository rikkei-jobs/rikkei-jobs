-- Dev seed V38: Candidate CV builder sample data (HS-04)
-- Development only. candidate1 (user 1, PRIVATE) gets two CVs aimed at different positions with
-- different section selections, so the two exported PDFs differ. candidate2 (user 2, PUBLIC and
-- approved in V36) gets one CV whose QR page shows verified data.
--
-- item_ids semantics: an empty array means "every item of the section"; a non-empty array selects
-- individual profile rows (skill id for SKILLS, educations/certificates/portfolio id otherwise).

INSERT INTO cvs (user_id, name, target_position, template, public_token)
SELECT seed.user_id, seed.name, seed.target_position, seed.template, seed.public_token
FROM (
    VALUES
        (1, 'CV Java Backend', 'Java Backend Fresher', 'RIKKEI', 'hs04-dev-cand1-backend-token-01'),
        (1, 'CV Frontend ReactJS', 'Frontend ReactJS Fresher', 'RIKKEI', 'hs04-dev-cand1-frontend-token-02'),
        (2, 'CV ReactJS công khai', 'Frontend ReactJS Fresher', 'RIKKEI', 'hs04-dev-cand2-react-token-03')
) AS seed (user_id, name, target_position, template, public_token)
WHERE NOT EXISTS (SELECT 1 FROM cvs);

-- CV 1: Java Backend focus — Backend and quality skills, every education, every project.
INSERT INTO cv_sections (cv_id, section, item_ids, sort_order, included)
SELECT cv.id, seed.section, seed.item_ids, seed.sort_order, seed.included
FROM cvs AS cv
JOIN (
    VALUES
        ('SUMMARY', '[]'::JSONB, 0, TRUE),
        ('SKILLS', COALESCE((SELECT jsonb_agg(id) FROM skills WHERE code IN ('JAVA', 'SPRING_BOOT', 'SQL', 'GIT', 'REST_API', 'OOP')), '[]'::JSONB), 1, TRUE),
        ('EDUCATION', '[]'::JSONB, 2, TRUE),
        ('PROJECTS', '[]'::JSONB, 3, TRUE),
        ('CERTIFICATES', '[]'::JSONB, 4, TRUE),
        ('INTERNSHIP', '[]'::JSONB, 5, TRUE)
) AS seed (section, item_ids, sort_order, included) ON TRUE
WHERE cv.public_token = 'hs04-dev-cand1-backend-token-01'
    AND NOT EXISTS (SELECT 1 FROM cv_sections AS existing WHERE existing.cv_id = cv.id);

-- CV 2: Frontend focus — only web skills, only the most recent education, only personal projects,
-- no certificates and no internship. This is what makes the second PDF different from the first.
INSERT INTO cv_sections (cv_id, section, item_ids, sort_order, included)
SELECT cv.id, seed.section, seed.item_ids, seed.sort_order, seed.included
FROM cvs AS cv
JOIN (
    VALUES
        ('SUMMARY', '[]'::JSONB, 0, TRUE),
        ('SKILLS', COALESCE((SELECT jsonb_agg(id) FROM skills WHERE code IN ('HTML_CSS', 'JAVASCRIPT')), '[]'::JSONB), 1, TRUE),
        ('EDUCATION', COALESCE((SELECT jsonb_agg(id) FROM (SELECT id FROM educations WHERE user_id = 1 ORDER BY from_date DESC, id DESC LIMIT 1) AS latest), '[]'::JSONB), 2, TRUE),
        ('PROJECTS', COALESCE((SELECT jsonb_agg(id) FROM portfolio_projects WHERE user_id = 1 AND source = 'PERSONAL'), '[]'::JSONB), 3, TRUE),
        ('CERTIFICATES', '[]'::JSONB, 4, FALSE),
        ('INTERNSHIP', '[]'::JSONB, 5, FALSE)
) AS seed (section, item_ids, sort_order, included) ON TRUE
WHERE cv.public_token = 'hs04-dev-cand1-frontend-token-02'
    AND NOT EXISTS (SELECT 1 FROM cv_sections AS existing WHERE existing.cv_id = cv.id);

-- CV 3: candidate2 keeps the default selection (all six sections included) so the public QR page
-- shows verified skills and the IOC internship for an approved, public profile.
INSERT INTO cv_sections (cv_id, section, item_ids, sort_order, included)
SELECT cv.id, seed.section, seed.item_ids, seed.sort_order, seed.included
FROM cvs AS cv
JOIN (
    VALUES
        ('SUMMARY', '[]'::JSONB, 0, TRUE),
        ('SKILLS', '[]'::JSONB, 1, TRUE),
        ('EDUCATION', '[]'::JSONB, 2, TRUE),
        ('PROJECTS', '[]'::JSONB, 3, TRUE),
        ('CERTIFICATES', '[]'::JSONB, 4, TRUE),
        ('INTERNSHIP', '[]'::JSONB, 5, TRUE)
) AS seed (section, item_ids, sort_order, included) ON TRUE
WHERE cv.public_token = 'hs04-dev-cand2-react-token-03'
    AND NOT EXISTS (SELECT 1 FROM cv_sections AS existing WHERE existing.cv_id = cv.id);
