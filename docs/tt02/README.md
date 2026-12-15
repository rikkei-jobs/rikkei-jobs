# T023A49 — TT-02: Nhu cầu thực tập doanh nghiệp, ghép ứng viên vào đợt IOC / Enterprise Internship Demands & IOC Placement Tracking

- **Task / PR**: `T023A49` (`TT-02`, `` `[11/11]` `` `PR #39`)
- **Branch**: `feature/t023a49-thuc-tap-ioc` (merged with `origin/develop` `f6ef1a6`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V69__internship_placements.sql` (`28` prod), `V70__dev_internship_placement_seed.sql` (`52` dev)
- **Status**: Backend M1 + Final Gate 1 **PASS** (`160` classes / `1,939/1,939` tests, `18m27s`, Spotless `760/760`, `-Xlint:all -Werror` `597` main + `163` test `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Hibernate `O(1)` `<= 5` demands / `<= 6` interns across `>= 22` rows, Real `redhat.java` JDT.LS `1.59.0` `0/0` & `vmware.vscode-spring-boot` `2.5.0` `0/0`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`86/86` files / `1,047/1,047` tests x3 `0 act()`, `31.35s / 30.65s / 30.31s`, CSS `dist/assets/index-*.css` `31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `90,913 B` Node / `90,746 B` GNU `<= 105,000 B`, `149/149` contrast, ESLint/tsc/Prettier `0`) | E2E M3-E2E + Final Gate 1 **PASS** (`44/44` suites, `443` cases, `4,016` asserts, `75.54s`) | Final Gate 1 (`.\check.ps1` `26/26` `27m34s`, `./check.sh` `26/26` `27m25s`) & Final Gate 2 (`2e275196`, `389f4d78` `0` defects) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (2 Batches: ed0811e0, d836d0b1)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Architecture (`TT-02`), Schema `V69` & Rule 13/14 Contracts

`TT-02` (`T023A49`) connects enterprise internship demands (`jobs.type = 'INTERNSHIP'`), `STAFF` IOC batch placement (`POST /pm/batches/{batchId}/members`), and `HR` intern progress tracking (`TT-01` `internships` & `internship_tasks`) while enforcing Modular Monolith boundaries (Rule 14) and transaction-safe external calls (Rule 13):

1. **Schema Evolution (`V69__internship_placements.sql`, 28th Prod Migration)**:
   - Extends `jobs` (`company` module) with `type VARCHAR(30) NOT NULL DEFAULT 'RECRUITMENT'` (`chk_jobs_type CHECK (type IN ('RECRUITMENT', 'INTERNSHIP'))`), `preferred_batch VARCHAR(255)`, `duration_weeks INTEGER` (`chk_jobs_duration_weeks CHECK (duration_weeks IS NULL OR duration_weeks > 0)`), and index `idx_jobs_type_status (type, status, created_at DESC, id DESC)`.
   - Creates `internship_placements` (`internship` module) with `(id, job_id, user_id, application_id, batch_id, status, placed_by, placed_at)`, `chk_internship_placements_status CHECK (status IN ('PLACED', 'CANCELLED'))`, lookup indexes `idx_internship_placements_{job,user,batch}_status`, and partial unique indexes `uq_internship_placements_active_application (application_id) WHERE status = 'PLACED'` and `uq_internship_placements_active_user_batch (user_id, batch_id) WHERE status = 'PLACED'`.
   - Carries **zero cross-module physical foreign keys** (`job_id`, `user_id`, `application_id`, `placed_by` are plain `BIGINT` scalars).
2. **Rule 14 Cross-Module Service Contracts**:
   - `internship` consumes `JobQueryService` (`findApprovedInternshipJobs`, `findJobForInternship`, `findInternshipJobsByIds`, `findJobIdsByCompanyId` returning `InternshipJobSummaryDto`), `RecruitmentPublicService` (`findHiredApplicationsByJobIds`, `findHiredApplicationId` returning `HiredApplicationDto`), and `IdentityPublicService` (`findLmsUserIdByUserId`, `getUsersByIds`).
   - `recruitment` (`ApplicationRepository`) contains zero references or JPQL joins against `InternshipPlacement` or `internship_placements`.
3. **Rule 13 Non-Transactional PM Sync & Concurrency (`InternshipPlacementServiceImpl` + `InternshipPlacementTxService`)**:
   - `createPlacement` runs with `@Transactional(propagation = Propagation.NOT_SUPPORTED)`:
     1. Validates inputs (`jobId > 0`, `userId > 0`, `batchId` trimmed `<= 255` without `/`, `\`, `..`, or `.` -> `400 VALIDATION_ERROR`).
     2. Calls `InternshipPlacementTxService#preparePlacement` (`@Transactional(readOnly = true)`): verifies `INTERNSHIP` + `APPROVED` JD (`404` missing, `409 PLACEMENT_NOT_ELIGIBLE` if not eligible), verifies `HIRED` application for `(jobId, userId)` (`409 PLACEMENT_NOT_ELIGIBLE` if absent), checks active placement uniqueness (`409 ALREADY_PLACED`), and resolves non-blank `lmsUserId` (`400 VALIDATION_ERROR`).
     3. Acquires a striped in-JVM lock (`ReentrantLock[256]`) keyed by `applicationId` outside any DB transaction and re-verifies `ensureNotAlreadyPlaced`.
     4. Invokes `ExternalApiClient#postPmBatchMember(batchId, lmsUserId)` (`POST /pm/batches/{batchId}/members`, `UriComponentsBuilder...buildAndExpand(...).encode().toUriString()`, `0` retries, bounded timeout, mapping upstream `401` `InvalidServiceKeyException` to `503 EXTERNAL_UNAVAILABLE` so `STAFF` sessions are never invalidated). On any error (`503` / `404` / `409` / `400`), step 5 is skipped and **zero DB rows are persisted**.
     5. Commits via `InternshipPlacementTxService#commitPlacement` (`@Transactional(rollbackFor = Exception.class)` + `saveAndFlush`), translating `DataIntegrityViolationException` to `409 ALREADY_PLACED`.
   - `cancelPlacement` locks via `findByIdForUpdate`, returns `404 NOT_FOUND` if missing, `409 PLACEMENT_ALREADY_CANCELLED` if already `CANCELLED`, or transitions `PLACED -> CANCELLED`.
4. **`O(1)` Constant-Query Endpoints (`<= 5` & `<= 6` Statements)**:
   - `GET /api/v1/staff/internship-demands` (`STAFF`) executes `<= 4` batch queries (`findApprovedInternshipJobs`, `findHiredApplicationsByJobIds`, `findAllByJobIdInAndStatusOrderByPlacedAtDescIdDesc`, `getUsersByIds`) and computes `hiredWaitingPlacement` and `activePlacements` in memory (verified `<= 5` prepared statements via Hibernate `Statistics`).
   - `GET /api/v1/companies/me/interns` (`HR`, strictly `principal.getCompanyId()`) executes `<= 5` batch queries (`findJobIdsByCompanyId`, `findAllByJobIdInAndStatusOrderByPlacedAtDescIdDesc`, `findInternshipJobsByIds`, `getUsersByIds`, `internshipRepository.findAllByUserIdInAndBatchIdIn` with `@EntityGraph(attributePaths = "tasks")`), computing `acceptedTaskCount`, `progressScore` (`HALF_UP`, scale `2`, `null` when `0` accepted scored tasks), and `finalScore` (verified `<= 6` prepared statements across `>= 22` interns via Hibernate `Statistics`).

### 1.2. How to Run (Docker + Local) & `V70` Sample Data (Zero Passwords in Docs)

Start the full 5-service Docker Compose stack cleanly with `.env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Standalone local workflow (after starting `docker compose up -d postgres mailpit` and `mock` on port `9000`):

```powershell
cd backend; .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
cd frontend; npm run dev
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (never record plaintext passwords or secrets in docs):

- **`V70__dev_internship_placement_seed.sql`** (`52` dev migrations combined):
  - **`jobs` (`company_id = 1`, `Công ty Cổ phần Công nghệ Nam Phương`)**:
    - `job 13`: `'Thực tập sinh Java Backend'`, `type = 'INTERNSHIP'`, `status = 'APPROVED'`, `preferred_batch = 'IOC-JB-2026-12'`, `duration_weeks = 12`.
    - `job 14`: `'Thực tập sinh Backend IOC (Đợt 09/2026)'`, `type = 'INTERNSHIP'`, `status = 'APPROVED'`, `preferred_batch = 'IOC-JB-2026-09'`, `duration_weeks = 12`.
  - **`applications` (`candidate3`, `user_id = 3`, `lms-sv-003`)**:
    - `application 8`: `job_id = 13`, `status = 'HIRED'` (waiting for IOC placement in `IOC-JB-2026-12`).
    - `application 9`: `job_id = 14`, `status = 'HIRED'` (already `PLACED` via `internship_placement 1`).
  - **`internship_placements` (`id = 1`)**: `job_id = 14`, `user_id = 3`, `application_id = 9`, `batch_id = 'IOC-JB-2026-09'`, `status = 'PLACED'`, `placed_by = 7` (`staff1`).
  - **Preserved Invariants**: `candidate1` = `7` apps, `candidate2` = `0` apps, `application_cv_snapshots` = `7`, `internships` = `1`, `internship_tasks` = `0`, `users` = `9`, `hr1` retains `must_change_password = TRUE` (`403 MUST_CHANGE_PASSWORD` until password change), and `hr2` (`company_id = 2`) retains `[2, 8, 12]` jobs and `0` interns (`[]`).

### 1.3. OpenAPI Contract (`115` Paths / `133` Operations + `4/4` Public Jobs)

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`115` paths / `133` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`119` paths / `137` operations combined), adding `+4` paths and `+4` operations for `TT-02`:

| Method & Endpoint | Role | Success | Key Error Codes |
|---|---|---|---|
| `GET /api/v1/staff/internship-demands` | `STAFF` | `200` (`List<InternshipDemandResponse>`) | `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `500` |
| `POST /api/v1/staff/internship-placements` | `STAFF` | `201` (`InternshipPlacementResponse`) | `400 VALIDATION_ERROR`, `401`, `403`, `404 NOT_FOUND`, `409 PLACEMENT_NOT_ELIGIBLE` / `ALREADY_PLACED`, `503 EXTERNAL_UNAVAILABLE` |
| `POST /api/v1/staff/internship-placements/{id}/cancel` | `STAFF` | `200` (`InternshipPlacementResponse`) | `401`, `403`, `404 NOT_FOUND`, `409 PLACEMENT_ALREADY_CANCELLED` |
| `GET /api/v1/companies/me/interns` | `HR` (registered before `/api/v1/companies/{id}`) | `200` (`List<CompanyInternResponse>`) | `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `404 NOT_FOUND` |

### 1.4. Frontend Direction A (`38` Routes) & CSS Budget (`31,738 B <= 31,744 B`)

- **Merge Resolution & CSS Budget**: Resolved all 6 frontend `UU` conflicts against `origin/develop` (`f6ef1a6`), deleted legacy `frontend/src/features/internship/styles/internshipPlacement.css` (`6,546 B` raw), and exported `CompanyInternsPage`, `StaffInternshipPlacementsPage`, and `internshipPlacementApi` cleanly through `frontend/src/features/internship/index.ts`. Production CSS remains at **`31,738 B` Node `zlib -9`** / **`31,601 B` GNU `gzip -9`** (`<= 31,744 B`), with **`149/149`** contrast pairs passing.
- **`StaffInternshipPlacementsPage` (`/staff/internship-placements`, `STAFF` only)**: Uses `.rj-split-console.rj-split-50-50`, `.rj-docked-panel`, interactive `.rj-surface-card` demand items, `<Select />` candidate picker fetching all pages of `HIRED` applications (`listStaffApplications` `size: 100` across `1..totalPages`, filtering `!placedApplicationIds.has(app.id)`), `input.rj-input` `batchId` pre-filled from `preferredBatch`, inline `.rj-alert-success`/`.rj-alert-danger` feedback keeping inputs intact on `409`/`503`, and an accessible portaled `.rj-dialog` confirmation modal (`dialogFocusUtils` + `useScrollLock`) for `"Hủy ghép"`.
- **`CompanyInternsPage` (`/hr/interns`, `HR` only)**: Uses `RoleHomeLayout`, `.rj-cmd-header`, `.rj-docked-panel`, `<ListSkeleton />`, `<ErrorState onRetry />`, `<EmptyState icon="graduation-cap" />`, `formatDisplayDate`, and an 8-column `.rj-data-table` (`Thực tập sinh`, `Vị trí`, `Đợt IOC`, `Mentor`, `Task nghiệm thu`, `Điểm tạm`, `Điểm cuối kỳ`, `Ngày ghép`).
- **`PROTECTED_ROUTE_POLICIES`**: Expands from `36` (`UT-04`) to **`38` protected routes** (`hrInterns` `/hr/interns` and `staffInternshipPlacements` `/staff/internship-placements` in `routePolicies.ts` and `roleMenuConfig.ts`).

---

## Part 2: Tiếng Việt

### 2.1. Kiến trúc `TT-02`, Lược đồ `V69` & Ranh giới Rule 13/14

`TT-02` (`T023A49`) kết nối nhu cầu thực tập doanh nghiệp (`jobs.type = 'INTERNSHIP'`), luồng cán bộ ghép ứng viên `HIRED` vào đợt IOC (`POST /pm/batches/{batchId}/members`), và màn hình `HR` theo dõi thực tập sinh (`TT-01` `internships` & `internship_tasks`), tuân thủ chặt chẽ Modular Monolith (Rule 14) và tách HTTP khỏi giao dịch DB (Rule 13):

1. **Lược đồ CSDL (`V69__internship_placements.sql`, migration production thứ `28`)**:
   - Mở rộng bảng `jobs` (`company`): thêm `type VARCHAR(30) NOT NULL DEFAULT 'RECRUITMENT'` (`chk_jobs_type CHECK (type IN ('RECRUITMENT', 'INTERNSHIP'))`), `preferred_batch VARCHAR(255)`, `duration_weeks INTEGER` (`chk_jobs_duration_weeks`) và chỉ mục `idx_jobs_type_status`.
   - Tạo bảng `internship_placements` (`internship`): gồm `(id, job_id, user_id, application_id, batch_id, status, placed_by, placed_at)`, ràng buộc `chk_internship_placements_status` (`PLACED`, `CANCELLED`), các chỉ mục tra cứu và 2 chỉ mục duy nhất bán phần `uq_internship_placements_active_application`, `uq_internship_placements_active_user_batch` (`WHERE status = 'PLACED'`), hoàn toàn **không có khóa ngoại vật lý chéo module**.
2. **Hợp đồng Liên module (Rule 14) & An toàn Giao dịch PM (Rule 13)**:
   - `internship` giao tiếp qua `JobQueryService` (`InternshipJobSummaryDto`), `RecruitmentPublicService` (`HiredApplicationDto`) và `IdentityPublicService`; `ApplicationRepository` không tham chiếu `InternshipPlacement`.
   - `InternshipPlacementServiceImpl#createPlacement` chạy với `@Transactional(propagation = Propagation.NOT_SUPPORTED)`: kiểm tra điều kiện trong `InternshipPlacementTxService#preparePlacement` (`409 PLACEMENT_NOT_ELIGIBLE` nếu JD không phải `INTERNSHIP`/`APPROVED` hoặc ứng viên chưa có đơn `HIRED`; `409 ALREADY_PLACED` nếu đã ghép; `400` nếu thiếu `lmsUserId`), khóa `ReentrantLock[256]` theo `applicationId` ngoài transaction DB, gọi `ExternalApiClient#postPmBatchMember` (không retry, encode URI an toàn, ánh xạ `401` mock thành `503 EXTERNAL_UNAVAILABLE` để không làm văng phiên `STAFF`), và chỉ gọi `commitPlacement` khi PM thành công (`0` bản ghi lưu nếu PM lỗi).
3. **Truy vấn Hằng số `O(1)`**:
   - `GET /api/v1/staff/internship-demands` (`<= 4` truy vấn chuẩn, Hibernate `Statistics <= 5` câu).
   - `GET /api/v1/companies/me/interns` (`<= 5` truy vấn chuẩn với `@EntityGraph(attributePaths = "tasks")`, cô lập hoàn toàn theo `principal.getCompanyId()`, Hibernate `Statistics <= 6` câu kể cả khi có `>= 22` thực tập sinh).

### 2.2. Cách chạy & Dữ liệu Mẫu `V70` (Không chứa Mật khẩu)

Khởi động stack Docker Compose bằng `.env.example` hoặc chạy cục bộ theo lệnh tại mục 1.2. Tài khoản mẫu tra cứu tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu vào tài liệu).

- **`V70__dev_internship_placement_seed.sql`** (`52` migration dev):
  - Thêm `job 13` (`Thực tập sinh Java Backend`, `IOC-JB-2026-12`, `12` tuần) và `job 14` (`Thực tập sinh Backend IOC (Đợt 09/2026)`, `IOC-JB-2026-09`, `12` tuần) cho `company_id = 1`.
  - Thêm `application 8` (`job_id = 13`, `HIRED`, chờ ghép) và `application 9` (`job_id = 14`, `HIRED`, đã ghép) cho `candidate3` (`user_id = 3`, `lms-sv-003`), cùng `internship_placements` `id = 1` (`batch_id = 'IOC-JB-2026-09'`, `PLACED`, `placed_by = 7`).
  - Bảo toàn nguyên vẹn `candidate1 = 7` đơn, `candidate2 = 0` đơn, `application_cv_snapshots = 7`, `internships = 1`, `internship_tasks = 0`, `users = 9`, `hr1` giữ `must_change_password = TRUE`, và `hr2` (`company_id = 2`) giữ `[2, 8, 12]` JD cùng `0` thực tập sinh (`[]`).

### 2.3. Giao diện Direction A, OpenAPI & Trạng thái Kiểm chứng

- **OpenAPI (`dev` only)**: **`115` paths / `133` operations** trên `/api/api-docs` + **`4` paths / `4` operations** trên `/api/api-docs/public-jobs` (`119/137` tổng cộng).
- **Direction A UI (`38` routes, CSS `31,738 B <= 31,744 B`)**: Xóa `internshipPlacement.css`, tái sử dụng 100% `.rj-*`, `<Select />`, `<EmptyState />`, `<ErrorState />` (khi tải trang), `.rj-alert-danger`/`.rj-alert-success` nội tuyến khi gửi biểu mẫu, tải toàn bộ trang ứng viên `HIRED` (`size: 100`) lọc theo `applicationId`, hộp thoại `.rj-dialog` qua `createPortal` (`dialogFocusUtils` + `useScrollLock`), giữ Production CSS `dist/assets/index-*.css` ở **`31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9`** và `149/149` cặp tương phản.
- **Trạng thái kiểm chứng hiện tại**: Backend M1 + Final Gate 1 **PASS** (`160` classes / `1,939/1,939` tests, `18m27s`, Spotless `760/760`, `-Xlint:all -Werror` `597` main + `163` test `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Hibernate `O(1)` `<= 5`/`<= 6`, Real `redhat.java` JDT.LS `1.59.0` `0/0` & `vmware.vscode-spring-boot` `2.5.0` `0/0`); Frontend Direction A M2 + Final Gate 1 **PASS** (`86/86` files / `1,047/1,047` tests x3 `0 act()`, `31.35s / 30.65s / 30.31s`, CSS `31,738 B` / `31,601 B`, Entry JS `90,913 B` / `90,746 B`, Contrast `149/149`, ESLint/tsc/Prettier `0`); Docker E2E (`:00`) **PASS** (`44/44` suites, `443` cases, `4,016` asserts, `75.54s`; gồm `test_internship_placements.test.mjs` `TC-T1-TT02-01..07` `7/7` `108` asserts, `test_openapi_docs.test.mjs` `6/6` `212` asserts `115/133` + `4/4`, `mock/data.json` sạch); Final Gate 1 (`.\check.ps1` `26/26` `27m34s`, `./check.sh` `26/26` `27m25s`); Final Gate 2 Reviewer (`2e275196`) & Challenger (`389f4d78`) **PASS (`0 defects`)**; M3-Docs **PASS**; và Antigravity built-in `/browser` **`HOST-VERIFIED PASS (2 Batches: ed0811e0, d836d0b1)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; chi tiết tại [VERIFICATION.md](VERIFICATION.md)).
