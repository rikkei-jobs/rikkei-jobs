# T023295 — DN-02: Quản lý Tin tuyển dụng (JD) & Ma trận Kỹ năng cho Doanh nghiệp

- **Mã task**: `T023295` (`DN-02` — Doanh nghiệp tạo, chỉnh sửa, cấu hình kỹ năng và vòng đời tin tuyển dụng)
- **Nhánh**: `feature/t023295-dn02-job-description` (chưa commit)
- **Nhánh đích**: `develop`
- **Bản tiếng Anh**: [`README.md`](README.md)
- **Migrations**: `V73__dn02_job_description_schema.sql` (`30` migration production) & `V74__dev_dn02_job_seed.sql` (`55` migration dev)
- **Trạng thái**: Backend M1 + Final Gate 1 **PASS** (`2,001/2,001` Maven tests, Spotless `797/797`, SpotBugs `0/0`, Real `redhat.java` & `vmware.vscode-spring-boot` `0/0` trên `45` tệp Java với `0` rác Eclipse, OpenAPI `125/144` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`92/92` tệp / `1,082/1,082` Vitest x3 `0 act()`, `0 B` CSS mới, CSS `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `91,378 B` Node / `91,210 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`47/47` suites, `463` cases, `4,328` asserts, `mock/data.json` `0` diff) | Final Gate 1 (`.\check.ps1` `26/26` `22m19s`, `./check.sh` `26/26` `17m48s`) & Final Gate 2 (`Reviewer` + `Challenger` `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (2 Batches: 65046f22, 3a6e9cd5)`** (`0` console/page/`429`/`500` errors; chi tiết tại [`VERIFICATION.md`](VERIFICATION.md))

---

## 1. Kiến trúc `DN-02`, Lược đồ `V73` & Hợp đồng Rule 13/14

`DN-02` (`T023295`) hoàn thiện toàn bộ luồng tạo, cấu hình ma trận 20 kỹ năng, quản lý danh sách và vòng đời JD (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`, `EXPIRED`) của `HR` mà vẫn tương thích ngược hoàn toàn với `TT-02` (`type = 'INTERNSHIP'`), `PublicJobs` (`totalOpenJobs = 12`), `UT-01..UT-07` và `AI-01`:

1. **Mở rộng Lược đồ Production (`V73__dn02_job_description_schema.sql`, migration production thứ `30`)**:
   - Bổ sung vào bảng `jobs` (`company`): `position`, `level` (`INTERN`, `FRESHER`, `JUNIOR`, `MIDDLE`, `SENIOR`), `quantity` (`>= 1`), `city`, `address`, `work_mode` (`ONSITE`, `HYBRID`, `REMOTE`), `salary_min`, `salary_max` (`chk_jobs_salary_bounds`), `requirements`, `benefits`, `created_by` (`BIGINT` vô hướng), `rejection_reason`, mở rộng `chk_jobs_type` (`RECRUITMENT`, `FULLTIME`, `PARTTIME`, `INTERNSHIP`), `chk_jobs_status` (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`), và chỉ mục `idx_jobs_company_status_created`.
   - Bổ sung vào `job_skills`: `skill_id INTEGER` (vô hướng theo Rule 14 — không có khóa ngoại vật lý chéo module), `chk_job_skills_required_level (0..100)` và ràng buộc duy nhất `uq_job_skills_job_skill_code UNIQUE (job_id, skill_code)`.

2. **Bổ sung Seed Dev (`V74__dev_dn02_job_seed.sql`, migration dev thứ `55`)**:
   - Điền `job_skills.skill_id` từ bảng `skills` và làm giàu dữ liệu cho 14 JD hiện có (`id = 1..14`).
   - Giữ nguyên bất biến baseline: không thêm JD `APPROVED` (`totalOpenJobs` giữ `12`), Công ty `2` giữ `[2, 8, 12]`, `users = 9`, `hr1` giữ `must_change_password = TRUE`.

3. **Khóa đồng thời `PESSIMISTIC_WRITE`, Múi giờ `Asia/Ho_Chi_Minh`, Truy vấn `O(1)` & Anti-IDOR**:
   - **Khóa bản ghi (`PESSIMISTIC_WRITE`)**: Mọi thao tác ghi JD của `HR` (`PUT /api/v1/jobs/{jobId}`, `PUT /api/v1/jobs/{jobId}/skills`, `POST /submit`, `POST /close`) đều dùng `findByIdForUpdate` sau khi kiểm tra quyền sở hữu doanh nghiệp (`404 NOT_FOUND` nếu khác doanh nghiệp).
   - **Cập nhật nguyên tử `APPROVED -> PENDING`**: `PUT /api/v1/jobs/{jobId}` hỗ trợ trường `skills` tùy chọn để cập nhật đồng thời nội dung JD và danh sách kỹ năng; khi chỉnh sửa JD đang `APPROVED`, hệ thống kiểm tra điều kiện hợp lệ (`>= 1` kỹ năng bắt buộc, hạn nộp hợp lệ, `salaryMin <= salaryMax`, `quantity >= 1`), chuyển trạng thái `APPROVED -> PENDING` để chờ duyệt lại và xóa `rejectionReason`. JD ở trạng thái `PENDING` hoặc `CLOSED` trả `409 CONFLICT` khi sửa.
   - **Kiểm tra hạn nộp (`Asia/Ho_Chi_Minh`)**: `validateNonPastDeadline` kiểm tra theo múi giờ `Asia/Ho_Chi_Minh` qua `Clock` tiêm vào (`400 VALIDATION_ERROR` nếu ở quá khứ).
   - **Phân trang 1-based `O(1)`**: `GET /api/v1/companies/me/jobs` nạp kỹ năng theo lô (`jobSkillRepository.findByJobIdIn` + `skillCatalogService.findByCodes`).
   - **Phân quyền xem chi tiết `GET /api/v1/jobs/{jobId}`**: Vai trò khác chỉ xem được JD `APPROVED` còn hạn (ẩn `createdBy`, `rejectionReason`); `HR` sở hữu doanh nghiệp xem được tất cả trạng thái (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`, `EXPIRED`) kèm `createdBy` và `rejectionReason`.

---

## 2. Hợp đồng OpenAPI (`125` Paths / `144` Ops + `4/4` Public Jobs)

OpenAPI (`dev` profile) cung cấp **`125` paths / `144` operations** trên `/api/api-docs` (`+6` paths / `+7` operations so với `TT-04`) và **`4/4`** trên `/api/api-docs/public-jobs`:

- `GET /api/v1/skills` (`AUTHENTICATED_ANY`): danh mục kỹ năng chuẩn.
- `POST /api/v1/jobs` (`HR`): tạo mới JD ở trạng thái `DRAFT` (`201 Created`).
- `PUT /api/v1/jobs/{jobId}` (`HR`): cập nhật nội dung JD và `skills` nguyên tử tùy chọn (`APPROVED -> PENDING`).
- `PUT /api/v1/jobs/{jobId}/skills` (`HR`): thay thế toàn bộ ma trận kỹ năng yêu cầu của JD (`APPROVED -> PENDING`).
- `GET /api/v1/companies/me/jobs` (`HR`, khai báo trước `/api/v1/companies/{id}` trong `RoutePolicyRegistry`): danh sách phân trang 1-based theo trạng thái.
- `GET /api/v1/jobs/{jobId}` (`AUTHENTICATED_ANY`): chi tiết JD theo phạm vi quyền sở hữu doanh nghiệp.
- `POST /api/v1/jobs/{jobId}/submit` (`HR`): gửi duyệt (`DRAFT`/`REJECTED -> PENDING`).
- `POST /api/v1/jobs/{jobId}/close` (`HR`): đóng JD (`-> CLOSED`).

---

## 3. Giao diện Direction A (`42` Protected Routes, `0 B` CSS mới)

- **Điều hướng & Routes (`42` routes được bảo vệ)**: Bổ sung mục `"JD"` (`/hr/jobs`) trên thanh điều hướng `HR` (`roleMenuConfig.ts`, `SharedAppLayout.tsx`, `HrHomePage.tsx`) cùng 3 route `/hr/jobs`, `/hr/jobs/new`, `/hr/jobs/:jobId/edit`.
- **Thành phần UI Direction A (`frontend/src/features/company/`, `0 B` CSS mới)**:
  - `HrJobsPage.tsx`: `.rj-cmd-header`, tab trạng thái `.rj-docked-tabs` (`Tất cả`, `Nháp`, `Chờ duyệt`, `Đang tuyển`, `Từ chối`, `Đã đóng`, `Hết hạn`), bảng `.rj-data-table`, `JobStatusBadge`, nút `"Gửi duyệt"` trực tiếp và hộp thoại `.rj-dialog` xác nhận `"Đóng JD"` (không dùng `window.confirm`).
  - `HrJobWizardPage.tsx`: trình hướng dẫn 2 bước (Bước 1: thông tin JD, trường `INTERNSHIP`, hạn nộp `Asia/Ho_Chi_Minh`, dải lương; Bước 2: chọn kỹ năng từ danh mục chuẩn, đánh dấu bắt buộc và thanh trượt `0–100`), hỗ trợ `"Lưu nháp"` và `"Lưu & gửi duyệt"` nguyên tử.
  - Tái sử dụng 100% lớp `.rj-*` / `.cp-*` sẵn có, không thêm byte CSS mới nào (`components.css` giữ nguyên).

---

## 4. Cách chạy & Dữ liệu mẫu (Không chứa Mật khẩu)

Chạy bằng Docker Compose hoặc cục bộ theo hướng dẫn ở [`README.md`](README.md#4-how-to-run-docker--local--sample-data-zero-secrets); tra cứu mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu văn bản thuần vào tài liệu).

- `hr2@rikkeijobs.test` (`company_id = 2`, `FPT Software`): sở hữu các JD `2` (`APPROVED`), `8` (`APPROVED`), `12` (`EXPIRED`) đã làm giàu qua `V74`; truy cập JD của Công ty `1` (`1`, `11`, `13`, `14`) nhận `404 NOT_FOUND`.
- `hr1@rikkeijobs.test` (`company_id = 1`): giữ `must_change_password = TRUE` (`403 MUST_CHANGE_PASSWORD` cho đến khi đổi mật khẩu).
