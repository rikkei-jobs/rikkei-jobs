# PR Description — `[TT-02]` T023A49: Doanh nghiệp đặt nhu cầu thực tập, ghép ứng viên vào đợt IOC

**Proposed PR Title (copy verbatim)**:

```text
[TT-02] T023A49: Doanh nghiệp đặt nhu cầu thực tập, ghép ứng viên vào đợt IOC
```

- **Task Code**: `T023A49` (`TT-02` — `[Thực tập (IOC) · TT-02] Doanh nghiệp đặt nhu cầu thực tập, ghép ứng viên vào đợt IOC`)
- **PR**: `` `[11/11]` `` `PR #39` (`feature/t023a49-thuc-tap-ioc` -> `develop`, merged with `origin/develop` `f6ef1a6`, uncommitted)
- **Verification Status**: Backend M1 + Final Gate 1 **PASS** (`160` classes / `1,939/1,939` tests, `18m27s`, Spotless `760/760`, `-Xlint:all -Werror` `597` main + `163` test `0` warnings, SpotBugs `0/0`, Real `redhat.java` JDT.LS `1.59.0` `0/0` & `vmware.vscode-spring-boot` `2.5.0` `0/0`, SQLFluff `0`, Hibernate `O(1)` `<= 5`/`<= 6`, OpenAPI `115/133` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`86/86` files / `1,047/1,047` tests x3 `0 act()`, `31.35s / 30.65s / 30.31s`, CSS `dist/assets/index-*.css` `31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`, Entry JS `90,913 B` Node / `90,746 B` GNU `<= 105,000 B`, `149/149` contrast, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`44/44` suites, `443` cases, `4,016` asserts, `75.54s`) | Final Gate 1 (`.\check.ps1` `26/26` `27m34s`, `./check.sh` `26/26` `27m25s`) & Final Gate 2 (`2e275196`, `389f4d78` `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (2 Batches: ed0811e0, d836d0b1)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/tt02/README.md`](README.md) | **Verification Evidence**: [`docs/tt02/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/tt02/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: Vietnamese Summary / Tóm tắt PR (Tiếng Việt)

### 1.1. Tổng quan Nghiệp vụ, Kiến trúc & Hợp nhất `origin/develop`

- **Cơ sở dữ liệu (`V69` prod / `V70` dev)**:
  - Xóa 2 migration đụng số cũ (`V33`/`V34`), đánh số lại thành `V69__internship_placements.sql` (`28` prod: thêm `jobs.type`, `jobs.preferred_batch`, `jobs.duration_weeks`, `chk_jobs_type`, `chk_jobs_duration_weeks`, `idx_jobs_type_status` và bảng `internship_placements` kèm chỉ mục duy nhất bán phần `uq_internship_placements_active_application` / `uq_internship_placements_active_user_batch`, không có khóa ngoại vật lý chéo module) và `V70__dev_internship_placement_seed.sql` (`52` dev).
- **Ranh giới Rule 14, Tách Transaction PM (Rule 13) & Truy vấn `O(1)`**:
  - Gỡ bỏ truy vấn JPQL chéo module `countHiredApplicationsWaitingPlacement` khỏi `ApplicationRepository`; giao tiếp liên module thuần qua `JobQueryService` (`InternshipJobSummaryDto`), `RecruitmentPublicService` (`HiredApplicationDto`) và `IdentityPublicService`.
  - `InternshipPlacementServiceImpl#createPlacement` chạy `@Transactional(propagation = Propagation.NOT_SUPPORTED)` với khóa sọc `ReentrantLock[256]` theo `applicationId`, kiểm tra điều kiện `INTERNSHIP` + `APPROVED` + đơn `HIRED` (`409 PLACEMENT_NOT_ELIGIBLE` nếu không đạt, `409 ALREADY_PLACED` nếu trùng), gọi `ExternalApiClient#postPmBatchMember` (`POST /pm/batches/{batchId}/members`, `0` retry, `401 -> 503 EXTERNAL_UNAVAILABLE`) hoàn toàn ngoài DB transaction và chỉ lưu bảng `internship_placements` khi PM xác nhận thành công.
  - `GET /api/v1/staff/internship-demands` (`<= 5` câu SQL) và `GET /api/v1/companies/me/interns` (`<= 6` câu SQL với `@EntityGraph(attributePaths = "tasks")` trên `>= 22` thực tập sinh) bảo đảm độ phức tạp truy vấn `O(1)` và cô lập chặt theo `principal.getCompanyId()`.
- **OpenAPI (`115` Paths / `133` Ops + `4/4` Public Jobs)**:
  - Bổ sung `4` endpoint (`GET /api/v1/staff/internship-demands`, `POST /api/v1/staff/internship-placements`, `POST /api/v1/staff/internship-placements/{id}/cancel`, `GET /api/v1/companies/me/interns` đặt trước `/api/v1/companies/{id}`), nâng `/api/api-docs` (`dev` profile) từ `111/129` lên **`115` paths / `133` operations** (`+4/4` `public-jobs`).
- **Giao diện Direction A (`38` Protected Routes) & Ngân sách CSS (`31,738 B <= 31,744 B`)**:
  - Hợp nhất `6` xung đột frontend với `origin/develop` (khôi phục `BadgeStrip.tsx` và `SkillProfilePage.tsx` của `DG-03`, giữ đủ `UT-04/06/07`), xóa `internshipPlacement.css`, export qua `features/internship/index.ts`, giữ Production CSS ở **`31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9` (`<= 31,744 B`)** với **`149/149`** cặp tương phản.
  - `StaffInternshipPlacementsPage` (`/staff/internship-placements`) tải toàn bộ trang ứng viên `HIRED` (`size: 100`), lọc bỏ `applicationId` đã ghép, hiển thị `.rj-alert-danger`/`.rj-alert-success` nội tuyến giữ nguyên input khi lỗi `409`/`503`, và dùng modal `.rj-dialog` (`dialogFocusUtils` + `useScrollLock`) để hủy ghép. `CompanyInternsPage` (`/hr/interns`) hiển thị bảng 8 cột chuẩn Direction A.

### 1.2. Cách chạy (Docker + Local) & Dữ liệu mẫu `V70` (Không chứa Mật khẩu)

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Chạy cục bộ riêng lẻ (sau khi bật `docker compose up -d postgres mailpit` và `mock` cổng `9000`):

```powershell
cd backend; .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
cd frontend; npm run dev
```

- Tra cứu tài khoản và mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu văn bản thuần trong PR/tài liệu).
- **Dữ liệu mẫu `V70__dev_internship_placement_seed.sql`**:
  - `company_id = 1` (`Công ty Cổ phần Công nghệ Nam Phương`): `job 13` (`Thực tập sinh Java Backend`, `IOC-JB-2026-12`, `12` tuần) và `job 14` (`Thực tập sinh Backend IOC (Đợt 09/2026)`, `IOC-JB-2026-09`, `12` tuần).
  - `candidate3` (`user_id = 3`, `lms-sv-003`): `application 8` (`job_id = 13`, `HIRED`, chờ ghép) và `application 9` (`job_id = 14`, `HIRED`, đã ghép bởi `internship_placements` `id = 1` vào đợt `IOC-JB-2026-09`).
  - Bảo toàn nguyên vẹn `candidate1 = 7`, `candidate2 = 0`, `application_cv_snapshots = 7`, `internships = 1`, `internship_tasks = 0`, `users = 9`, `hr1` `must_change_password = TRUE`, `hr2` (`company_id = 2`) `[2, 8, 12]` và `0` thực tập sinh (`[]`).

---

## Part 2: English Summary, Acceptance Checklist & Evidence

### 2.1. LMS Acceptance Checklist (`TT-02_T023A49.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| Placing candidate without `HIRED` application -> `409 Conflict` | **PASS** — `InternshipPlacementTxService#preparePlacement` throws `409 PLACEMENT_NOT_ELIGIBLE`; verified in `InternshipPlacementServiceTest`, `InternshipPlacementControllerIntegrationTest`, and `test_internship_placements.test.mjs` |
| Successful placement -> mock `POST /pm/batches/{batchId}/members` receives exact `{ lmsUserId }` and `batchId` | **PASS** — `ExternalApiClient#postPmBatchMember` sends `{"lmsUserId":"lms-sv-003"}` with `X-Service-Key`; verified in `InternshipPlacementServiceTest`, `InternshipPlacementControllerIntegrationTest` (`201 Created`), `test_internship_placements.test.mjs`, and Host `/browser` Batch 1 (`ed0811e0`) |
| Mock disabled / failing -> error response, zero placement row saved | **PASS** — `@Transactional(propagation = Propagation.NOT_SUPPORTED)` calls PM outside DB TX; `500`/`401`/`404`/connection drop verified in `InternshipPlacementControllerIntegrationTest`, `test_internship_placements.test.mjs`, and Host `/browser` Batch 1 (`ed0811e0`: `IOC-NONEXISTENT-999 -> 404` inline `.rj-alert-danger`) leaving `internship_placements` unchanged |
| `hr1` / Company A sees only Company A interns; `hr2` / Company B sees only Company B (`[]`) | **PASS** — `CompanyInternshipController` scopes strictly by `principal.getCompanyId()`; verified in `InternshipPlacementControllerIntegrationTest`, `test_internship_placements.test.mjs` (`hr2 -> []`, Company 1 HR -> Company A interns + `TT-01` metrics), and Host `/browser` Batch 1 (`ed0811e0`: `hr2` `200 []` `<EmptyState>`, `hr1` `/change-password`) |
| PR to `develop` includes run guide, sample data, updated OpenAPI, screenshots / `/browser` | **PASS** — Run guide (`docs/tt02/README.md`), `V70` sample data, OpenAPI `115/133` + `4/4` (`OpenApiCoverageIntegrationTest`, `test_openapi_docs.test.mjs`, Swagger UI Batch 2 `d836d0b1`), Direction A UI (`31,738 B` CSS), Final Gate 1 (`26/26`), Final Gate 2 (`0 defects`), **`HOST-VERIFIED PASS (2 Batches: ed0811e0, d836d0b1)`** |

### 2.2. Verification Summary & Host `/browser` Evidence

- **Backend M1 + Final Gate 1**: **PASS** (`160` `*Test.java` classes, **`1,939/1,939` Maven tests PASS** in `18m27s`, Spotless `760/760`, `-Xlint:all -Werror` `597` main + `163` test `0` warnings, SpotBugs `0/0`, Real `redhat.java` JDT.LS `1.59.0` `0/0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` across `26` `TT-02` Java files with `0` Eclipse debris, SQLFluff `0` on `V69`, Hibernate `Statistics` `O(1)` `<= 5` demands / `<= 6` interns across `>= 22` rows, OpenAPI `115` paths / `133` ops + `4/4` `public-jobs`).
- **Frontend Direction A M2 + Final Gate 1**: **PASS** (`86/86` files / **`1,047/1,047` tests x3 `0 act()`** in `31.35s / 30.65s / 30.31s`, deleted `internshipPlacement.css`, CSS `dist/assets/index-*.css` `208,509 B` raw / **`31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`**, Entry JS `dist/assets/index-*.js` `307,315 B` raw / **`90,913 B` Node / `90,746 B` GNU `<= 105,000 B`**, `149/149` contrast pairs, ESLint `0` / `tsc 0` / Prettier `0`).
- **Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1, `:00`)**: **PASS** (**`44/44` suites, `443` cases, `4,016` assertions, `24,263` lines, `75.54s`**; `test_internship_placements.test.mjs` `TC-T1-TT02-01..07` `7/7` `108` asserts `5,698ms`; `test_openapi_docs.test.mjs` `6/6` `212` asserts `824ms` `115/133` + `4/4`; `mock/data.json` clean).
- **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2 (`5bc27a31`)**: **PASS** (`.\check.ps1` `26/26 PASS` `27m34s`, `./check.sh` `26/26 PASS` `27m25s`; Reviewer `2e275196` & Challenger `389f4d78` `0 defects`).
- **M3-Docs**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all exit `0`).
- **Host `/browser` Verification**: **`HOST-VERIFIED PASS (2 Batches: ed0811e0, d836d0b1)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`):
  - **Batch 1 (`ed0811e0`)**: Unauth `/staff/internship-placements` & `/hr/interns` -> `/login`; `staff1` Direction A (`1` `<main>`, `0` emoji, full Vietnamese), `job 14`/`job 13` & re-click `job 13` preserving candidate list, `IOC-NONEXISTENT-999 -> 404` inline `.rj-alert-danger` without hiding form, `IOC-JB-2026-12 -> 201` `.rj-alert-success` persisting across reload/re-login, `.rj-dialog` `Escape` restoring focus to `"Hủy ghép"`, confirm cancel `200` + focus `.rj-alert-success`; `hr2` `/hr/interns` `200 []` `<EmptyState>` (`0` Company 1 leakage); `hr1` -> `/change-password`.
  - **Batch 2 (`d836d0b1`)**: `staff1` & `hr2` **`16/16` responsive/non-overlap matrix** (`320..1920` + `640x450` at `200%` zoom, Light/Dark: `0` horizontal overflow, `0` overlap) + **`4/4` Mobile Cancel Dialog** (`320`/`375`, `withinVp=true`, `Escape`); cross-role regressions (`staff1` `/staff/board`, `/staff/profile-reviews`; `hr2` `/hr/board`, `/hr/applications/1`, `/hr/interviews`; `candidate1` `/candidate/skills` + `BadgeStrip`, `/candidate/offers`, `/candidate/learning`); Swagger UI `/api/docs` verified all `4` `TT-02` endpoints & `115/133` + `4/4`.
