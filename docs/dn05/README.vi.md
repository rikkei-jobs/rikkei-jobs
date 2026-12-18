# DN-05 (T02315B) — Hồ sơ doanh nghiệp & Quản lý tài khoản HR

> **Phiên bản tiếng Anh**: [`README.md`](./README.md)

**DN-05 (`T02315B`)** hoàn thiện giao diện chỉnh sửa hồ sơ doanh nghiệp theo thiết kế Direction A cho `HR` và bổ sung luồng quản lý cho `STAFF` (`ADMIN`): danh sách doanh nghiệp, chi tiết doanh nghiệp, tạo tài khoản `HR`, và khóa/mở khóa tài khoản `HR` kèm thu hồi JWT ngay lập tức.

---

## 1. Tổng quan Kiến trúc & Phạm vi

### 1.1 Cơ sở dữ liệu (`Flyway V75`)

- `backend/src/main/resources/db/migration/V75__user_lock_audit_columns.sql`:
  - Bổ sung hai cột `locked_reason VARCHAR(500)` và `locked_at TIMESTAMPTZ` vào bảng `users`.
  - Bổ sung ràng buộc `chk_users_locked_reason_not_blank` (`locked_reason IS NULL OR btrim(locked_reason) <> ''`) nhằm chặn lý do khóa rỗng ở tầng cơ sở dữ liệu.
  - Bổ sung chỉ mục tổng hợp `idx_users_company_role_id (company_id, role, id)` để tối ưu truy vấn danh sách `HR` theo công ty và thống kê `hrCount`.
- Tổng số migration sau `V75`: **`31` migration production** (`V1`..`V75`) và **`57` migration dev**.

### 1.2 Backend APIs & Bảo mật (`Spring Boot 3.5.x`)

1. **`GET /api/v1/staff/companies`** (`STAFF` / `ADMIN`):
   - Giữ tương thích ngược đầy đủ với các caller `UT-04` và `DN-01`, đồng thời hỗ trợ lọc theo từ khóa `q` (tên công ty hoặc mã số thuế, `ESCAPE '\'`), trạng thái `status` (`PENDING`, `APPROVED`, `REJECTED`), phân trang `page`/`size`, và trả về `hrCount` + `jobCount` bằng truy vấn gộp `O(1)` (không N+1).
2. **`GET /api/v1/staff/companies/{id}`** (`STAFF` / `ADMIN`):
   - Trả về thông tin chi tiết công ty, danh sách tài khoản `HR` của công ty (`id`, `fullName`, `email`, `status`, `lockedReason`, `lockedAt`, `createdAt`), và số lượng tổng hợp (`hrCount`, `jobCount`).
3. **`POST /api/v1/staff/hr-accounts/{id}/lock`** (`STAFF` / `ADMIN`):
   - Kiểm tra `reason` (cắt khoảng trắng, bắt buộc, tối đa `500` ký tự -> `400` nếu rỗng hoặc quá dài), đảm bảo `user.role == HR` (`400` nếu không phải `HR`), cập nhật `status = LOCKED`, `lockedReason`, `lockedAt = Instant.now()`, và trả về `409 Conflict` nếu tài khoản đã ở trạng thái `LOCKED`.
4. **`POST /api/v1/staff/hr-accounts/{id}/unlock`** (`STAFF` / `ADMIN`):
   - Khôi phục `status = ACTIVE`, xóa `lockedReason = null` và `lockedAt = null`; trả về `409 Conflict` nếu tài khoản chưa bị khóa hoặc `400 Bad Request` nếu không phải tài khoản `HR`.
5. **Thu hồi JWT ngay lập tức & Bảo toàn trạng thái khóa khi đăng nhập/đặt lại mật khẩu**:
   - `JwtAuthFilter` kiểm tra trạng thái tài khoản từ cơ sở dữ liệu và trả về `401 Unauthorized` với mã lỗi `ACCOUNT_LOCKED` và thông điệp `"Tài khoản đã bị khóa bởi quản trị viên."` cho mọi JWT đang lưu hành của tài khoản bị khóa.
   - `AuthService.login()`, `AuthService.ssoLogin()`, và `AuthService.resetPassword()` bảo toàn trạng thái `LOCKED` và chặn truy cập nhất quán (`401 ACCOUNT_LOCKED`), tránh việc tài khoản bị quản trị viên khóa có thể mở khóa gián tiếp qua SSO hoặc đặt lại mật khẩu.
6. **Phủ OpenAPI**:
   - Spec `/api/api-docs`: **`128` paths / `147` operations** (tăng từ `125` / `144`).
   - Nhóm `/api/api-docs/public-jobs`: **`4` paths / `4` operations** (giữ nguyên).

### 1.3 Giao diện Frontend (`Direction A`, `0 B` CSS mới)

- **HR `/hr/company`** (`HrCompanyPage.tsx`, `CompanyCandidatePreview.tsx`, `useCompanyLogo.ts`):
  - Xem trước logo tức thì phía client qua `URL.createObjectURL` ngay khi chọn tệp (kèm `URL.revokeObjectURL` khi đổi ảnh hoặc unmount).
  - Ô mô tả công ty hỗ trợ nhiều dòng (multi-line), giữ nguyên xuống dòng khi lưu và hiển thị.
  - Khung xem trước dưới góc nhìn ứng viên (`CompanyCandidatePreview.tsx`) chỉ phản ánh **dữ liệu đã lưu từ máy chủ** (không hiển thị bản nháp chưa lưu), gồm tên công ty, logo, địa điểm, lĩnh vực, quy mô, website, huy hiệu xác minh và mô tả nhiều dòng.
- **STAFF `/staff/companies`** (`StaffCompaniesPage.tsx`):
  - Mở khóa liên kết điều hướng dùng chung (`{ label: 'Doanh nghiệp', path: '/staff/companies', disabled: false }`).
  - Tìm kiếm theo từ khóa `q`, lọc theo trạng thái (`Tất cả`, `Chờ duyệt`, `Đã duyệt`, `Từ chối`), hiển thị cột `hrCount` và `jobCount`, phân trang và liên kết tới `/staff/companies/:companyId`.
- **STAFF `/staff/companies/:companyId`** (`StaffCompanyDetailPage.tsx`):
  - Hiển thị đầy đủ thông tin doanh nghiệp, biểu mẫu **Thêm tài khoản HR** trực tiếp (`POST /api/v1/staff/companies/{id}/hr-accounts`, tự tải lại danh sách khi gặp `201` hoặc `502` lỗi gửi email một phần), và danh sách tài khoản `HR` kèm trạng thái, lý do khóa, thời điểm khóa.
  - Hộp thoại xác nhận Khóa / Mở khóa dùng thành phần `.rj-dialog` chuẩn truy cập (giữ tiêu điểm trong dialog, `Escape` đóng hộp thoại và trả tiêu điểm về nút kích hoạt, kiểm tra lý do khóa bắt buộc).
- **Không tăng ngân sách CSS**: Toàn bộ màn hình `DN-05` tái sử dụng `.rj-*` sẵn có của Direction A, giữ nguyên dung lượng CSS nén (`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9` <= `31,744 B`).

---

## 2. Hướng dẫn chạy

### 2.1 Khởi chạy toàn bộ Docker Compose

```powershell
docker compose --env-file .env.example up -d --build --wait
```

- Giao diện Web / Gateway: `http://127.0.0.1:3000`
- Swagger UI: `http://127.0.0.1:3000/api/docs`
- Mailpit UI (DEV SMTP): `http://127.0.0.1:8025`

### 2.2 Bộ kiểm tra chất lượng cục bộ

```powershell
.\check.ps1
```

Hoặc trên Git Bash:

```bash
./check.sh
```

### 2.3 Kiểm thử E2E (`DN-05` + bộ hồi quy)

```bash
node e2e/tier1-features/test_dn05_company_hr.test.mjs
node e2e/run-all.mjs
```

---

## 3. Tài khoản mẫu & Dữ liệu dev

- Xem [Tài khoản mẫu mặc định (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) để lấy thông tin đăng nhập môi trường dev (không lưu mật khẩu dạng plain text trong tài liệu này).
- Các tài khoản mẫu liên quan tới `DN-05`:
  - **Staff duyệt hồ sơ (`STAFF`)**: `staff@rikkeijobs.test` — truy cập `/staff/companies` và `/staff/companies/:companyId`.
  - **HR Công ty 1 (`HR`, `APPROVED`)**: `hr1@rikkeijobs.test` — chỉnh sửa `/hr/company` (giữ nguyên trạng thái hoạt động sau khi thử nghiệm thủ công).
  - **HR Công ty 2 (`HR`, `APPROVED`)**: `hr2@rikkeijobs.test` — tài khoản HR của doanh nghiệp thứ hai phục vụ kiểm tra danh sách và chi tiết đa công ty.
- Trong kiểm thử tự động E2E (`test_dn05_company_hr.test.mjs`), hệ thống tạo mới tài khoản HR riêng cho từng lần chạy để kiểm thử khóa/mở khóa, không làm ảnh hưởng các tài khoản seed `hr1` / `hr2`.

---

## 4. Tóm tắt kiểm chứng

Xem [`VERIFICATION.md`](./VERIFICATION.md) để tra cứu đầy đủ số liệu Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,011/2,011`, Vitest `94/94` x3, Docker E2E `48/48`), Gate 2 (`0` defects) và bằng chứng kiểm thử `/browser` trên host (`Batch 1` & `Batch 2` **PASS 100%**).
