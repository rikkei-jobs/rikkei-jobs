# PR Description — `[DN-05]` T02315B: Giao diện doanh nghiệp: hồ sơ công ty, tài khoản HR

**Proposed PR Title (copy verbatim)**:

```text
[DN-05] T02315B: Giao diện doanh nghiệp: hồ sơ công ty, tài khoản HR
```

- **Task Code**: `T02315B` (`DN-05` — Giao diện doanh nghiệp: hồ sơ công ty, tài khoản HR)
- **Branch**: `feature/t02315b-dn05-company-hr-ui` -> `develop` (uncommitted)

## 1. Tóm tắt thay đổi

Hoàn thiện phân hệ **DN-05 (`T02315B`)** theo thiết kế Direction A cho hai vai trò `HR` và `STAFF` (`ADMIN`):

- **Database (`V75__user_lock_audit_columns.sql`)**:
  - Bổ sung `locked_reason VARCHAR(500)`, `locked_at TIMESTAMPTZ`, ràng buộc `chk_users_locked_reason_not_blank`, và chỉ mục tổng hợp `idx_users_company_role_id (company_id, role, id)` trên bảng `users`.
- **Backend APIs & Bảo mật**:
  - Nâng cấp `GET /api/v1/staff/companies` (giữ tương thích ngược `UT-04`/`DN-01`, hỗ trợ tìm kiếm `q`, lọc `status`, phân trang và trả về `hrCount` + `jobCount` bằng truy vấn gộp `O(1)`).
  - Bổ sung `GET /api/v1/staff/companies/{id}` trả về chi tiết doanh nghiệp, danh sách tài khoản `HR` kèm thông tin khóa (`lockedReason`, `lockedAt`), và thống kê tổng hợp.
  - Bổ sung `POST /api/v1/staff/hr-accounts/{id}/lock` và `POST /api/v1/staff/hr-accounts/{id}/unlock` (kiểm tra lý do bắt buộc, chỉ áp dụng cho `role == HR`, chặn khóa/mở khóa trùng `409`).
  - Thu hồi JWT ngay lập tức tại `JwtAuthFilter` (`401 ACCOUNT_LOCKED`: `"Tài khoản đã bị khóa bởi quản trị viên."`) và bảo toàn trạng thái `LOCKED` trong `AuthService.login()`, `ssoLogin()`, và `resetPassword()`.
  - OpenAPI đạt **`128` paths / `147` operations** (và **`4/4`** cho `public-jobs`).
- **Frontend (`Direction A`, `0 B` CSS mới)**:
  - **HR `/hr/company`**: Xem trước logo tức thì khi chọn tệp (`useCompanyLogo.ts`), hỗ trợ mô tả công ty nhiều dòng, và bảng xem trước dưới góc nhìn ứng viên (`CompanyCandidatePreview.tsx`) hiển thị dữ liệu đã lưu từ máy chủ.
  - **STAFF `/staff/companies` & `/staff/companies/:companyId`**: Mở khóa mục `"Doanh nghiệp"` trên thanh điều hướng, hỗ trợ tìm kiếm/lọc trạng thái, xem `hrCount`/`jobCount`, tạo tài khoản HR trực tiếp trên trang chi tiết (xử lý reload an toàn khi gặp `502`), và hộp thoại khóa/mở khóa `.rj-dialog` chuẩn accessibility.
- **Tài liệu song ngữ**: `docs/dn05/README.md`, `docs/dn05/README.vi.md`, `docs/dn05/VERIFICATION.md`, `docs/dn05/PR_DESCRIPTION.md`.

---

## 2. Cách chạy & Kiểm thử

```powershell
# Khởi chạy toàn bộ stack Docker Compose
docker compose --env-file .env.example up -d --build --wait

# Chạy bộ gate kiểm tra đầy đủ (Windows / Git Bash)
.\check.ps1
./check.sh
```

- Giao diện Web: `http://127.0.0.1:3000`
- Swagger UI: `http://127.0.0.1:3000/api/docs`
- Mailpit UI (DEV SMTP): `http://127.0.0.1:8025`

---

## 3. Dữ liệu mẫu (`dev` profile)

- Tài khoản dùng mật khẩu mặc định môi trường dev (tham chiếu [`README.md` mục Default Sample Accounts](../../README.md#-default-sample-accounts-dev-profile), không nhúng mật khẩu vào PR):
  - `STAFF`: `staff@rikkeijobs.test` -> quản lý `/staff/companies` và `/staff/companies/:companyId`.
  - `HR` (Công ty 1, `APPROVED`): `hr1@rikkeijobs.test` -> chỉnh sửa `/hr/company`.
  - `HR` (Công ty 2, `APPROVED`): `hr2@rikkeijobs.test` -> kiểm tra đa doanh nghiệp.
- Kiểm thử E2E (`test_dn05_company_hr.test.mjs`) tự tạo tài khoản `HR` tạm để kiểm tra khóa/mở khóa, giữ nguyên trạng thái sạch cho `hr1` và `hr2`.

---

## 4. Thay đổi test hiện có

Theo quy định Team Lead về cập nhật assertion liên quan đến tính năng mới, các test hiện có được điều chỉnh tối thiểu như sau:

1. **`backend/src/test/java/com/rikkei/jobs/ai/AiGovernanceIntegrationTest.java` (dòng `505`, `525`, `558`)** & **`backend/src/test/java/com/rikkei/jobs/docs/OpenApiCoverageIntegrationTest.java` (dòng `929-930`)**:
   - Lý do: `DN-05` bổ sung 3 endpoint mới cho `STAFF` (`GET /api/v1/staff/companies/{id}`, `POST /api/v1/staff/hr-accounts/{id}/lock`, `POST /api/v1/staff/hr-accounts/{id}/unlock`) và migration `V75__user_lock_audit_columns.sql`.
   - Thay đổi: Cập nhật kỳ vọng OpenAPI từ `125` paths / `144` ops lên **`128` paths / `147` ops** (giữ nguyên `4/4` ở `public-jobs`), và cập nhật số lượng/tên phiên bản migration (`"75"`).
2. **`17` file test kiểm tra số lượng Flyway migration (`backend/src/test/...`)**:
   - Lý do: Thêm 1 file migration production `V75__user_lock_audit_columns.sql`.
   - Thay đổi: Cập nhật bộ đếm từ `30 -> 31` migration production và `56 -> 57` migration dev, bảo đảm không nới lỏng bất kỳ kiểm tra toàn vẹn schema nào.
3. **`backend/src/test/java/com/rikkei/jobs/company/service/CompanyServiceImplTest.java` & `RoutePolicyRegistryTest.java`**:
   - Lý do: Bổ sung dependency/trường tổng hợp `hrCount`/`jobCount` trong `CompanyServiceImpl` và hai route bảo vệ mới cho `STAFF`.
   - Thay đổi: Cập nhật constructor/stub unit test tương ứng và thêm kiểm tra RBAC cho route mới (không bỏ qua quyền truy cập cũ).
4. **`frontend/src/components/layout/SharedAppLayout.test.tsx` (dòng `244`)**:
   - Lý do: `DN-05` mở khóa mục điều hướng `"Doanh nghiệp"` (`/staff/companies`) cho `STAFF`.
   - Thay đổi: Cập nhật kỳ vọng `disabled: true` -> `disabled: false` trên mục menu `/staff/companies`.
5. **`frontend/src/utils/roleUtils.test.ts` (dòng `107-109`)**:
   - Lý do: Bổ sung 2 route được bảo vệ bởi RBAC cho `STAFF` (`/staff/companies` và `/staff/companies/:companyId`).
   - Thay đổi: Cập nhật số lượng `PROTECTED_ROUTE_POLICIES` từ `42` lên `44` và kiểm tra quyền truy cập đúng vai trò `STAFF`.

---

## 5. Kết quả kiểm chứng Gate 1 & Gate 2

- **`.\check.ps1`**: **PASS** (`26/26` gate, `25m56s`, exit `0`).
- **`./check.sh`**: **PASS** (`26/26` gate, `20m21s`, exit `0`, Git Bash).
- **Backend (`mvnw`)**: **`2,011/2,011`** Surefire tests PASS, Spotless `803` files clean, `-Xlint:all -Werror` `0` cảnh báo, SpotBugs `0/0`.
- **Real Java LSP** (`redhat.java` + `vmware.vscode-spring-boot`): **`42/42`** file Java đạt **`0/0`** lỗi/cảnh báo, `0` rác Eclipse.
- **Frontend**: Vitest **`94/94` files, `1,087/1,087` tests x3** (`29.44s / 30.04s / 29.80s`, `0 act()` warnings); Vite build `384ms`; CSS **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9`** (`<= 31,744 B`, `0 B` CSS mới); Entry JS **`91,604 B` / `91,426 B`** (`<= 105,000 B`); Contrast **`149/149` PASS**.
- **Fresh Docker Compose E2E**: **`48/48` suites PASS** (`468` cases, `4,438` assertions, `94.26s`), `mock/data.json` clean, `docker compose down -v` sạch `0/0/0`.
- **Final Gate 2 (`Reviewer` + `Challenger`)**: **PASS (`0` defects)**.
- **OpenAPI**: **`128` paths / `147` operations** + **`4/4`** `public-jobs`.

---

## 6. Kết quả kiểm thử `/browser` trên host (`PASS 100%`)

Kiểm thử trực tiếp trên Docker Compose stack tại `http://127.0.0.1:3000` (`0` `console.error`, `0` `pageerror`, `0` HTTP `429`, `0` HTTP `>= 500`):

- [x] **Batch 1 (`01cc726e-7197-4461-9964-36239e4af0de`) — PASS 100%**:
  - Chuyển hướng chưa đăng nhập (`/hr/company`, `/staff/companies`, `/staff/companies/2` -> `/login`) và chặn RBAC (`candidate1` -> `/candidate`).
  - `hr2` `/hr/company`: Direction A (`173` `.rj-*`, `0` emoji, tiếng Việt đầy đủ dấu), lưu mô tả nhiều dòng (`PUT /api/v1/companies/me -> 200`), từ chối PNG lỗi (`400`), tải PNG hợp lệ (`POST /api/v1/companies/me/logo -> 200`, `data-logo-state="ready"`), `"Xem trước như ứng viên thấy"` khớp dữ liệu + logo đã lưu và giữ nguyên sau reload.
  - `staff1` `/staff/companies` & `/staff/companies/2`: mục `"Doanh nghiệp"` trên thanh điều hướng mở khóa & active ở cả hai route, tìm kiếm theo tên (`"Đông Dương"`) và mã số thuế (`"0109283746"`), lọc `ACTIVE`/`LOCKED`, tạo HR tạm (`POST .../hr-accounts -> 201`, thư mời tới Mailpit `:8025`).
  - Modal khóa tài khoản (`Escape` trả tiêu điểm về nút kích hoạt, chặn lý do rỗng), khóa `hr2` (`200`) -> tab giữ JWT cũ lập tức nhận `401 ACCOUNT_LOCKED`, đăng nhập lại bị chặn (`401` `"Tài khoản đã bị khóa bởi quản trị viên."`), mở khóa (`200`) -> `hr2` đăng nhập lại `200`.
- [x] **Batch 2 (`05719558-3770-4a47-a218-48c19c66f079`) — PASS 100%** (`0` HTTP `>= 400`):
  - Ma trận responsive `16/16` (`320..1920` + `640x450`, Light & Dark) trên cả 3 màn hình (`/hr/company`, `/staff/companies`, `/staff/companies/2`): **`0/48` tràn ngang**, **`0/48` chồng lấn**, điều hướng `Tab`/`Shift+Tab` chuẩn xác.
  - `8/8` modal mobile (`"Khóa tài khoản"` & `"Thêm tài khoản HR"` tại `320`/`375`, Light & Dark): `withinVp=true`, `0` tràn ngang/chồng lấn nút, `Escape` trả đúng tiêu điểm (không rơi về `BODY`).
  - Hồi quy `UT-04` (`/staff/board` tải 2 công ty qua `GET /api/v1/staff/companies -> 200`), `/staff/internship-placements`, `/hr/jobs`, `/hr/board`: `0` chồng lấn, `0` lỗi.
  - Swagger UI (`/api/docs`) hiển thị đủ các endpoint `DN-05`; `/api/api-docs` = **`128` paths / `147` ops** và `/api/api-docs/public-jobs` = **`4/4`**.
