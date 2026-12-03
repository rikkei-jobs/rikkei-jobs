-- Migration V18: Dev Seed for Interview Slots & Schedules (UT-06)
-- Loaded only in 'dev' profile. Attaches sample slots/schedules to existing interview_rounds.

-- 1. Seed Application #9 & Round #8 for candidate1 (user 1) -> Job 8 (Company 2 / hr2)
-- Allows candidate1 to pick an interview slot and hr2 (no must_change_password) to manage/reschedule it
INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, created_at, updated_at) VALUES
(9, 8, 1, 101, 'https://storage.rikkeijobs.test/cvs/nguyen-van-an-java.pdf', 'Ứng tuyển phỏng vấn vòng kỹ thuật tại công ty đối tác.', 'INTERVIEW', NOW() - INTERVAL '3 days', NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;

SELECT setval('applications_id_seq', COALESCE((SELECT MAX(id) FROM applications), 1));

INSERT INTO application_status_history (id, application_id, from_status, to_status, actor_id, note, created_at) VALUES
(26, 9, NULL, 'SUBMITTED', 1, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '3 days'),
(27, 9, 'SUBMITTED', 'SCREENING', 5, 'Đạt vòng sàng lọc', NOW() - INTERVAL '2 days'),
(28, 9, 'SCREENING', 'INTERVIEW', 5, 'Mời ứng viên chọn lịch phỏng vấn', NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;

SELECT setval('application_status_history_id_seq', COALESCE((SELECT MAX(id) FROM application_status_history), 1));

INSERT INTO interview_rounds (id, application_id, round_no, name, interviewer_email, scheduled_at, result, score, note, created_at, updated_at) VALUES
(8, 9, 1, 'Vòng 1: Phỏng vấn Kỹ thuật Java', 'techlead.b@company-b.rikkeijobs.test', NULL, 'PENDING', NULL, 'Vui lòng chọn 1 trong 3 khung giờ đề xuất để nhận phòng họp Rikkei Meet.', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour'),
(9, 8, 2, 'Vòng 2: Phỏng vấn Quản lý dự án', 'pm.b@company-b.rikkeijobs.test', NOW() + INTERVAL '2 days', 'PENDING', NULL, 'Đã chốt lịch họp trực tuyến trên Rikkei Meet.', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

SELECT setval('interview_rounds_id_seq', COALESCE((SELECT MAX(id) FROM interview_rounds), 1));

-- 2. Seed OPEN slots for Round #8 (candidate1) and Round #3 (candidate2)
INSERT INTO interview_slots (id, round_id, start_at, end_at, status, created_at, updated_at) VALUES
(1, 8, NOW() + INTERVAL '1 day' + INTERVAL '2 hours', NOW() + INTERVAL '1 day' + INTERVAL '3 hours', 'OPEN', NOW(), NOW()),
(2, 8, NOW() + INTERVAL '2 days' + INTERVAL '2 hours', NOW() + INTERVAL '2 days' + INTERVAL '3 hours', 'OPEN', NOW(), NOW()),
(3, 8, NOW() + INTERVAL '3 days' + INTERVAL '4 hours', NOW() + INTERVAL '3 days' + INTERVAL '5 hours', 'OPEN', NOW(), NOW()),
(4, 3, NOW() + INTERVAL '2 days' + INTERVAL '1 hour', NOW() + INTERVAL '2 days' + INTERVAL '2 hours', 'OPEN', NOW(), NOW()),
(5, 3, NOW() + INTERVAL '3 days' + INTERVAL '1 hour', NOW() + INTERVAL '3 days' + INTERVAL '2 hours', 'OPEN', NOW(), NOW()),
-- Round #9 (App #8 - hr2): already PICKED + SCHEDULED for weekly calendar preview
(6, 9, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days' + INTERVAL '45 minutes', 'PICKED', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'),
(7, 9, NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days' + INTERVAL '45 minutes', 'CANCELLED', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

SELECT setval('interview_slots_id_seq', COALESCE((SELECT MAX(id) FROM interview_slots), 1));

-- 3. Seed Interview Schedule for Round #9 (visible on HR2 Weekly Calendar)
INSERT INTO interview_schedules (id, round_id, slot_id, meet_url, reminded_24h_at, reminded_1h_at, status, created_at, updated_at) VALUES
(1, 9, 6, 'https://meet.rikkei.edu.vn/room-seed0009', NULL, NULL, 'SCHEDULED', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

SELECT setval('interview_schedules_id_seq', COALESCE((SELECT MAX(id) FROM interview_schedules), 1));
