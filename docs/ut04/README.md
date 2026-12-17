# T023784 — UT-04: Bảng tuyển dụng cho doanh nghiệp và cán bộ / Recruitment Kanban Board for HR & Staff

- **Task / PR**: `T023784` (`UT-04`, `` `[10/11]` `` `PR #38`)
- **Branch**: `feature/UT-04-kanban-board` (merged with `origin/develop` `3ea32f8`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V67__applications_job_status_index.sql` (`27` prod), `V68__dev_kanban_board_seed.sql` (`50` dev)
- **Status**: Backend M1 + Final Gate 1 **PASS** (`157` classes / `1,907/1,907` tests, `17:38 min`, Spotless `742`, `-Xlint:all -Werror` `582` main + `160` test `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Hibernate Statistics `O(1)` `N=1 == N=5` / `<= 5` no-skills / `8` with-skills, Real JDT.LS `1.59.0` `14/0/0` & SpringBoot.LS `2.5.0` `14/0/0`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`84` files / `1,030/1,030` tests x3 `0 act()`, CSS `dist/assets/index-*.css` `31,738 B` Node zlib / `31,601 B` GNU gzip-9 `<= 31,744 B`, Entry JS `dist/assets/index-*.js` `90,722 B` Node / `90,571 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint/tsc/Prettier `0`) | E2E M3-E2E + Final Gate 1 **PASS** (`43/43` suites, `436` cases, `3,901` asserts, `77.33s`) | Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`) & Final Gate 2 (`5318696a`, `9884c0c6` `0` defects) **PASS** | **`HOST-VERIFIED PASS (3 Batches: eb3be882, b28de390, e6181fa2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Recruitment Kanban Architecture (`UT-04`), Index `V67` & Rule 14 O(1) Query Design

`UT-04` (`T023784`) adds a 6-column Kanban recruitment board for `HR` and read-only oversight for `STAFF` on top of `UT-01`, `UT-02`, `UT-06`, and `UT-07`, obeying Modular Monolith boundaries (Rule 14) and O(1) persistence performance (Rule 13):

1. **Composite Index (`V67__applications_job_status_index.sql`)**:
   - Production migration #27 creates idempotent composite index `idx_applications_job_status ON applications (job_id, status, created_at DESC)` to accelerate board grouping and newest-first card ordering per Job Description (`job_id`).
2. **O(1) Board Query & Rule 14 Cross-Module Hydration (`RecruitmentBoardServiceImpl`)**:
   - **`GET /api/v1/jobs/{id}/board`** (`RecruitmentBoardController`, `@PreAuthorize("hasAnyRole('HR', 'STAFF')")`):
     - Resolves JD metadata via `JobVerificationClient#getJobSummary(jobId)` (`404 NOT_FOUND` if missing) and enforces `OwnershipGuard.requireCompanyAccess(principal, job.companyId(), "Không tìm thấy tin tuyển dụng")` (`404` byte-identical on cross-company HR IDOR; `readOnly = true` for `STAFF`).
     - Executes **1 intra-module native SQL query** (`ApplicationRepository#findBoardRowsByJobId(Long jobId, OffsetDateTime now)`) restricted strictly to `recruitment` tables (`applications`, `interview_rounds`, `interview_schedules`, `interview_slots` — zero cross-module SQL joins per Rule 14). Computes `nextInterviewAt` using `COALESCE` of the earliest `SCHEDULED` `UT-06` slot (`sl.start_at > :now`) falling back to earliest legacy pending `ir2.scheduled_at > :now`, using injectable `Clock`.
     - If `rows.isEmpty()`, immediately returns 6 empty columns (`[SUBMITTED, SCREENING, INTERVIEW, OFFER, HIRED, REJECTED]`, excluding `WITHDRAWN`), skipping user and skill lookups.
     - Otherwise, hydrates candidate names/emails in **1 batch call** (`IdentityPublicService#getUsersByIds(userIds)`), loads JD requirements via `JobVerificationClient#getJobRequiredSkills(jobId)`, skips `CandidatePublicService#getVerifiedSkillScoresByUserIds(userIds)` completely when `jobSkills.isEmpty()`, and calculates `matchScore` in memory via `MatchScoreCalculator`.
     - Verified with Hibernate `Statistics`: query count is **constant O(1)** regardless of card count `N` (`queryCount(N=1) == queryCount(N=5)`, `<= 5` statements when `jobSkills` is empty, `8` statements total with skills — zero N+1).
3. **1-Based Paginated Staff Selectors (`StaffCompanyController`)**:
   - `GET /api/v1/staff/companies?page=1&size=20` (`@PreAuthorize("hasRole('STAFF')")`, registered in `RoutePolicyRegistry` before parameterized `{id}` routes) returns `PageResponse<CompanyResponse>` ordered `name ASC, id ASC` via `CompanyServiceImpl#listCompaniesForStaff(page, size)` (preserving the single 7-param constructor and rejecting `page < 1` or `size > 100` with `400 VALIDATION_ERROR`).
   - `GET /api/v1/staff/companies/{id}/jobs?page=1&size=20` validates company existence via `CompanyService#getCompanyById` (`404 NOT_FOUND` if missing) and delegates to intra-module `JobQueryService#findJobsByCompanyId(id, page, size)` returning `PageResponse<HrJobSummaryDto>`.
4. **Reuse of `UT-02`, `UT-06` & `UT-07` Action Endpoints**:
   - Drag-and-drop calls `POST /api/v1/applications/{id}/transition` with `{ toStatus, note }` (`@NotBlank note` required by `TransitionApplicationRequest`; invalid jumps such as `SUBMITTED -> OFFER` return `409 INVALID_TRANSITION`; `STAFF` receives `403 FORBIDDEN`).
   - Drawer actions reuse `UT-02` round creation/scoring (`/api/v1/applications/{id}/rounds*`), `UT-06` slot proposal/reschedule (`/api/v1/rounds/{roundId}/slots`, `/reschedule`), and `UT-07` offer issuance/onboard confirmation (`/api/v1/applications/{id}/offer*`).

### 1.2. Run Locally & `V68` Sample Data (Zero Passwords in Docs)

Start a clean Docker Compose stack using `.env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (never store plaintext passwords or secrets in docs):

- **`V68__dev_kanban_board_seed.sql`** (`50` dev migrations total): runs `ANALYZE applications;` and `SELECT setval('applications_id_seq', COALESCE((SELECT MAX(id) FROM applications), 1));` without inserting extra rows, preserving the exact baseline of **`7` applications** (spanning all 6 Kanban columns across `V22`, `V24`, `V64`, `V66`) and **`candidate2 = 0` applications**.
- **Demo Accounts**:
  - `hr2` (`hr2@rikkeijobs.test`, Company 2): open `/hr/board`, select a JD, drag cards (`SUBMITTED -> SCREENING` persists across `F5`; `SUBMITTED -> OFFER` reverts and displays the backend rule alert), and click any card to open `BoardApplicationDrawer` for CV download, scheduling, round evaluation, or offer actions.
  - `staff1` (`staff1@rikkeijobs.test`): open `/staff/board`, select Company -> JD, and inspect the read-only Kanban board and drawer with drag controls and mutation buttons disabled.

### 1.3. OpenAPI Contract (`111` Paths / `129` Operations + `4/4` Public Jobs)

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`111` paths / `129` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`115` paths / `133` operations combined), adding `+2` new paths (`GET /api/v1/staff/companies` shares path with `POST /api/v1/staff/companies`) and `+3` operations:

| Method & Endpoint | Role | Success | Key Error Codes |
|---|---|---|---|
| `GET /api/v1/jobs/{id}/board` | `HR` (owning company) / `STAFF` (read-only) | `200` (`JobBoardResponse`) | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `404 NOT_FOUND` |
| `GET /api/v1/staff/companies?page=1&size=20` | `STAFF` | `200` (`PageResponse<CompanyResponse>`) | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD` |
| `GET /api/v1/staff/companies/{id}/jobs?page=1&size=20` | `STAFF` | `200` (`PageResponse<HrJobSummaryDto>`) | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `404 NOT_FOUND` |

### 1.4. Frontend Direction A, `@dnd-kit/core` `6.3.1` & CSS Budget (`31,738 B <= 31,744 B`)

- **6-Column Kanban Board (`RecruitmentBoardPage.tsx` & `kanbanUtils.ts`)**:
  - Uses pinned **`@dnd-kit/core` `6.3.1`** (`DndContext`, `PointerSensor` with `distance: 6`, `KeyboardSensor`, `DragOverlay`, `useDroppable`, `useDraggable`), lazy-loaded via `lazyRoute(...)` in `App.tsx` for `/hr/board` and `/staff/board` (`36` protected routes in `routePolicies.ts`).
  - Displays 6 columns (`Đã gửi`, `Sàng lọc`, `Phỏng vấn`, `Offer`, `Nhận việc`, `Không đạt`) with card counts (`kanban-count-<STATUS>`), `MatchScoreBadge`, `appliedAt`, `nextInterviewAt`, search by name/email, and minimum match-score filter.
  - Guards concurrent drags via `inFlightRef`, applies optimistic moves immediately via `applyOptimisticMove`, sends `{ toStatus, note: 'Chuyển trạng thái từ bảng Kanban' }`, and reverts to the prior board snapshot with an accessible `role="alert"` (`"Lỗi:"`) banner when the backend rejects a transition.
  - Disables dragging and mutation actions for `STAFF` (`readOnly = true`), with cascading Company -> JD `<Select>` selectors.
- **Right-Side Detail Drawer (`BoardApplicationDrawer.tsx`)**:
  - Portaled to `document.body` (`useScrollLock`, focus trap/restore, nested child modal `Escape`/backdrop guard via `hasOpenChildModalRef`).
  - Downloads CV snapshots using authenticated Bearer Blob (`recruitmentApi.downloadApplicationProcessCvSnapshot`), passes `canSendOffer={detail.canSendOffer}` directly to `InterviewRoundsSection`, mounts `ApplicationTimeline` (`showStepper={false}`), and embeds `AddInterviewRoundModal`, `UpdateRoundModal`, `ProposeSlotsModal`, `StatusTransitionModal`, and `SendOfferModal` so every action refreshes both Drawer detail and Kanban columns.
- **Direction A CSS & Bundle Budgets**:
  - Reuses shared `.rj-*` primitives (`components.css`) plus minimal `.rec-kanban-board` and `.rec-drawer-wide` rules in `recruitment.css`, keeping Production CSS `gzip -9` at **`31,738 B`** (Node `zlib`) / **`31,601 B`** (GNU `gzip -9`, `<= 31,744 B` ceiling), Entry JS at **`90,722 B`** Node / **`90,571 B`** GNU (`<= 105,000 B`), and `compute-contrast.mjs` at **`149/149`**.

---

## Part 2: Tiếng Việt

### 2.1. Kiến trúc Bảng Kanban `UT-04`, Chỉ mục `V67` & Truy vấn `O(1)` theo Rule 14

`UT-04` (`T023784`) bổ sung bảng Kanban 6 cột cho `HR` và chế độ giám sát chỉ đọc cho `STAFF`, kết nối liền mạch với `UT-02`, `UT-06` và `UT-07` theo đúng chuẩn Modular Monolith (Rule 14) và hiệu năng truy vấn `O(1)` (Rule 13):

1. **Chỉ mục tổng hợp (`V67__applications_job_status_index.sql`)**:
   - Migration production thứ `27` tạo chỉ mục `idx_applications_job_status ON applications (job_id, status, created_at DESC)` giúp tăng tốc gom nhóm và sắp xếp thẻ theo từng tin tuyển dụng (`job_id`).
2. **Truy vấn bảng `O(1)` & Nạp lô liên module (`RecruitmentBoardServiceImpl`)**:
   - **`GET /api/v1/jobs/{id}/board`** (`RecruitmentBoardController`, `@PreAuthorize("hasAnyRole('HR', 'STAFF')")`):
     - Lấy thông tin JD qua `JobVerificationClient#getJobSummary(jobId)` (`404` nếu không tồn tại) và kiểm tra quyền sở hữu doanh nghiệp bằng `OwnershipGuard.requireCompanyAccess` (`HR` khác công ty nhận `404` giống hệt ID thiếu; `STAFF` nhận `readOnly = true`).
     - Chạy **1 câu SQL native nội bộ module `recruitment`** (`ApplicationRepository#findBoardRowsByJobId(jobId, now)`) chỉ trên `applications`, `interview_rounds`, `interview_schedules`, `interview_slots` (tuyệt đối không `JOIN` chéo module theo Rule 14). Lấy `nextInterviewAt` theo `COALESCE` giữa lịch `SCHEDULED` gần nhất của `UT-06` (`sl.start_at > :now`) và lịch chờ cũ `ir2.scheduled_at > :now` (`PENDING`) dùng `Clock` tiêm được.
     - Nếu `rows.isEmpty()`, trả ngay 6 cột rỗng (`SUBMITTED`, `SCREENING`, `INTERVIEW`, `OFFER`, `HIRED`, `REJECTED`; loại `WITHDRAWN`), không tốn truy vấn người dùng hay kỹ năng.
     - Nếu có thẻ, nạp lô họ tên/email ứng viên trong **1 lần gọi** (`IdentityPublicService#getUsersByIds`), lấy kỹ năng yêu cầu của JD (`JobVerificationClient#getJobRequiredSkills`), bỏ qua truy vấn `CandidatePublicService#getVerifiedSkillScoresByUserIds` khi `jobSkills.isEmpty()`, và tính `matchScore` trên bộ nhớ qua `MatchScoreCalculator`.
     - Kiểm chứng bằng Hibernate `Statistics`: số câu SQL là hằng số **`O(1)`** không phụ thuộc số thẻ `N` (`queryCount(N=1) == queryCount(N=5)`, `<= 5` câu khi JD không có kỹ năng và `8` câu khi có kỹ năng — `0` N+1).
3. **API chọn Doanh nghiệp & JD phân trang 1-based cho Cán bộ (`StaffCompanyController`)**:
   - `GET /api/v1/staff/companies?page=1&size=20` (đặt trước route có tham số `{id}` trong `RoutePolicyRegistry`) trả về `PageResponse<CompanyResponse>` qua `CompanyServiceImpl#listCompaniesForStaff` (giữ nguyên constructor `7` tham số, chặn `page < 1` hoặc `size > 100` bằng `400 VALIDATION_ERROR`).
   - `GET /api/v1/staff/companies/{id}/jobs?page=1&size=20` kiểm tra doanh nghiệp qua `CompanyService#getCompanyById` (`404` nếu thiếu) và gọi `JobQueryService#findJobsByCompanyId(id, page, size)` trả về `PageResponse<HrJobSummaryDto>`.
4. **Tái sử dụng Endpoint Nghiệp vụ `UT-02`, `UT-06` & `UT-07`**:
   - Kéo thả thẻ gọi `POST /api/v1/applications/{id}/transition` kèm `{ toStatus, note }` (bắt buộc `note` khác rỗng; chuyển sai luật như `SUBMITTED -> OFFER` trả `409 INVALID_TRANSITION`; `STAFF` bị chặn `403 FORBIDDEN`).
   - Ngăn chi tiết bên phải gọi trực tiếp các API đặt lịch (`UT-06`), tạo/chấm vòng phỏng vấn (`UT-02`) và gửi Offer/xác nhận đi làm (`UT-07`).

### 2.2. Cách chạy & Dữ liệu Mẫu `V68` (Không chứa Mật khẩu)

Khởi động stack Docker Compose bằng `.env.example` theo lệnh tại mục 1.2. Tài khoản mẫu tra cứu tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu vào tài liệu).

- **`V68__dev_kanban_board_seed.sql`** (`50` migration dev): chỉ chạy `ANALYZE applications;` và `SELECT setval('applications_id_seq', COALESCE((SELECT MAX(id) FROM applications), 1));`, bảo toàn nguyên vẹn **`7` đơn ứng tuyển** phủ đủ 6 cột Kanban của `V22`/`V24`/`V64`/`V66` và **`candidate2 = 0` đơn**.
- **Tài khoản kiểm thử**: `hr2@rikkeijobs.test` (`/hr/board`: chọn JD, kéo thả thẻ, kiểm tra rollback lỗi luật và thao tác ngay trong `BoardApplicationDrawer`); `staff1@rikkeijobs.test` (`/staff/board`: chọn doanh nghiệp -> JD, xem bảng chỉ đọc).

### 2.3. Giao diện Direction A (`31,738 B` CSS), OpenAPI & Trạng thái Kiểm chứng

- **OpenAPI (`dev` only)**: **`111` paths / `129` operations** trên `/api/api-docs` + **`4` paths / `4` operations** trên `/api/api-docs/public-jobs` (`115/133` tổng cộng).
- **Direction A UI (`@dnd-kit/core` `6.3.1`)**: Tải lười `RecruitmentBoardPage` qua `lazyRoute` tại `/hr/board` và `/staff/board` (`36` protected routes trong `routePolicies.ts`), 6 cột tiếng Việt đầy đủ dấu, lọc theo tên/email & điểm matching, `inFlightRef` chống kéo trùng, `BoardApplicationDrawer` tải CV PDF bằng Bearer Blob (`downloadApplicationProcessCvSnapshot`), truyền thẳng `detail.canSendOffer`, `ApplicationTimeline` (`showStepper={false}`), bảo vệ phím `Escape` khi mở modal con lồng nhau (`hasOpenChildModalRef`), giữ Production CSS `gzip -9 = 31,738 B` Node `zlib` / `31,601 B` GNU `gzip -9` (`<= 31,744 B`), Entry JS `90,722 B` Node / `90,571 B` GNU (`<= 105,000 B`), Contrast `149/149`.
- **Trạng thái kiểm chứng hiện tại**: Backend M1 + Final Gate 1 **PASS** (`157` classes / `1,907/1,907` tests, `17:38 min`, Spotless `742`, `-Xlint:all -Werror` `582` main + `160` test `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Hibernate Statistics `O(1)`, Real JDT.LS `1.59.0` `14/0/0` & SpringBoot.LS `2.5.0` `14/0/0`); Frontend M2 + Final Gate 1 **PASS** (`84/84` files x3 `1,030/1,030` `0 act()`, CSS `dist/assets/index-*.css` `31,738 B` / `31,601 B`, Entry JS `dist/assets/index-*.js` `90,722 B` / `90,571 B`, Contrast `149/149`, ESLint/tsc/Prettier `0`); Docker E2E (`:00`) **PASS** (`43/43` suites, `436` cases, `3,901` asserts, `77.33s`; `test_recruitment_board.test.mjs` `6/6` `103` asserts, `test_openapi_docs.test.mjs` `6/6` `205` asserts `111`/`129` + `4/4`, `test_company_features.test.mjs` `27/27`, `test_company_scenarios.test.mjs` `6/6`, `mock/data.json` sạch); Final Gate 1 (`.\check.ps1` `26/26 PASS`, `./check.sh` `26/26 PASS`); Final Gate 2 Reviewer (`5318696a`) & Challenger (`9884c0c6`) **PASS (`0 defects`)**; M3-Docs **PASS**; và Antigravity built-in `/browser` **`HOST-VERIFIED PASS (3 Batches: eb3be882, b28de390, e6181fa2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; xem chi tiết tại [VERIFICATION.md](VERIFICATION.md)).
