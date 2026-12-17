-- Migration V78: Dev seed for AI-03 interview practice (T023DDB).
-- Seeds one completed practice for candidate1 (user_id = 1) on open JD id = 1.
-- Idempotent DML only; loaded exclusively in the dev profile.

INSERT INTO interview_practices (
    id,
    user_id,
    job_id,
    status,
    overall_score,
    summary,
    created_at
)
VALUES (
    1,
    1,
    1,
    'DONE',
    7.40,
    'Điểm mạnh: Câu 1 (Kỹ thuật) và Câu 4 (Hành vi) đạt 8/10, trình bày có cấu trúc và nêu được ví dụ thực tế. Điểm cần cải thiện: Câu 5 (Hành vi) đạt 6.5/10, cần bổ sung kết quả cụ thể và bài học rút ra.',
    '2026-12-10 09:00:00+07'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO practice_questions (
    id,
    practice_id,
    q_order,
    question,
    type,
    answer,
    score,
    feedback,
    suggestion
)
VALUES
    (
        1,
        1,
        1,
        'Bạn hãy trình bày cách thiết kế một REST API an toàn và dễ bảo trì cho hệ thống tuyển dụng.',
        'TECH',
        'Tôi chia API theo tài nguyên, dùng HTTPS, xác thực JWT, kiểm tra quyền theo vai trò và trả mã lỗi thống nhất. Tôi cũng đặt validate đầu vào và ghi log không chứa dữ liệu cá nhân.',
        8.00,
        'Đúng: 8/10 · Đủ: 8/10 · Rõ ràng: 8/10. Câu trả lời nêu được các nguyên tắc chính về bảo mật, phân quyền và xử lý lỗi.',
        'Bạn có thể bổ sung ví dụ về phân trang, giới hạn tần suất gọi API và cách kiểm thử bảo mật endpoint.'
    ),
    (
        2,
        1,
        2,
        'Bạn xử lý hiệu năng truy vấn và tránh lỗi N+1 trong ứng dụng web như thế nào?',
        'TECH',
        'Tôi dùng truy vấn batch hoặc join fetch khi cần, thêm chỉ mục cho cột lọc và theo dõi số lượng truy vấn trong môi trường kiểm thử để phát hiện N+1.',
        7.00,
        'Đúng: 7/10 · Đủ: 7/10 · Rõ ràng: 7/10. Câu trả lời đúng hướng nhưng chưa nêu cách đo lường cụ thể.',
        'Hãy trình bày thêm cách dùng EXPLAIN ANALYZE, DTO projection và tiêu chí đánh giá trước/sau tối ưu.'
    ),
    (
        3,
        1,
        3,
        'Bạn sẽ kiểm thử và đảm bảo chất lượng cho một thay đổi trước khi phát hành ra sao?',
        'TECH',
        'Tôi viết unit test cho logic chính, integration test cho luồng API và chạy lint, typecheck, build trước khi mở pull request. Nếu có thay đổi rủi ro cao, tôi bổ sung kiểm thử thủ công.',
        7.50,
        'Đúng: 7.5/10 · Đủ: 7.5/10 · Rõ ràng: 7.5/10. Câu trả lời bao quát được các tầng kiểm thử cơ bản.',
        'Bạn nên nêu rõ tiêu chí nghiệm thu, dữ liệu kiểm thử và cách xử lý khi kiểm thử tự động thất bại.'
    ),
    (
        4,
        1,
        4,
        'Hãy kể về một lần bạn xử lý bất đồng ý kiến trong nhóm phát triển.',
        'BEHAVIOR',
        'Trong một dự án nhóm, tôi và đồng đội khác quan điểm về cách tổ chức module. Tôi đề nghị cả hai viết ra ưu nhược điểm, cùng thử nghiệm một thay đổi nhỏ rồi cả nhóm chọn phương án có bằng chứng rõ ràng hơn.',
        8.00,
        'Đúng: 8/10 · Đủ: 8/10 · Rõ ràng: 8/10. Câu trả lời thể hiện tinh thần hợp tác và cách giải quyết dựa trên dữ liệu.',
        'Bạn có thể nhấn mạnh thêm kết quả cuối cùng và điều bạn học được về giao tiếp trong nhóm.'
    ),
    (
        5,
        1,
        5,
        'Hãy kể về một lần bạn phải học công nghệ mới trong thời gian ngắn để hoàn thành công việc.',
        'BEHAVIOR',
        'Tôi đọc tài liệu chính thức, làm một ví dụ nhỏ để kiểm chứng kiến thức và trao đổi với đồng đội khi gặp khó khăn. Tôi ưu tiên phần cần cho công việc trước rồi mở rộng dần.',
        6.50,
        'Đúng: 6.5/10 · Đủ: 6.5/10 · Rõ ràng: 6.5/10. Câu trả lời có phương pháp học nhưng thiếu kết quả cụ thể.',
        'Bạn nên nêu rõ công nghệ đã học, mốc thời gian thực tế, kết quả đạt được và bài học rút ra.'
    )
ON CONFLICT (id) DO NOTHING;

SELECT setval(
    'interview_practices_id_seq',
    COALESCE((SELECT MAX(id) FROM interview_practices), 1)
);

SELECT setval(
    'practice_questions_id_seq',
    COALESCE((SELECT MAX(id) FROM practice_questions), 1)
);
