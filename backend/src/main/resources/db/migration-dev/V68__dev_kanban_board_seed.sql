-- Migration V68: Kanban Board Planner Statistics & Sequence Sync (UT-04)
-- Only loaded in 'dev' profile. V22 already seeds 7 applications spanning all 6 Kanban columns
-- and V24/V64/V66 preserve exact counts (7 applications, 0 for candidate2).

ANALYZE applications;
SELECT setval('applications_id_seq', COALESCE((SELECT MAX(id) FROM applications), 1));
