-- Migration V18: Dev Seed for Recruitment Workflow & Offers (UT-02 & UT-07)
-- Loaded only in 'dev' profile. Uses existing users (1..3 candidates, 4..5 HRs) and jobs (1..8).

-- 1. Seed Applications
-- App 1: candidate1 -> Job 1 (Company 1 / hr1), INTERVIEW with 2 PASS rounds (ready to send Offer)
-- App 2: candidate2 -> Job 1 (Company 1 / hr1), INTERVIEW with 1 PENDING round (blocked 409 on send Offer)
-- App 3: candidate3 -> Job 6 (Company 1 / hr1), SCREENING
-- App 4: candidate1 -> Job 2 (Company 2 / hr2), SUBMITTED (verifies other apps remain untouched when an offer is accepted)
-- App 5: candidate1 -> Job 6 (Company 1 / hr1), OFFER (active SENT offer with future deadline)
-- App 6: candidate2 -> Job 2 (Company 2 / hr2), OFFER (SENT offer with expired deadline for expiry flow testing)
-- App 7: candidate3 -> Job 2 (Company 2 / hr2), HIRED (ACCEPTED offer pending HR onboard confirmation)
-- App 8: candidate3 -> Job 8 (Company 2 / hr2), INTERVIEW with 1 PASS round (ready for hr2 to send Offer)
INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, created_at, updated_at) VALUES
(1, 1, 1, 101, 'https://storage.rikkeijobs.test/cvs/nguyen-van-an-java.pdf', 'Tôi có kinh nghiệm xây dựng REST API với Java 25 và Spring Boot.', 'INTERVIEW', NOW() - INTERVAL '7 days', NOW() - INTERVAL '1 day'),
(2, 1, 2, 102, 'https://storage.rikkeijobs.test/cvs/tran-thi-binh-backend.pdf', 'Mong muốn đóng góp vào các dự án backend hiệu năng cao.', 'INTERVIEW', NOW() - INTERVAL '6 days', NOW() - INTERVAL '1 day'),
(3, 6, 3, 103, 'https://storage.rikkeijobs.test/cvs/le-minh-chau-db.pdf', 'Yêu thích tối ưu cơ sở dữ liệu PostgreSQL và thiết kế hệ thống.', 'SCREENING', NOW() - INTERVAL '5 days', NOW() - INTERVAL '2 days'),
(4, 2, 1, 101, 'https://storage.rikkeijobs.test/cvs/nguyen-van-an-java.pdf', 'Ứng tuyển vị trí Fresher Java Developer để rèn luyện thực chiến.', 'SUBMITTED', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days'),
(5, 6, 1, 101, 'https://storage.rikkeijobs.test/cvs/nguyen-van-an-java.pdf', 'Kinh nghiệm thiết kế schema SQL và tích hợp Spring Data JPA.', 'OFFER', NOW() - INTERVAL '10 days', NOW() - INTERVAL '12 hours'),
(6, 2, 2, 102, 'https://storage.rikkeijobs.test/cvs/tran-thi-binh-backend.pdf', 'Đã hoàn thành đồ án Java Web và Docker Compose.', 'OFFER', NOW() - INTERVAL '12 days', NOW() - INTERVAL '4 days'),
(7, 2, 3, 103, 'https://storage.rikkeijobs.test/cvs/le-minh-chau-db.pdf', 'Sẵn sàng tham gia dự án full-time ngay sau khi tốt nghiệp.', 'HIRED', NOW() - INTERVAL '14 days', NOW() - INTERVAL '1 day'),
(8, 8, 3, 103, 'https://storage.rikkeijobs.test/cvs/le-minh-chau-db.pdf', 'Thành thạo kiểm thử API tự động với Postman và JUnit 5.', 'INTERVIEW', NOW() - INTERVAL '5 days', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

SELECT setval('applications_id_seq', COALESCE((SELECT MAX(id) FROM applications), 1));

-- 2. Seed Application Status Histories
INSERT INTO application_status_history (id, application_id, from_status, to_status, actor_id, note, created_at) VALUES
(1, 1, NULL, 'SUBMITTED', 1, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '7 days'),
(2, 1, 'SUBMITTED', 'SCREENING', 4, 'Hồ sơ đạt yêu cầu sàng lọc ban đầu', NOW() - INTERVAL '5 days'),
(3, 1, 'SCREENING', 'INTERVIEW', 4, 'Mời ứng viên tham gia phỏng vấn chuyên môn', NOW() - INTERVAL '3 days'),
(4, 2, NULL, 'SUBMITTED', 2, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '6 days'),
(5, 2, 'SUBMITTED', 'SCREENING', 4, 'Đạt vòng lọc CV', NOW() - INTERVAL '4 days'),
(6, 2, 'SCREENING', 'INTERVIEW', 4, 'Chuyển sang vòng phỏng vấn', NOW() - INTERVAL '2 days'),
(7, 3, NULL, 'SUBMITTED', 3, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '5 days'),
(8, 3, 'SUBMITTED', 'SCREENING', 4, 'Đang đánh giá năng lực SQL', NOW() - INTERVAL '2 days'),
(9, 4, NULL, 'SUBMITTED', 1, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '4 days'),
(10, 5, NULL, 'SUBMITTED', 1, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '10 days'),
(11, 5, 'SUBMITTED', 'SCREENING', 4, 'Hồ sơ kỹ năng đạt ngưỡng yêu cầu', NOW() - INTERVAL '8 days'),
(12, 5, 'SCREENING', 'INTERVIEW', 4, 'Mời phỏng vấn vòng kỹ thuật', NOW() - INTERVAL '6 days'),
(13, 5, 'INTERVIEW', 'OFFER', 4, 'HR gửi thư mời nhận việc chính thức', NOW() - INTERVAL '12 hours'),
(14, 6, NULL, 'SUBMITTED', 2, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '12 days'),
(15, 6, 'SUBMITTED', 'SCREENING', 5, 'Đạt sàng lọc hồ sơ', NOW() - INTERVAL '10 days'),
(16, 6, 'SCREENING', 'INTERVIEW', 5, 'Phỏng vấn chuyên môn', NOW() - INTERVAL '8 days'),
(17, 6, 'INTERVIEW', 'OFFER', 5, 'HR gửi Offer thử việc', NOW() - INTERVAL '4 days'),
(18, 7, NULL, 'SUBMITTED', 3, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '14 days'),
(19, 7, 'SUBMITTED', 'SCREENING', 5, 'Đạt sàng lọc hồ sơ', NOW() - INTERVAL '11 days'),
(20, 7, 'SCREENING', 'INTERVIEW', 5, 'Tham gia phỏng vấn', NOW() - INTERVAL '9 days'),
(21, 7, 'INTERVIEW', 'OFFER', 5, 'HR gửi Offer chính thức', NOW() - INTERVAL '3 days'),
(22, 7, 'OFFER', 'HIRED', 3, 'Ứng viên đã xác nhận nhận Offer', NOW() - INTERVAL '1 day'),
(23, 8, NULL, 'SUBMITTED', 3, 'Ứng viên nộp hồ sơ ứng tuyển', NOW() - INTERVAL '5 days'),
(24, 8, 'SUBMITTED', 'SCREENING', 5, 'CV phù hợp tiêu chí QA/QC', NOW() - INTERVAL '3 days'),
(25, 8, 'SCREENING', 'INTERVIEW', 5, 'Chuyển vào vòng phỏng vấn kỹ thuật', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

SELECT setval('application_status_history_id_seq', COALESCE((SELECT MAX(id) FROM application_status_history), 1));

-- 3. Seed Interview Rounds
INSERT INTO interview_rounds (id, application_id, round_no, name, interviewer_email, scheduled_at, result, score, note, created_at, updated_at) VALUES
(1, 1, 1, 'Vòng 1: Phỏng vấn Kỹ thuật Java', 'techlead.a@company-a.rikkeijobs.test', NOW() - INTERVAL '2 days', 'PASS', 88.50, 'Nắm vững OOP, Spring Boot và tối ưu truy vấn SQL.', NOW() - INTERVAL '3 days', NOW() - INTERVAL '2 days'),
(2, 1, 2, 'Vòng 2: Phỏng vấn Văn hóa & Kiến trúc', 'em.a@company-a.rikkeijobs.test', NOW() - INTERVAL '1 day', 'PASS', 91.00, 'Tư duy hệ thống tốt, giao tiếp rõ ràng, sẵn sàng nhận Offer.', NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day'),
(3, 2, 1, 'Vòng 1: Đánh giá Backend Core', 'techlead.a@company-a.rikkeijobs.test', NOW() + INTERVAL '1 day', 'PENDING', NULL, 'Đang chờ kết quả chấm điểm phỏng vấn.', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'),
(4, 5, 1, 'Vòng 1: Technical Interview DB & Java', 'architect.a@company-a.rikkeijobs.test', NOW() - INTERVAL '3 days', 'PASS', 90.00, 'Xuất sắc phần thiết kế chỉ mục và transaction.', NOW() - INTERVAL '5 days', NOW() - INTERVAL '3 days'),
(5, 6, 1, 'Vòng 1: Phỏng vấn Fresher Java', 'mentor.b@company-b.rikkeijobs.test', NOW() - INTERVAL '6 days', 'PASS', 82.00, 'Nền tảng Java vững, phù hợp đào tạo dự án.', NOW() - INTERVAL '7 days', NOW() - INTERVAL '6 days'),
(6, 7, 1, 'Vòng 1: Phỏng vấn Chuyên môn', 'lead.b@company-b.rikkeijobs.test', NOW() - INTERVAL '5 days', 'PASS', 86.00, 'Đáp ứng tốt yêu cầu vị trí.', NOW() - INTERVAL '8 days', NOW() - INTERVAL '5 days'),
(7, 8, 1, 'Vòng 1: Phỏng vấn QA Automation', 'qalead.b@company-b.rikkeijobs.test', NOW() - INTERVAL '12 hours', 'PASS', 89.00, 'Thiết kế test case đầy đủ, nắm vững API testing.', NOW() - INTERVAL '1 day', NOW() - INTERVAL '12 hours')
ON CONFLICT (id) DO NOTHING;

SELECT setval('interview_rounds_id_seq', COALESCE((SELECT MAX(id) FROM interview_rounds), 1));

-- 4. Seed Offers
INSERT INTO offers (id, application_id, position, salary, start_date, work_location, note, response_deadline, status, responded_at, decline_reason, created_at, updated_at) VALUES
(1, 5, 'Database & Backend Specialist', '22.000.000 VND / tháng', CURRENT_DATE + 14, 'Tầng 8, Tòa nhà Sông Đà, Hà Nội', 'Thử việc 2 tháng hưởng 100% lương, phụ cấp ăn trưa và gửi xe.', NOW() + INTERVAL '5 days', 'SENT', NULL, NULL, NOW() - INTERVAL '12 hours', NOW() - INTERVAL '12 hours'),
(2, 6, 'Fresher Java Developer', '12.000.000 VND / tháng', CURRENT_DATE + 21, 'Số 120 Nguyễn Thị Minh Khai, TP. HCM', 'Tham gia khóa onboarding dự án Nhật Bản ngay tuần đầu.', NOW() - INTERVAL '3 hours', 'SENT', NULL, NULL, NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days'),
(3, 7, 'Fresher Java Developer', '13.500.000 VND / tháng', CURRENT_DATE + 7, 'Đà Nẵng Software Park', 'Đã thống nhất lộ trình đào tạo 6 tháng.', NOW() + INTERVAL '2 days', 'ACCEPTED', NOW() - INTERVAL '1 day', NULL, NOW() - INTERVAL '3 days', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

SELECT setval('offers_id_seq', COALESCE((SELECT MAX(id) FROM offers), 1));

-- 5. Seed Employment Record for Accepted Offer (App 7 - pending HR onboard confirmation)
INSERT INTO employment_records (id, user_id, company_id, job_id, application_id, position, start_date, confirmed_at, created_at, updated_at) VALUES
(1, 3, 2, 2, 7, 'Fresher Java Developer', CURRENT_DATE + 7, NULL, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

SELECT setval('employment_records_id_seq', COALESCE((SELECT MAX(id) FROM employment_records), 1));
