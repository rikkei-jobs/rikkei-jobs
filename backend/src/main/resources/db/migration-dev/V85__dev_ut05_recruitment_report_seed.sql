-- Migration V85: Dev Seed for UT-05 Recruitment Report Job Views
-- Only loaded in 'dev' profile.
-- Seeds realistic job_views over the past 10 days alongside V22 applications & status history
-- (without altering V22 application counts so UT-01/UT-02/UT-04/UT-06/UT-07 expectations remain exact):
--   Company 1 (Rikkeisoft): job 1 = 10 views, job 6 = 4 views (total 14 views)
--   Company 2 (FPT Software): job 2 = 8 views, job 8 = 5 views (total 13 views)
--   Company 3 (VTI Group): job 3 = 6 views
--   Company 4 (CMC Global): job 4 = 5 views, job 7 = 3 views
--   Company 5 (NashTech Vietnam): job 5 = 4 views

INSERT INTO job_views (id, job_id, viewer_user_id, viewed_at)
OVERRIDING SYSTEM VALUE
VALUES
    -- Job 1 (Company 1): 10 views across recent days
    (1, 1, 1, NOW() - INTERVAL '9 days'),
    (2, 1, 2, NOW() - INTERVAL '8 days'),
    (3, 1, 3, NOW() - INTERVAL '7 days'),
    (4, 1, NULL, NOW() - INTERVAL '7 days' + INTERVAL '2 hours'),
    (5, 1, NULL, NOW() - INTERVAL '6 days'),
    (6, 1, 1, NOW() - INTERVAL '5 days'),
    (7, 1, NULL, NOW() - INTERVAL '3 days'),
    (8, 1, 2, NOW() - INTERVAL '2 days'),
    (9, 1, NULL, NOW() - INTERVAL '1 day'),
    (10, 1, 3, NOW() - INTERVAL '6 hours'),
    -- Job 6 (Company 1): 4 views
    (11, 6, 1, NOW() - INTERVAL '16 days'),
    (12, 6, NULL, NOW() - INTERVAL '15 days'),
    (13, 6, 2, NOW() - INTERVAL '10 days'),
    (14, 6, NULL, NOW() - INTERVAL '4 days'),
    -- Job 2 (Company 2): 8 views
    (15, 2, 1, NOW() - INTERVAL '5 days'),
    (16, 2, 2, NOW() - INTERVAL '4 days'),
    (17, 2, NULL, NOW() - INTERVAL '3 days'),
    (18, 2, 3, NOW() - INTERVAL '2 days'),
    (19, 2, NULL, NOW() - INTERVAL '2 days' + INTERVAL '3 hours'),
    (20, 2, 1, NOW() - INTERVAL '1 day'),
    (21, 2, NULL, NOW() - INTERVAL '12 hours'),
    (22, 2, 2, NOW() - INTERVAL '4 hours'),
    -- Job 8 (Company 2): 5 views
    (23, 8, 1, NOW() - INTERVAL '6 days'),
    (24, 8, NULL, NOW() - INTERVAL '4 days'),
    (25, 8, 3, NOW() - INTERVAL '3 days'),
    (26, 8, NULL, NOW() - INTERVAL '2 days'),
    (27, 8, 2, NOW() - INTERVAL '1 day'),
    -- Job 3 (Company 3): 6 views
    (28, 3, 1, NOW() - INTERVAL '11 days'),
    (29, 3, NULL, NOW() - INTERVAL '10 days'),
    (30, 3, 2, NOW() - INTERVAL '8 days'),
    (31, 3, NULL, NOW() - INTERVAL '5 days'),
    (32, 3, 3, NOW() - INTERVAL '2 days'),
    (33, 3, NULL, NOW() - INTERVAL '1 day'),
    -- Job 4 (Company 4): 5 views
    (34, 4, 1, NOW() - INTERVAL '21 days'),
    (35, 4, NULL, NOW() - INTERVAL '19 days'),
    (36, 4, 2, NOW() - INTERVAL '12 days'),
    (37, 4, NULL, NOW() - INTERVAL '7 days'),
    (38, 4, 3, NOW() - INTERVAL '3 days'),
    -- Job 7 (Company 4): 3 views
    (39, 7, NULL, NOW() - INTERVAL '9 days'),
    (40, 7, 2, NOW() - INTERVAL '5 days'),
    (41, 7, NULL, NOW() - INTERVAL '2 days'),
    -- Job 5 (Company 5): 4 views
    (42, 5, 1, NOW() - INTERVAL '19 days'),
    (43, 5, NULL, NOW() - INTERVAL '14 days'),
    (44, 5, 3, NOW() - INTERVAL '8 days'),
    (45, 5, NULL, NOW() - INTERVAL '3 days')
ON CONFLICT (id) DO NOTHING;

SELECT setval('job_views_id_seq', COALESCE((SELECT MAX(id) FROM job_views), 1));
