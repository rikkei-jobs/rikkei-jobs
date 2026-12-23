# NT-12 (T023019) — Quản trị: danh mục kỹ năng, trọng số, mẫu phiếu, nhật ký

## Mục tiêu

ADMIN cấu hình hệ thống không cần sửa code; mọi lần sửa dữ liệu đều có lý do và lịch sử.

## Contract đã chốt (các điểm spec chưa định nghĩa)

- Prefix thật `/api/v1/...`; mọi endpoint `/admin/*` chỉ ADMIN (`@PreAuthorize` +
  `RoutePolicyRegistry` mục 20), token khác nhận `403 FORBIDDEN`, ẩn danh `401`.
- `skills.active` (mặc định `true`): danh mục công khai `GET /skills` chỉ trả kỹ năng active
  (form JD + picker hồ sơ dùng chung danh mục này). Tra cứu nội bộ theo id/code
  (`findByIds`/`findByCodes`) vẫn resolve kỹ năng inactive để dữ liệu cũ (bằng chứng, điểm,
  gap) hiển thị nguyên vẹn.
- Xoá kỹ năng: còn bằng chứng hoặc `skill_scores` → `409 SKILL_IN_USE`, chỉ cho tắt `active`
  qua `PATCH /admin/skills/{id}/active`. Chưa có dữ liệu sử dụng → xoá cứng `204`.
- `score_weights`: PUT phải đủ 4 nguồn `LMS|EXAM|INTERNSHIP|MENTOR`, mỗi trọng số `0..100`,
  tổng đúng `100` nếu không `400 VALIDATION_ERROR`. Sau khi lưu hợp lệ, tính lại composite
  cho mọi ứng viên có `skill_scores`.
- Mẫu phiếu: CRUD gồm tiêu chí lồng nhau (description + skillId + weight như bảng DG-01).
  PUT thay toàn bộ danh sách tiêu chí.
- `PUT /admin/profiles/{userId}` và `PUT /admin/evidences/{id}`: `reason` bắt buộc không trống
  (`400` nếu thiếu). Chỉ ghi `change_logs` cho từng trường thực sự thay đổi (giá trị cũ/mới).
  Sửa điểm bằng chứng thì tính lại điểm kỹ năng của ứng viên.
- Data reports: candidate chỉ báo bằng chứng của chính mình (bằng chứng người khác → `404`).
  Admin xử lý từ `OPEN` sang `RESOLVED|REJECTED` kèm `resolution` bắt buộc; đã xử lý thì
  `409`. Xử lý cũng ghi `change_logs` (entity `DATA_REPORT`, field `status`).
  `GET /me/data-reports` là endpoint bổ sung để candidate xem kết quả xử lý (FE yêu cầu).
- `change_logs`: `entity` (`PROFILE|EVIDENCE|DATA_REPORT`), `entity_id`, `field`,
  `old_value`, `new_value`, `reason`, `admin_id`, `created_at`. Lọc theo `entity`, `from`, `to`
  (mốc thời gian ISO-8601), phân trang 1-based.

## DB

- `V86` (prod): `skills.active`, bảng `change_logs`, bảng `data_reports`
  (`status OPEN|RESOLVED|REJECTED` + `resolution`, `resolved_by`, `resolved_at`).
  Không FK chéo module: `admin_id`/`user_id`/`evidence_id`/`resolved_by` là scalar thuần.
- `V87` (dev seed): một data-report mẫu `OPEN` của candidate1 cho bằng chứng đầu tiên của
  candidate1 (chèn idempotent theo cặp user/evidence).

## Cách chạy

```bash
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Đăng nhập `admin1@rikkeijobs.test` (mật khẩu dev trong README gốc) → **Quản trị hệ thống**
(`/admin/governance`). Candidate xem nút **Báo dữ liệu sai** cạnh từng bằng chứng ở
`/candidate/skills` và mục **Báo dữ liệu sai của tôi** cùng trang.

## Verification

Xem `VERIFICATION.md`. Ảnh màn hình: `docs/images/nt12-admin-governance.png`,
`docs/images/nt12-candidate-report.png`.
