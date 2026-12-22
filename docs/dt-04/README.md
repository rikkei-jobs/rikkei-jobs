# DT-04 (T023D6F) — Cán bộ theo dõi đào tạo bổ sung theo lớp, khoá

## Mục tiêu

Cán bộ (STAFF) theo dõi việc học bổ sung (DT-01 gap → DT-02 enrollment → DT-03 learning path)
gộp theo lớp (`candidate_profiles.class_code`) và khoá (`candidate_profiles.course_name`).

## Contract đã chốt (ghi rõ các điểm spec chưa định nghĩa)

- Prefix thật: `/api/v1/staff/upskilling` (mọi route của hệ thống đều có prefix `/api/v1`).
- **Population**: mọi ứng viên có `candidate_profiles`, sắp xếp theo `user_id`. Ứng viên chưa
  chọn mục tiêu (DT-01) trả `target = null`, `readiness = null`, `missingSkills = []`; chưa ghi
  danh trả `enrollments = []`. Không áp visibility gate HR (gate đó dành cho HR xem hồ sơ công
  khai, không áp cho màn vận hành nội bộ của STAFF).
- `courseName`, `classCode`: khớp chính xác không phân biệt hoa/thường trên
  `candidate_profiles`.
- `status`: ứng viên có ít nhất một enrollment đúng trạng thái
  (`ENROLLED` / `IN_PROGRESS` / `COMPLETED`).
- `skillId`: ứng viên có kỹ năng đó trong `missingSkills` (kỹ năng còn thiếu so với mục tiêu).
- Phân trang 1-based mặc định `page=1`, `size=20`, tối đa `100`, bọc trong `PageResponse`
  theo quy ước chung (Rule API contract).
- Summary: `totalCandidates` (population sau lọc lớp/khoá nếu có), `inProgressCandidates`
  (có enrollment `ENROLLED`/`IN_PROGRESS`), `completedCandidates` (có enrollment `COMPLETED`),
  `totalEnrollments`, `topMissingSkills` (top 5 theo số ứng viên thiếu, hoà nhau sắp xếp theo
  `skillCode` tăng dần). Summary nhận tuỳ chọn `courseName`/`classCode` để thẻ tổng khớp bộ lọc.
- Export: cùng bộ lọc (trừ phân trang), file `.xlsx` một dòng/ứng viên.
- Detail lộ trình: `GET /staff/upskilling/{candidateId}/learning-path` trả `LearningPathResponse`
  của DT-03 (ACTIVE), `404 NOT_FOUND` khi ứng viên chưa có lộ trình. Endpoint này bổ sung cho
  yêu cầu "bấm 1 dòng xem lộ trình của ứng viên" ở FE vì `/me/learning-path` chỉ dành cho
  CANDIDATE tự xem.
- Quyền: cả 4 endpoint chỉ `STAFF` (`@PreAuthorize` + `RoutePolicyRegistry`); HR/CANDIDATE
  nhận `403 FORBIDDEN`, chưa đăng nhập nhận `401 UNAUTHORIZED`.

## DB

- `V84` (prod): `idx_candidate_profiles_class_course (class_code, course_name)` và
  `idx_enrollments_status_user (status, user_id)`. Chỉ mục đơn
  `enrollments(status)` đã có từ V57 và `candidate_profiles(class_code)`/`(course_name)` từ V53.
- `V85` (dev seed): `candidate_targets` user 1 → `JAVA_BACKEND_FRESHER` (position 1, trùng
  ACTIVE path ở V60) và **không seed enrollment cho user 1** để giữ nguyên invariant của V60
  (các suite DT-02 bắt đầu từ danh sách enrollment trống của candidate1). Enrollments mẫu:
  user 3 (SQL `IN_PROGRESS`, Git `ENROLLED`) và user 2 (Java `IN_PROGRESS`; Docker `COMPLETED`
  đã có ở V60). User 2 cố ý không seed target vì màn so sánh tự đánh giá DG-02 kỳ vọng position
  `DEFAULT` khi chưa lưu mục tiêu; user 3 cũng không seed target/path để giữ hành vi test DT-03
  (chưa có lộ trình → 404) và đóng vai trò ứng viên chưa có mục tiêu trong màn hình STAFF.

## Cách chạy

```bash
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Đăng nhập `staff1@rikkeijobs.test` (mật khẩu dev trong README gốc, `DEV_SEED_PASSWORD`) →
menu **Đào tạo bổ sung** (`/staff/upskilling`).

## Dữ liệu mẫu

| user | Lớp (`class_code`) | Khoá (`course_name`) | Mục tiêu | Enrollment |
|---|---|---|---|---|
| 1 Nguyễn Văn An | KS25-CNTT1 | K25 | JAVA_BACKEND_FRESHER | — (chưa ghi danh) |
| 2 Trần Thị Bình | KS25-CNTT2 | K25 | — (chưa chọn) | Java IN_PROGRESS 60%, Docker COMPLETED 92 |
| 3 Lê Minh Châu | KS25-CNTT1 | K25 | — (chưa chọn) | SQL IN_PROGRESS 45%, Git ENROLLED |

## Verification

Xem `VERIFICATION.md`. Ảnh màn hình: `docs/images/dt04-staff-upskilling.png`,
`docs/images/dt04-staff-upskilling-dialog.png`.
