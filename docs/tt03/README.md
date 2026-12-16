# T023AB8 — TT-03: Giao diện thực tập trong hồ sơ và cổng doanh nghiệp / Internship Detail in Candidate Profile, Public QR View & HR Portal

- **Task / PR**: `T023AB8` (`TT-03`, `PR #44`)
- **Branch**: `feature/t023ab8-tt-03` (merged with `origin/develop` `1d5ce85`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V72__dev_tt03_internship_detail_seed.sql` (`53` dev migrations; `0` new prod migrations, `V1..V70` immutable at `28` prod)
- **Status**: Backend M1 + Final Gate 1 **PASS** (`1,949/1,949` Maven Surefire tests, Spotless `767/767`, `-Xlint:all -Werror` `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` `1.59.0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` across `24` `TT-03` Java files with `0` Eclipse debris, OpenAPI `117/135` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`89/89` files / `1,062/1,062` Vitest x3 `0 act()` in `29.40s / 28.97s / 28.64s`, CSS `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `90,973 B` Node / `90,803 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`45/45` suites, `449` cases, `4,124` assertions, `79.61s`) | Final Gate 1 (`.\check.ps1` `26/26` `22m5s`, `./check.sh` `26/26` `16m47s`) & Final Gate 2 (`dc8d32da`, `4c15a6d9` -> `DEFECT-01` fixed `9013dfda` -> `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (3 Batches: 7bad1b91, 1141ba08, b74fb7c2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Architecture (`TT-03`), `V72` Dev Seed & Rule 13/14 Contracts

`TT-03` (`T023AB8`) surfaces verified IOC internship progress—accepted tasks, task average score, final score (or `"Đang thực tập"` when `finalScore == null`), ISO-week accepted-task bar chart, and submitted `DG-01` mentor comments—across the candidate profile, HR application review, public QR profile `/p/{token}`, and the HR company intern detail portal `/hr/interns/{userId}`:

1. **Database & Dev Seed (`V72__dev_tt03_internship_detail_seed.sql`, 53rd Dev Migration)**:
   - Reuses existing production tables `internships`, `internship_tasks` (`TT-01`), `internship_placements` (`TT-02`), and `evaluations` (`DG-01`) with zero schema changes (`V1..V70` remain untouched).
   - Seeds `candidate1` (`user_id = 1`, `lms-sv-001`, `internship_id = 1`, `IOC-JB-2026-09`, `final_score = 8.50`) with `3` accepted tasks matching `mock/data.json` timestamps (`'API đặt phòng và kiểm trùng lịch'` `9.00` on `2026-09-25T17:00:00+07:00`, `'Phân quyền quản trị phòng'` `8.00` on `2026-10-09T17:00:00+07:00`, `'Báo cáo tần suất sử dụng phòng'` `8.50` on `2026-10-23T17:00:00+07:00` — weekly counts `1`, `1`, `1` across weeks `21/09`, `05/10`, `19/10`, average `8.50`), alongside submitted `DG-01` evaluation (`evaluations.id = 1`).
   - Seeds `candidate3` (`user_id = 3`, `lms-sv-003`, already `PLACED` on Company 1 `job 14` via `V70`) with an in-progress internship (`id = 2`, `batch_id = 'IOC-JB-2026-09'`, `final_score = NULL`, `mentor_email = 'mentor-ioc@rikkei.edu.vn'`) and `3` accepted tasks across `2` weeks (`'Thiết kế schema thực tập IOC'` `8.50` on `2026-10-13T10:00:00+07:00`, `'Xây dựng API chi tiết thực tập'` `9.00` on `2026-10-15T16:30:00+07:00`, `'Viết kiểm thử tích hợp API'` `8.00` on `2026-10-21T14:00:00+07:00` — weekly counts `2`, `1` across weeks `12/10`, `19/10`, average `8.50`).
   - Preserves baseline invariants: `users = 9`, `evaluations = 3` (`candidate3`'s `DRAFT` evaluation in `V8` is never exposed in `mentorComments`), `candidate2` (`user_id = 2`) has `0` internships, `hr1` retains `must_change_password = TRUE`, and `hr2` (`company_id = 2`) has `0` interns.

2. **Rule 13 (`O(1)` Queries, `@EntityGraph`, `Clock`) & Rule 14 (Module Boundaries)**:
   - `InternshipPlacementService` remains an interface implemented by `InternshipPlacementServiceImpl`, consuming `JobQueryService#findInternshipJobsByIds`, `IdentityPublicService#getUsersByIds`, `IdentityPublicService#findLmsUserIdByUserId`, and `EvaluationPublicService#getSubmittedEvaluationsForProfile` (zero `JobRepository` or `EvaluationRepository` imports inside `internship`).
   - `InternshipRepository#findByIdAndUserId` and `findAllByUserIdInAndBatchIdIn` use `@EntityGraph(attributePaths = "tasks")`. `getCompanyInternDetail(companyId, userId)` executes `<= 6` SQL statements (`O(1)` independent of task/batch count).
   - `InternshipDetailAssembler` normalizes `acceptedAt` timestamps via injected `Clock` (`ZoneId.of("Asia/Ho_Chi_Minh")`), excludes tasks with `acceptedAt == null` from `weeklyAcceptedTasks`, buckets weeks by Monday (`TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)`), formats `weekLabel` as `dd/MM`, and matches only `SUBMITTED` `INTERNSHIP` evaluations from `DG-01` (preserving the 7-arg `ProfileEvaluationDto` constructor for backward compatibility, and passing full `allUserBatchIds` in `InternshipServiceImpl` verified post-`DEFECT-01`).

3. **Public Profile `/p/{token}` PII Sanitization (`HS-04`)**:
   - `PublicProfileResponse.InternshipItem` (and `CandidateInternshipView`) adds `id`, `batchId`, `mentorDisplay`, `finalScore`, `averageAcceptedScore`, `acceptedTaskCount`, `inProgress`, `weeklyAcceptedTasks`, `tasks`, and `mentorComments`.
   - `InternshipDetailAssembler#resolveSafeMentorDisplay` resolves mentor `fullName` when available or falls back to `"Mentor IOC"`, ensuring **zero `"email"` JSON keys and zero `@` email addresses** appear in `/api/v1/public/profiles/{publicToken}`.

### 1.2. OpenAPI Contract (`117` Paths / `135` Operations + `4/4` Public Jobs)

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`117` paths / `135` operations** on `/api/api-docs` (`+2` paths / `+2` operations for `TT-03`) plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`121` paths / `139` operations combined):

| Method & Endpoint | Role / Access | Success | Key Error Codes |
|---|---|---|---|
| `GET /api/v1/profiles/{userId}/internships/{id}` | `CANDIDATE` (owner even if private) or `HR` (only when `isProfilePublic(userId)` is true) | `200` (`InternshipDetailResponse`) | `400 VALIDATION_ERROR` (`userId <= 0` or `id <= 0`), `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `404 NOT_FOUND` |
| `GET /api/v1/companies/me/interns/{userId}` | `HR` only (registered in `RoutePolicyRegistry` strictly before `GET /api/v1/companies/{id}`; active `PLACED` batches for `principal.getCompanyId()` only) | `200` (`CompanyInternDetailResponse`) | `400 VALIDATION_ERROR` (`userId <= 0`), `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `404 NOT_FOUND` (`hr2` on Company 1 intern, `CANCELLED`-only, or missing `companyId`) |
| `GET /api/v1/public/profiles/{publicToken}` | Public (`HS-04`, `public-jobs` group) | `200` (`PublicProfileResponse` with sanitized `InternshipItem`) | `404 NOT_FOUND` |

### 1.3. Frontend Direction A (`39` Routes) & CSS Budget (`31,692 B <= 31,744 B`)

- **Routes & Navigation (`PROTECTED_ROUTE_POLICIES`: `39` protected routes)**:
  - Adds `/hr/interns/:userId` (`hrInternDetail`, `HR` only -> `CompanyInternDetailPage`) with prefix preloader in `App.tsx` and active sidebar highlight (`aria-current="page"`) in `SharedAppLayout.tsx`.
  - Candidate & HR entry points:
    - `/candidate/profile` (`CandidateProfilePage.tsx`): renders `<CandidateInternships useMe selfUserId={profile.userId} headingLevel={2} quietNotFound />` below `<CandidateWorkExperienceSection />`.
    - `/candidate/skills` (`CandidateSkillsPage.tsx` -> `SkillProfilePage.tsx` with `showInternships`): renders `<CandidateInternships ... headingLevel={2} quietNotFound />`.
    - `/candidate/internships` (`CandidateInternshipsPage.tsx`): renders `<CandidateInternships />` (`headingLevel={1}`).
    - `/hr/applications/:id` (`ApplicationDetailPage.tsx`): for HR (`canManage`), renders `<CandidateInternships userId={detail.candidateUserId} candidateName={candidateDisplayName} headingLevel={2} quietNotFound />` across application states (showing calm `"Ứng viên chưa công khai hồ sơ"` on `404` private).
    - `/hr/interns` (`CompanyInternsPage.tsx`): links intern `fullName` to `/hr/interns/${intern.userId}` and shows `"Đang thực tập"` badge when `intern.finalScore == null`.
    - `/hr/interns/:userId` (`CompanyInternDetailPage.tsx`): displays active `PLACED` batches, `"Đã xác thực từ lms-pm"` and `"Đang thực tập"` badges, `InternshipDetailContent` (metrics strip, `WeeklyTasksChart`, accepted tasks table, DG-01 mentor comments), and calm empty state when `internshipId == null`.
    - `/p/:publicToken` (`PublicProfilePage.tsx`): renders `"Thực tập IOC"` cards with `"Đã xác thực từ lms-pm"` badge, `finalScore` or `"Đang thực tập"`, sanitized `mentorDisplay`, and `"Xem danh sách task"` expandable `InternshipDetailContent`.
- **Components & CSS Budget**:
  - `InternshipDetailPanel.tsx`, `InternshipDetailContent`, and `WeeklyTasksChart.tsx` (responsive inline `<svg>` using `--rj-*` tokens) reuse Direction A `.rj-*` primitives with `internshipPlacement.css` kept deleted.
  - Production CSS (`dist/assets/index-*.css`, `207,789 B` raw) measures **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`), Entry JS (`dist/assets/index-*.js`, `307,526 B` raw) **`90,973 B` Node / `90,803 B` GNU** (`<= 105,000 B`), and **`149/149`** contrast pairs passing.

### 1.4. How to Run (Docker + Local) & Sample Accounts (Zero Secrets)

Start the full 5-service Docker Compose stack cleanly using `.env.example`:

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

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (never store plaintext passwords or secrets in docs):

- `candidate1@rikkeijobs.test` (`user_id = 1`, `lms-sv-001`): completed IOC batch `IOC-JB-2026-09` (`finalScore = 8.50`, `3` accepted tasks across `3` weeks, submitted `DG-01` mentor comment).
- `candidate2@rikkeijobs.test` (`user_id = 2`, `lms-sv-002`): `0` internships (empty state verification).
- `candidate3@rikkeijobs.test` (`user_id = 3`, `lms-sv-003`): `PLACED` in Company 1 `job 14` (`IOC-JB-2026-09`), in-progress (`finalScore = null` -> `"Đang thực tập"`), `3` accepted tasks across `2` weeks (`12/10`: `2`, `19/10`: `1`), `DRAFT` evaluation excluded from `mentorComments`.
- `hr1@rikkeijobs.test` (Company 1, `must_change_password = TRUE` until first password change) and `hr2@rikkeijobs.test` (Company 2, `0` interns -> `404 NOT_FOUND` on Company 1 intern detail `/api/v1/companies/me/interns/3`).

---

## Part 2: Tiếng Việt

### 2.1. Kiến trúc `TT-03`, Seed `V72` & Ranh giới Rule 13/14

`TT-03` (`T023AB8`) hiển thị chi tiết tiến độ thực tập IOC đã xác thực — danh sách task đã nghiệm thu, điểm trung bình task, điểm cuối kỳ (hoặc nhãn `"Đang thực tập"` khi chưa có điểm cuối kỳ), biểu đồ cột SVG số task nghiệm thu theo tuần và nhận xét mentor `DG-01` đã nộp — tại hồ sơ ứng viên, trang xem hồ sơ ứng tuyển của HR, trang công khai QR `/p/{token}` và cổng chi tiết thực tập sinh doanh nghiệp `/hr/interns/{userId}`:

1. **Cơ sở dữ liệu & Seed Dev (`V72__dev_tt03_internship_detail_seed.sql`, migration dev thứ `53`)**:
   - Tái sử dụng các bảng hiện có (`internships`, `internship_tasks`, `internship_placements`, `evaluations`), giữ nguyên `100%` `V1..V70` (`28` migration production).
   - Seed `3` task nghiệm thu cho `candidate1` (`user_id = 1`, `internship_id = 1`, `IOC-JB-2026-09`, `final_score = 8.50`) khớp chính xác dữ liệu `mock/data.json` (`21/09`: `1`, `05/10`: `1`, `19/10`: `1`, điểm trung bình `8.50`) kèm nhận xét mentor `SUBMITTED` (`evaluations.id = 1`).
   - Seed đợt thực tập đang diễn ra cho `candidate3` (`user_id = 3`, `lms-sv-003`, đã `PLACED` ở `job 14` công ty `1` từ `V70`): `id = 2`, `final_score = NULL` (`"Đang thực tập"`), `mentor_email = 'mentor-ioc@rikkei.edu.vn'` cùng `3` task nghiệm thu qua `2` tuần (`12/10`: `2`, `19/10`: `1`, điểm trung bình `8.50`).
   - Bảo toàn nguyên vẹn `users = 9`, `evaluations = 3` (phiếu `DRAFT` của `candidate3` bị loại khỏi `mentorComments`), `candidate2 = 0` thực tập, `hr1` giữ `must_change_password = TRUE` và `hr2` (`company_id = 2`) có `0` thực tập sinh.

2. **Rule 13 (`O(1)`, `@EntityGraph`, `Clock`), Rule 14 & Chống rò rỉ PII trên `/p/{token}`**:
   - `InternshipPlacementServiceImpl` dùng `JobQueryService`, `IdentityPublicService` và `EvaluationPublicService` (không import `JobRepository` hay `EvaluationRepository`); `getCompanyInternDetail` thực thi `<= 6` câu SQL (`O(1)` độc lập số lượng task/đợt).
   - `InternshipDetailAssembler` chuẩn hóa `acceptedAt` theo `Clock` múi giờ `Asia/Ho_Chi_Minh`, gom nhóm theo thứ Hai đầu tuần (`dd/MM`), chỉ ghép phiếu `INTERNSHIP` ở trạng thái `SUBMITTED` (truyền đầy đủ `allUserBatchIds` trong `InternshipServiceImpl` sau khắc phục `DEFECT-01`).
   - `PublicProfileResponse.InternshipItem` chuẩn hóa `mentorDisplay` (tên mentor hoặc `"Mentor IOC"`), tuyệt đối **không** xuất khóa `"email"` hay địa chỉ chứa `@` trên API công khai `/api/v1/public/profiles/{publicToken}`.

### 2.2. Hợp đồng OpenAPI & Giao diện Direction A (`39` Routes)

- **OpenAPI (`dev` only)**: `/api/api-docs` tăng từ `115/133` lên **`117` paths / `135` operations**; `/api/api-docs/public-jobs` giữ **`4` paths / `4` operations** (`121/139` tổng cộng):
  - `GET /api/v1/profiles/{userId}/internships/{id}` (`CANDIDATE` chính chủ kể cả khi hồ sơ riêng tư, hoặc `HR` khi hồ sơ công khai `is_public = true`; `400` khi ID `<= 0`; `404` khi khác ứng viên hoặc hồ sơ riêng tư).
  - `GET /api/v1/companies/me/interns/{userId}` (`HR` only, khai báo trong `RoutePolicyRegistry` trước `GET /api/v1/companies/{id}`; chỉ trả các đợt `PLACED` thuộc `companyId` của HR; `hr2` mở thực tập sinh Công ty 1 trả `404 NOT_FOUND`).
- **Direction A UI (`39` routes, CSS `31,692 B <= 31,744 B`)**:
  - Thêm trang `CompanyInternDetailPage` (`/hr/interns/:userId`), `InternshipDetailPanel`, `InternshipDetailContent` và biểu đồ SVG `WeeklyTasksChart` dùng hoàn toàn biến `--rj-*` và lớp `.rj-*` (giữ xóa `internshipPlacement.css`).
  - Hiển thị thẻ `"Thực tập IOC"` kèm nhãn `"Đã xác thực từ lms-pm"`, trạng thái `"Đang thực tập"` khi `finalScore == null`, và nút `"Xem danh sách task"` tại `/candidate/profile`, `/candidate/skills`, `/candidate/internships`, `/hr/applications/:id`, `/hr/interns`, `/hr/interns/:userId` và trang công khai `/p/:publicToken`.

### 2.3. Cách chạy, Dữ liệu mẫu & Trạng thái Kiểm chứng

Khởi động stack Docker Compose bằng `.env.example` hoặc chạy cục bộ theo lệnh ở mục 1.4; tra cứu mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile).

- **Trạng thái kiểm chứng hoàn tất (`ALL PASS`)**:
  - **Backend M1 + Final Gate 1**: **`1,949/1,949` Maven Surefire tests PASS**, Spotless `767/767`, `-Xlint:all -Werror` `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` `1.59.0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` trên `24` tệp Java `TT-03` (`0` rác Eclipse), OpenAPI `117/135` + `4/4`.
  - **Frontend Direction A M2 + Final Gate 1**: **`89/89` tệp / `1,062/1,062` Vitest tests x3 `0 act()`** (`29.40s / 28.97s / 28.64s`), Production CSS `dist/assets/index-*.css` **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`**, Entry JS **`90,973 B` Node / `90,803 B` GNU `<= 105,000 B`**, `compute-contrast.mjs` **`149/149`**, ESLint/tsc/Prettier `0`.
  - **Docker E2E + Final Gate 1 (`.\check.ps1`, `./check.sh`)**: **`45/45` suites, `449` cases, `4,124` assertions, `79.61s`** (`mock/data.json` sạch, `docker compose down -v` còn `0/0/0` `rikkei*`); `.\check.ps1` **`26/26 PASS` (`22m5s`)** và `./check.sh` **`26/26 PASS` (`16m47s`)**.
  - **Final Gate 2 (`Reviewer` `dc8d32da` & `Challenger` `4c15a6d9` -> `DEFECT-01` fixed `9013dfda`)**: **PASS (`0 defects`)**.
  - **M3-Docs**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` đều exit `0`).
  - **Host `/browser`**: **`HOST-VERIFIED PASS (3 Batches: 7bad1b91, 1141ba08, b74fb7c2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; chi tiết tại [VERIFICATION.md](VERIFICATION.md)).
