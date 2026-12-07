-- Migration V22: Dev Seed extensions for UT-04 Kanban Board
-- Loaded only in 'dev' profile. Populates additional cards across SCREENING and REJECTED columns without violating idx_applications_active_unique.

INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, created_at, updated_at) VALUES
(10, 8, 2, 102, 'https://storage.rikkeijobs.test/cvs/tran-thi-binh-backend.pdf', 'Mong muốn chuyển hướng kiểm thử tự động API & Playwright.', 'SCREENING', NOW() - INTERVAL '2 days', NOW() - INTERVAL '6 hours'),
(11, 1, 3, 103, 'https://storage.rikkeijobs.test/cvs/le-minh-chau-db.pdf', 'Ứng tuyển Java Backend Junior.', 'REJECTED', NOW() - INTERVAL '9 days', NOW() - INTERVAL '3 days'),
(12, 2, 2, 102, 'https://storage.rikkeijobs.test/cvs/tran-thi-binh-backend.pdf', 'Hồ sơ ứng tuyển đợt thực tập mùa Thu.', 'REJECTED', NOW() - INTERVAL '20 days', NOW() - INTERVAL '15 days')
ON CONFLICT (id) DO NOTHING;

SELECT setval('applications_id_seq', COALESCE((SELECT MAX(id) FROM applications), 1));

INSERT INTO application_status_history (id, application_id, from_status, to_status, actor_id, note, created_at) VALUES
(29, 10, NULL, 'SUBMITTED', 2, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '2 days'),
(30, 10, 'SUBMITTED', 'SCREENING', 5, 'Hồ sơ đạt tiêu chí vòng sàng lọc QA/QC', NOW() - INTERVAL '6 hours'),
(31, 11, NULL, 'SUBMITTED', 3, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '9 days'),
(32, 11, 'SUBMITTED', 'SCREENING', 4, 'Đang đánh giá kinh nghiệm Java', NOW() - INTERVAL '5 days'),
(33, 11, 'SCREENING', 'REJECTED', 4, 'Chưa đáp ứng đủ số năm kinh nghiệm Java thực tế.', NOW() - INTERVAL '3 days'),
(34, 12, NULL, 'SUBMITTED', 2, 'Ứng viên nộp hồ sơ đợt trước', NOW() - INTERVAL '20 days'),
(35, 12, 'SUBMITTED', 'REJECTED', 5, 'Vị trí đợt trước đã đóng tuyển.', NOW() - INTERVAL '15 days')
ON CONFLICT (id) DO NOTHING;

SELECT setval('application_status_history_id_seq', COALESCE((SELECT MAX(id) FROM application_status_history), 1));
