-- Dev seed V26: Candidate profile sample data (HS-02)
-- Development only. candidate1 (user 1) is PRIVATE, candidate2 (user 2) is PUBLIC.
-- LMS-derived columns (program, class_code, course_name, full_name, email) are also filled here so
-- the profile screen has data before a live LMS bootstrap call; the backend still refuses to let a
-- caller change them.

INSERT INTO candidate_profiles (user_id, full_name, dob, gender, phone, email, address, headline, summary, program, class_code, course_name, is_public)
VALUES
    (1, 'Nguyễn Văn An', '2003-04-12', 'MALE', '0901234567', 'candidate1@rikkeijobs.test', 'Hà Nội', 'Lập trình viên Backend', 'Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.', 'Kỹ sư phần mềm', 'KS25-CNTT1', 'K25', FALSE),
    (2, 'Trần Thị Bình', '2003-08-25', 'FEMALE', '0912345678', 'candidate2@rikkeijobs.test', 'Đà Nẵng', 'Lập trình viên Frontend', 'Sinh viên kỹ sư phần mềm, tập trung vào React và TypeScript.', 'Kỹ sư phần mềm', 'KS25-CNTT2', 'K25', TRUE),
    (3, 'Lê Minh Châu', '2004-01-09', 'FEMALE', '0923456789', 'candidate3@rikkeijobs.test', 'Hồ Chí Minh', 'Lập trình viên Fullstack', 'Sinh viên kỹ sư phần mềm, quan tâm đến phát triển sản phẩm.', 'Kỹ sư phần mềm', 'KS25-CNTT1', 'K25', FALSE)
ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    dob = EXCLUDED.dob,
    gender = EXCLUDED.gender,
    phone = EXCLUDED.phone,
    email = EXCLUDED.email,
    address = EXCLUDED.address,
    headline = EXCLUDED.headline,
    summary = EXCLUDED.summary,
    program = EXCLUDED.program,
    class_code = EXCLUDED.class_code,
    course_name = EXCLUDED.course_name,
    is_public = EXCLUDED.is_public;

INSERT INTO educations (user_id, school, major, from_date, to_date, gpa, note)
SELECT *
FROM (
    VALUES
        (1, 'Đại học Rikkei', 'Kỹ thuật phần mềm', DATE '2021-09-01', DATE '2025-06-30', 3.45, 'Học bổng học kỳ 2023'),
        (1, 'Trường THPT Nguyễn Huệ', 'Khối A', DATE '2018-09-01', DATE '2021-06-30', NULL, NULL),
        (2, 'Đại học Rikkei', 'Kỹ thuật phần mềm', DATE '2021-09-01', DATE '2025-06-30', 3.72, NULL)
) AS seed (user_id, school, major, from_date, to_date, gpa, note)
WHERE NOT EXISTS (SELECT 1 FROM educations);

INSERT INTO certificates (user_id, name, issuer, issued_at, expires_at, file_url, file_type)
SELECT *
FROM (
    VALUES
        (1, 'AWS Certified Cloud Practitioner', 'Amazon Web Services', DATE '2025-03-15', DATE '2028-03-15', NULL, NULL),
        (1, 'TOEIC Listening and Reading', 'IIG Vietnam', DATE '2024-11-20', DATE '2026-11-20', NULL, NULL),
        (2, 'Meta Front-End Developer', 'Coursera', DATE '2025-06-01', NULL, NULL, NULL)
) AS seed (user_id, name, issuer, issued_at, expires_at, file_url, file_type)
WHERE NOT EXISTS (SELECT 1 FROM certificates);
