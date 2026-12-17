-- V74: Dev seed enrichment for existing jobs (id 1..14) and job_skills.skill_id (DN-02).
-- Loaded only in the 'dev' profile. Does NOT insert jobs with id > 14, does NOT change any
-- APPROVED job count (totalOpenJobs stays 12), and preserves Company 2 jobs [2, 8, 12].

UPDATE job_skills AS js
SET skill_id = s.id
FROM skills AS s
WHERE
    js.skill_code = s.code
    AND js.skill_id IS NULL;

UPDATE jobs AS j
SET
    position = v.position,
    level = v.level,
    quantity = v.quantity,
    city = v.city,
    address = v.address,
    work_mode = v.work_mode,
    salary_min = v.salary_min,
    salary_max = v.salary_max,
    requirements = v.requirements,
    benefits = v.benefits,
    created_by = v.created_by
FROM (
    VALUES
        (
            1,
            'Java Backend Developer',
            'JUNIOR',
            3,
            'Hà Nội',
            'Tầng 21, Tòa nhà Handico, Phạm Hùng, Nam Từ Liêm',
            'HYBRID',
            15000000.00,
            25000000.00,
            'Thành thạo Java 21+, Spring Boot, REST API và SQL.',
            'Thưởng tháng 13, bảo hiểm sức khỏe, hỗ trợ đào tạo chứng chỉ.',
            4
        ),
        (
            2,
            'Fresher Java Developer',
            'FRESHER',
            5,
            'Đà Nẵng',
            'Khu phức hợp FPT Complex, Ngũ Hành Sơn',
            'ONSITE',
            8000000.00,
            14000000.00,
            'Nắm vững OOP, Java Core, SQL cơ bản và Git.',
            'Lộ trình đào tạo bài bản, phụ cấp ăn trưa, xe đưa đón.',
            5
        ),
        (
            3,
            'Backend Engineer',
            'MIDDLE',
            2,
            'Hà Nội',
            'Tòa nhà AC, Duy Tân, Cầu Giấy',
            'ONSITE',
            18000000.00,
            30000000.00,
            'Tối thiểu 2 năm kinh nghiệm Spring Boot và thiết kế microservices.',
            'Thưởng dự án, nghỉ phép linh hoạt, khám sức khỏe định kỳ.',
            NULL::BIGINT
        ),
        (
            4,
            'Frontend Developer',
            'JUNIOR',
            2,
            'TP. Hồ Chí Minh',
            'Khu Công nghệ cao, TP. Thủ Đức',
            'HYBRID',
            14000000.00,
            22000000.00,
            'Thành thạo ReactJS, TypeScript, HTML/CSS và Git.',
            'Làm việc hybrid 2 ngày/tuần, bảo hiểm toàn diện.',
            NULL::BIGINT
        ),
        (
            5,
            'Fullstack Developer',
            'MIDDLE',
            2,
            'TP. Hồ Chí Minh',
            'Tòa nhà Etown, Cộng Hòa, Tân Bình',
            'HYBRID',
            20000000.00,
            35000000.00,
            'Kinh nghiệm Java Spring Boot, ReactJS và cơ sở dữ liệu quan hệ.',
            'Gói phúc lợi linh hoạt, thưởng hiệu suất theo quý.',
            NULL::BIGINT
        ),
        (
            6,
            'Database & Backend Specialist',
            'MIDDLE',
            1,
            'Hà Nội',
            'Tầng 21, Tòa nhà Handico, Phạm Hùng, Nam Từ Liêm',
            'ONSITE',
            16000000.00,
            26000000.00,
            'Chuyên sâu tối ưu SQL, indexing, PostgreSQL và Java backend.',
            'Thưởng hiệu suất, hỗ trợ thi chứng chỉ cơ sở dữ liệu.',
            4
        ),
        (
            7,
            'Cloud & DevOps Junior Engineer',
            'JUNIOR',
            2,
            'Hà Nội',
            'Tòa nhà CMC, Duy Tân, Cầu Giấy',
            'ONSITE',
            12000000.00,
            20000000.00,
            'Có kinh nghiệm quản trị Linux, Docker, Git và nền tảng Cloud.',
            'Tài trợ chứng chỉ AWS/Azure, môi trường trẻ trung.',
            NULL::BIGINT
        ),
        (
            8,
            'Software QA / QC Engineer',
            'JUNIOR',
            3,
            'Đà Nẵng',
            'Khu phức hợp FPT Complex, Ngũ Hành Sơn',
            'ONSITE',
            10000000.00,
            18000000.00,
            'Thành thạo thiết kế test case, kiểm thử tự động API và SQL.',
            'Bảo hiểm FPT Care, thưởng lễ tết, du lịch hàng năm.',
            5
        ),
        (
            9,
            'Junior Frontend Engineer',
            'JUNIOR',
            2,
            'Hà Nội',
            'Tòa nhà AC, Duy Tân, Cầu Giấy',
            'ONSITE',
            12000000.00,
            18000000.00,
            'Nắm vững JavaScript ES6+, ReactJS và tích hợp RESTful API.',
            'Review lương 2 lần/năm, câu lạc bộ thể thao nội bộ.',
            NULL::BIGINT
        ),
        (
            10,
            'Software Engineer',
            'FRESHER',
            4,
            'TP. Hồ Chí Minh',
            'Tòa nhà Etown, Cộng Hòa, Tân Bình',
            'ONSITE',
            15000000.00,
            24000000.00,
            'Hiểu rõ Java, OOP, quy trình Agile và kỹ năng làm việc nhóm.',
            'Mentor 1-1, khóa đào tạo tiếng Anh miễn phí.',
            NULL::BIGINT
        ),
        (
            11,
            'Golang Backend Architect',
            'SENIOR',
            1,
            'Hà Nội',
            'Tầng 21, Tòa nhà Handico, Phạm Hùng, Nam Từ Liêm',
            'REMOTE',
            40000000.00,
            60000000.00,
            'Kinh nghiệm thiết kế hệ thống phân tán hiệu năng cao.',
            'Gói thu nhập cạnh tranh, làm việc từ xa linh hoạt.',
            4
        ),
        (
            12,
            'Java Developer',
            'FRESHER',
            2,
            'Đà Nẵng',
            'Khu phức hợp FPT Complex, Ngũ Hành Sơn',
            'ONSITE',
            10000000.00,
            15000000.00,
            'Kiến thức Java Core, Spring và cơ sở dữ liệu.',
            'Phụ cấp thực tập và cơ hội chuyển chính thức.',
            5
        ),
        (
            13,
            'Thực tập sinh Java Backend',
            'INTERN',
            5,
            'TP. Hồ Chí Minh',
            'Tòa nhà Etown, Quận Tân Bình',
            'ONSITE',
            3000000.00,
            5000000.00,
            'Sinh viên năm 3-4 CNTT, nắm vững Java Core và SQL cơ bản.',
            'Hỗ trợ thực tập, mentor IOC hướng dẫn trực tiếp.',
            4
        ),
        (
            14,
            'Thực tập sinh Backend IOC',
            'INTERN',
            5,
            'TP. Hồ Chí Minh',
            'Tòa nhà Etown, Quận Tân Bình',
            'HYBRID',
            3000000.00,
            5000000.00,
            'Sinh viên chuyên ngành phần mềm, sẵn sàng tham gia dự án IOC.',
            'Trợ cấp hàng tháng, đánh giá năng lực và cơ hội tuyển dụng.',
            4
        )
) AS v (
    id,
    position,
    level,
    quantity,
    city,
    address,
    work_mode,
    salary_min,
    salary_max,
    requirements,
    benefits,
    created_by
)
WHERE j.id = v.id;
