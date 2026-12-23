# PR Description — `[DN-02]` T023295: Doanh nghiệp quản lý tin tuyển dụng (JD) và ma trận kỹ năng

**Proposed PR Title (copy verbatim)**:

```text
[DN-02] T023295: Doanh nghiệp quản lý tin tuyển dụng (JD) và ma trận kỹ năng
```

- **Task Code**: `T023295` (`DN-02` — Quản lý tin tuyển dụng & kỹ năng yêu cầu của doanh nghiệp)
- **Branch**: `feature/t023295-dn02-job-description` -> `develop` (uncommitted)
- **Verification Status**: Backend M1 + Final Gate 1 **PASS** (`2,001/2,001` Maven tests, Spotless `797/797`, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` & `vmware.vscode-spring-boot` `0/0` across `45` Java files with `0` Eclipse debris, OpenAPI `125/144` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`92/92` files / `1,082/1,082` Vitest x3 `0 act()`, `0 B` new CSS, `dist/assets/index-*.css` `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `91,378 B` Node / `91,210 B` GNU `<= 105,000 B`, `149/149` contrast, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`47/47` suites, `463` cases, `4,328` asserts, `mock/data.json` `0` diff) | Final Gate 1 (`.\check.ps1` `26/26` `22m19s`, `./check.sh` `26/26` `17m48s`) & Final Gate 2 (`Reviewer` + `Challenger` `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (2 Batches: 65046f22, 3a6e9cd5)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **English Guide**: [`docs/dn02/README.md`](README.md) | **Vietnamese Guide**: [`docs/dn02/README.vi.md`](README.vi.md) | **Verification Evidence**: [`docs/dn02/VERIFICATION.md`](VERIFICATION.md)

---

## Part 1: Vietnamese Summary / Tóm tắt PR (Tiếng Việt)

### 1.1. Tổng quan Nghiệp vụ, Kiến trúc & Màn hình Direction A (`DN-02`)

- **Cơ sở dữ liệu (`V73` production / `V74` dev)**:
  - `V73__dn02_job_description_schema.sql` (`30` migration production): mở rộng bảng `jobs` với `position`, `level`, `quantity`, `city`, `address`, `work_mode`, `salary_min`, `salary_max`, `requirements`, `benefits`, `created_by`, `rejection_reason`, mở rộng `chk_jobs_type` (`RECRUITMENT`, `FULLTIME`, `PARTTIME`, `INTERNSHIP`), `chk_jobs_status` (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`), chỉ mục `idx_jobs_company_status_created`; mở rộng `job_skills` với `skill_id INTEGER` vô hướng (Rule 14), `chk_job_skills_required_level` (`0..100`) và `uq_job_skills_job_skill_code`.
  - `V74__dev_dn02_job_seed.sql` (`55` migration dev): điền `job_skills.skill_id` và làm giàu dữ liệu cho 14 JD hiện có (`id = 1..14`), giữ nguyên `totalOpenJobs = 12` và các JD Công ty `2` `[2, 8, 12]`.
- **Backend API, Bảo mật & Hiệu năng (`125` Paths / `144` Ops + `4/4` Public Jobs)**:
  - `GET /api/v1/skills` (`AUTHENTICATED_ANY`): danh mục kỹ năng chuẩn dùng cho JD.
  - `POST /api/v1/jobs` (`HR`): tạo mới JD nháp (`DRAFT`, `201 Created`).
  - `PUT /api/v1/jobs/{jobId}` (`HR`): cập nhật nội dung JD kèm `skills` nguyên tử tùy chọn; khi chỉnh sửa JD `APPROVED` hoặc `EXPIRED` sẽ chuyển về `PENDING` và xóa `rejectionReason`; khóa bản ghi bằng `PESSIMISTIC_WRITE`, kiểm tra hạn nộp theo múi giờ `Asia/Ho_Chi_Minh`.
  - `PUT /api/v1/jobs/{jobId}/skills` (`HR`): thay thế toàn bộ kỹ năng yêu cầu (`APPROVED -> PENDING`), khóa `PESSIMISTIC_WRITE`.
  - `GET /api/v1/companies/me/jobs` (`HR`, đăng ký trước `/api/v1/companies/{id}`): danh sách JD phân trang 1-based theo trạng thái, nạp kỹ năng `O(1)` qua `findByJobIdIn` + `findByCodes`.
  - `GET /api/v1/jobs/{jobId}` (`AUTHENTICATED_ANY`): cho phép `HR` sở hữu doanh nghiệp xem mọi trạng thái JD của công ty mình (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`, `EXPIRED`) kèm `createdBy` và `rejectionReason`; người khác chỉ xem được JD `APPROVED` còn hạn (ẩn các trường nội bộ HR).
  - `POST /api/v1/jobs/{jobId}/submit` (`DRAFT`/`REJECTED -> PENDING`, kiểm tra `>= 1` kỹ năng bắt buộc và hạn nộp `Asia/Ho_Chi_Minh`) và `POST /api/v1/jobs/{jobId}/close` (`-> CLOSED`).
- **Tóm tắt Màn hình & Trải nghiệm Direction A (Light & Dark, `42` Protected Routes, `0 B` CSS mới)**:
  - **Trang chủ HR (`HrHomePage`) & Điều hướng**: hiển thị tác vụ `"Quản lý JD"`, mục thanh bên `"JD"` (`/hr/jobs`) được đánh dấu `active` khi ở `/hr/jobs/*`, trong khi mục `"Tuyển dụng"` vẫn sáng đúng trên `/hr/jobs/:jobId/applications`.
  - **Danh sách JD (`/hr/jobs`, `HrJobsPage`)**: chuẩn Direction A (`144` lớp `.rj-*`, `0` emoji, đầy đủ dấu tiếng Việt) với 7 tab lọc trạng thái (`.rj-docked-tabs`), phân trang 1-based, `JobStatusBadge`, banner lý do từ chối khi `REJECTED`, nút `"Gửi duyệt"` trực tiếp và hộp thoại `.rj-dialog` xác nhận `"Đóng JD"` (hỗ trợ `Escape` trả focus, hoạt động đồng bộ cả Light & Dark trên `320..1920`).
  - **Wizard 2 bước (`/hr/jobs/new` & `/hr/jobs/:jobId/edit`, `HrJobWizardPage`)**: Bước 1 cấu hình thông tin JD, trường `INTERNSHIP` (`preferredBatch`, `durationWeeks`), đơn vị `(VNĐ)` và chặn hạn nộp quá khứ / `salaryMin > salaryMax`; Bước 2 chọn kỹ năng từ 20 kỹ năng chuẩn, công tắc bắt buộc và thanh trượt `0–100`, chặn khi thiếu kỹ năng bắt buộc, hỗ trợ `"Lưu nháp"` và `"Lưu & gửi duyệt"` nguyên tử (`PENDING` mở lại ở chế độ chỉ đọc `16/16` khóa kiểm soát; `hr2` mở `/hr/jobs/11/edit` nhận `404` anti-IDOR).

### 1.2. Thay đổi test hiện có

Theo phê duyệt có điều kiện của Team Lead (`docs/dn02/PHASE0_ACK.md` — tuân thủ đầy đủ 4 điều kiện đã xác nhận), 3 vị trí test trước `DN-02` được cập nhật để phản ánh đúng hợp đồng mới:

1. `backend/src/test/java/com/rikkei/jobs/security/RbacPermissionMatrixIntegrationTest.java:2124-2133`: `GET /api/v1/jobs/{jobId}` nay cho phép `HR` sở hữu đọc JD thuộc công ty mình ở mọi trạng thái, nên `hr2@rikkeijobs.test` (`company_id = 2`) đọc Job `12` (`EXPIRED` của Công ty `2`) trả `200 OK` (thay vì `404`), trong khi Job `11` (`DRAFT` Công ty `1`) và `999999` vẫn giữ `404 NOT_FOUND`.
2. `backend/src/test/java/com/rikkei/jobs/candidate/GapAnalysisIntegrationTest.java:593-617`: Cập nhật khẳng định `D6 Group B` cho `hr2@rikkeijobs.test` đọc Job `12` của chính Công ty `2` trả `200 OK`, giữ `404 NOT_FOUND` cho Job `11` của Công ty `1` và `999999`.
3. `e2e/tier2-boundaries/test_rbac_matrix_boundaries.test.mjs:376-388,673`: Tại dòng `376-388`, cập nhật nhánh `HR` đọc `GET /api/v1/jobs/12` sang `200 OK` (các vai trò khác vẫn `404`, `DRAFT /jobs/11` vẫn `404`); tại dòng `673` (nay là `PATCH /api/v1/jobs/1` ở dòng `676`), chuyển phép thử phương thức HTTP chưa hỗ trợ từ `PUT` sang `PATCH` vì `DN-02` đã định nghĩa `PUT /api/v1/jobs/{jobId}` cho `ROLE_HR`.

### 1.3. Cách chạy & Dữ liệu mẫu `V74` (Không chứa Mật khẩu)

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose --env-file .env.example up -d --build --wait
```

Chạy kiểm thử chất lượng cục bộ đầy đủ:

```powershell
.\check.ps1
```

```bash
./check.sh
```

- Tra cứu tài khoản mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu văn bản thuần trong PR/tài liệu).
- **Dữ liệu mẫu `V74__dev_dn02_job_seed.sql`** (làm giàu `jobs 1..14`): `hr2@rikkeijobs.test` (`company_id = 2`) quản lý `Job 2` (`APPROVED`), `Job 8` (`APPROVED`), `Job 12` (`EXPIRED`), và nhận `404` khi mở JD Công ty `1` (`1`, `11`, `13`, `14`).

---

## Part 2: English Summary, Verification & Host `/browser` Evidence

- **OpenAPI (`dev` profile)**: `/api/api-docs` **`125` paths / `144` operations** + `/api/api-docs/public-jobs` **`4` paths / `4` operations**.
- **Final Gate 1 & Backend/Frontend Metrics**:
  - `.\check.ps1`: **`26/26 PASS`** (`22m19s`); `./check.sh`: **`26/26 PASS`** (`17m48s`).
  - Maven (`spotless:check clean test-compile spotbugs:check test`): **`2,001/2,001` PASS**, SpotBugs **`0/0`**, Spotless **`797/797`**, SQLFluff `0`.
  - Real LSP (`redhat.java` + `vmware.vscode-spring-boot`): **`0/0`** across `45` Java files, `0` Eclipse debris.
  - Frontend Vitest `3x`: **`92/92` files, `1,082/1,082` tests x3, `0 act()`**; CSS `dist/assets/index-*.css` **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9`** (`0 B` new CSS, `<= 31,744 B`); Entry JS `dist/assets/index-*.js` **`91,378 B` Node / `91,210 B` GNU** (`<= 105,000 B`); Contrast **`149/149`**; ESLint/tsc/Prettier `0`.
  - Fresh Docker Compose E2E: **`47/47` suites PASS (`463` cases, `4,328` assertions)**, `mock/data.json` `0` diff.
  - Final Gate 2 (`Reviewer` + `Challenger`): **PASS (`0 defects`)**.
  - M3-Docs: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` exit `0`).
- **Host `/browser` Verification (`HOST-VERIFIED PASS`, `http://127.0.0.1:3000`, `0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)**:
  - **Batch 1 (`65046f22`)**: Auth redirect & `candidate1` RBAC guard; `hr2` `HrHomePage` `"Quản lý JD"` + `"JD"` nav active vs `"Tuyển dụng"` active on `/hr/jobs/2/applications`; Direction A (`144` `.rj-*`, `0` emoji, full diacritics); `7` status filter tabs; `REJECTED` reason banner & resubmit (`-> PENDING`); 2-step wizard `INTERNSHIP` fields (`preferredBatch`, `durationWeeks`), `(VNĐ)` unit, validation blocking past deadline / `salaryMin > salaryMax` / `0` mandatory skills, `DRAFT` create & edit (`75/100` slider) -> `PENDING` read-only (`16/16` locked); `Job 2` (`APPROVED`) & `Job 12` (`EXPIRED`) atomic `PUT` -> `PENDING` (`0` `409`/`400`); `"Đóng JD"` modal `Escape` focus restore + confirm close (`CLOSED`); anti-IDOR `hr2` `/hr/jobs/11/edit -> 404` (`0` Company `1` leak).
  - **Batch 2 (`3a6e9cd5`)**: `/hr/jobs` **`16/16` viewport matrix** + **`4/4` mobile `"Đóng JD"` dialog** (`withinVp=true`, `Escape` focus restore); `/hr/jobs/new` Step 1 `INTERNSHIP` **`16/16`** + Step 2 Skill Slider **`10/10`** (`0` overflow/overlap); regression (`/hr/interns`, `/hr/board`, `/hr/recruitment`, `/jobs`); Swagger UI `/api/docs` showing all `8` `DN-02` endpoints (`/api/api-docs` = `125` paths / `144` ops, `/api/api-docs/public-jobs` = `4/4`).
