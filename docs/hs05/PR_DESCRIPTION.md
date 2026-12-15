# PR Description — `[HS-05]` Consent-based profile publication and staff review

**Proposed PR Title (copy verbatim)**:

```text
[HS-05] T022E95: add consent-based profile publication and staff review
```

- **Task Code**: `T022E95` (`HS-05` — Công khai hồ sơ có đồng ý, cán bộ duyệt hồ sơ)
- **PR**: `#32` (`feature/t022e95-profile-visibility` -> `develop`, merged with `develop` `965efed`)
- **Verification Status**: **ALL PASS** — Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Fresh Docker E2E `53.13s`), Gate 2 (Cold-Start Reviewer & Empirical Challenger `100% PASS`), Real LSP (`0` diagnostics), and Built-in `/browser` (Batch 1 + Batch 2 `ALL PASS`).
- **Detailed Guide**: [`docs/hs05/README.md`](README.md) | **Verification Evidence**: [`docs/hs05/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/hs05/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: English

### 1.1. Summary

Candidate profiles become visible to recruiters only after explicit candidate consent **and** `STAFF` approval (Two-Key Door: `is_public = true AND visibility = 'PUBLIC'`).

- Publishing moves `PRIVATE`/`REJECTED` to `PENDING`; `STAFF` approval makes the profile `PUBLIC`; `STAFF` rejection requires a trimmed non-blank reason (`<= 500` chars) and moves `PENDING` to `REJECTED`; candidate withdrawal returns `PENDING`/`PUBLIC` to `PRIVATE` immediately.
- Missing/false consent, blank/over-length rejection reasons, `status != PENDING`, invalid pagination/sorting, or `PUT /api/v1/profiles/me` with `publicProfile = true` return `400 VALIDATION_ERROR`; invalid state transitions return `409 INVALID_VISIBILITY_TRANSITION`.
- Every accepted transition records an audit row in `profile_reviews` (`SUBMIT`, `APPROVE`, `REJECT`, `WITHDRAW`) with scalar `user_id`, `actor_id`, optional `reason`, and `created_at` (zero cross-module FKs, Rule 14).
- Shared public-profile predicate (`CandidatePublicService#isProfilePublic` and `CandidateProfileRepository#existsByUserIdAndPublicProfileTrueAndVisibility`) protects recruiter access across `/skills`, `/evaluations`, `/portfolio`, `/internships`, and `/files/{id}` (`404 NOT_FOUND` when not `PUBLIC`, zero PII `email`/`phone` exposure), while preserving `UT-01`/`UT-02` `cv-snapshot` access via `OwnershipGuard.requireCompanyAccess` and remaining ready for `DN-03`, `DN-06`, `UT-03`, and `HS-06`.

### 1.2. Merge & Review Follow-ups Addressed in This Round

- **Merge Conflict Resolution (`develop` `965efed`, Spring Boot `4.2.0` / Flyway `12.11.0`)**: Reconciled `UU` conflicts across `AiGovernanceIntegrationTest`, `DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `SecurityHardeningIntegrationTest`, and `e2e/tier1-features/test_openapi_docs.test.mjs`, plus updated migration counts (`18` prod / `32` dev) in `CompanyMigrationIntegrationTest`, `InternshipMigrationIntegrationTest`, `RecruitmentMigrationIntegrationTest`, and `SelfAssessmentMigrationIntegrationTest`.
- **Database (`V49` & `V50` — Renumbered from `V35/V36` Without Modifying `develop` Migrations) & `HS-06` Compatibility**: All existing migrations on `develop` (`V1..V34`, `V47`, `V48`) remain completely untouched. Empirical upgrade testing against `origin/develop` (`outOfOrder=false`) triggered `FlywayValidateException` when applying lower-numbered `V35/V36` after `V47`/`V48`. HS-05 migrations were renumbered to **`V49__profile_visibility_hs05.sql`** (prod) and **`V50__dev_profile_visibility_seed.sql`** (dev), proving clean sequential upgrades on both `prod` (`17 -> 18`) and `dev` (`30 -> 32`) via `ProfileVisibilityIntegrationTest.upgradeFromDevelopBaselineAppliesV49AndV50InOrder`. Added `idx_candidate_profiles_visibility_updated_at (visibility, updated_at)` in `V49` for `HS-06`, fixed `V50` header comment (`V32`), and replaced the whole-table `profile_reviews` guard with a per-row idempotent `WHERE NOT EXISTS` guard keyed on `(user_id, action, actor_id)`. *(Merge note: follow-up PR `#41` `HS-06` will need to renumber its migrations above `V50` after PR `#32` merges.)*
- **Backend & IDE Hygiene**: Removed dead method `CandidateProfileService.isProfilePublic`, added `CandidateProfile(Long userId, OffsetDateTime now)` driven by injectable `Clock`, used `saveAndFlush` before `recordReview` so `@Version` conflicts fail fast before inserting audit rows, cleaned up inline FQN `ValidationException` and added `@ApiResponse(400)` on `ProfileReviewController#approve`, removed `@Repository` from `ProfileReviewRepository`, and migrated `ProfileReviewPagination` to type-safe `PropertyPath.of(...)` explicit typed lambdas (`0` JDT.LS / SpringBoot.LS diagnostics).
- **Integration Test Isolation**: Updated `ProfileVisibilityIntegrationTest` (`11/11`) to resolve user IDs dynamically via `UserRepository`, restore `candidate1`/`candidate2`/`candidate3` cleanly between tests, verify HR `404`/`200` isolation across all recruiter endpoints, `UT-01`/`UT-02` `cv-snapshot` continuity, zero PII leakage, and clean `origin/develop` -> `V49`/`V50` Flyway upgrades.
- **Frontend Status Sync, Double-Click Guard (`inFlightRef`), Direction A & Accessibility**: Synchronized `CandidateProfilePage` summary/contact badges across all 4 states (`PUBLIC`, `PENDING`, `REJECTED`, `PRIVATE`) plus neutral `"Đang kiểm tra..."` loading state; refactored `ProfileVisibilitySection` onto `.rj-surface-card`, `<SectionTitle />`, `<ListSkeleton />`, `<ErrorState />`, `.rj-badge*`, `.rj-alert*`, and `.hs-checkbox-row`; added synchronous `inFlightRef` double-click guard (plus 3 regression tests for Publish, Withdraw, and pagination) and fixed `CandidateProfilePage.test.tsx` async race; added `aria-describedby` consent hint, focus restoration to the status banner on publish/withdraw, `AbortController` + request sequence guard for pagination, inline pagination error retention, empty-page `"Về trang 1"` guard, and Prettier formatting within bundle budgets (CSS `31,413 B <= 31,744 B` gzip, JS `89,532 B <= 105 kB` gzip).
- **E2E & Documentation**: Added Tier-1 suite `e2e/tier1-features/test_profile_visibility.test.mjs` (`TC-T1-HS05-01..04`) using `loginUser` across `:8080` and `:3000` while preserving `V50` seeds; updated `agent-config/rules/10-testing-strategy.md` (+ mirrors), bilingual `docs/01-architecture-overview.md`, `e2e/README.md`, and `docs/hs05/*`.

### 1.3. How to Run Locally

Start a clean Docker Compose stack with `--env-file .env.example` (fresh volume required for re-running E2E suites because `test_profile_visibility.test.mjs` records audit rows for `candidate1`):

- **Windows PowerShell**:

  ```powershell
  $env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
  docker compose -p rikkei-jobs --env-file .env.example down -v
  docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Linux / macOS (Bash)**:

  ```bash
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example down -v
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Access URLs**:
  - Frontend Web UI: `http://127.0.0.1:3000` (Candidate Profile -> **"Công khai hồ sơ"**)
  - Backend API Base: `http://127.0.0.1:8080`
  - Swagger / OpenAPI (`dev` profile only): `http://127.0.0.1:8080/api/docs` and `http://127.0.0.1:3000/api/docs`

### 1.4. Sample Data (`V50__dev_profile_visibility_seed.sql`)

Do **not** include plaintext passwords in PR text. Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD` in dev profile):

- `candidate1@rikkeijobs.test` (`CANDIDATE`, `user_id = 1`): `PRIVATE` initial state (`publicProfile = false`), ready to exercise publish -> reject/approve -> withdraw lifecycle.
- `candidate2@rikkeijobs.test` (`CANDIDATE`, `user_id = 2`): `PUBLIC` initial state (`SUBMIT` + `APPROVE` audit rows), immediately visible to `hr2@rikkeijobs.test` without PII leakage.
- `candidate3@rikkeijobs.test` (`CANDIDATE`, `user_id = 3`): `REJECTED` initial state (`SUBMIT` + `REJECT` audit rows with non-empty `lastRejectionReason`), hidden from HR (`404`) and ready for resubmit.
- `staff1@rikkeijobs.test` (`STAFF`, `user_id = 7`): Dev seed reviewer account for `GET /api/v1/staff/profile-reviews`, `approve`, and `reject`.
- `hr2@rikkeijobs.test` (`HR`), `mentor1@rikkeijobs.test` (`MENTOR`), `admin1@rikkeijobs.test` (`ADMIN`): Verify `403 FORBIDDEN` boundaries and HR Two-Key Door isolation.

### 1.5. OpenAPI Updated Endpoints (`77` Paths / `88` Operations + `3/3` Public Jobs)

Exposed at `/api/api-docs` and `/api/docs` (`dev` profile only; disabled in `prod`), bringing `/api/api-docs` to **`77` paths / `88` operations** alongside **`3` paths / `3` operations** at `/api/api-docs/public-jobs`:

| Method & Path | Role | Responses Documented |
|---|---|---|
| `GET /api/v1/profiles/me/visibility` | `CANDIDATE` | `200`, `401`, `403` |
| `POST /api/v1/profiles/me/publish` | `CANDIDATE` | `200`, `400 VALIDATION_ERROR`, `401`, `403`, `409 INVALID_VISIBILITY_TRANSITION` |
| `POST /api/v1/profiles/me/withdraw` | `CANDIDATE` | `200`, `401`, `403`, `409 INVALID_VISIBILITY_TRANSITION` |
| `GET /api/v1/profiles/me/review-history` | `CANDIDATE` | `200`, `400 VALIDATION_ERROR`, `401`, `403` |
| `GET /api/v1/staff/profile-reviews` | `STAFF` | `200`, `400 VALIDATION_ERROR`, `401`, `403` |
| `POST /api/v1/staff/profiles/{userId}/approve` | `STAFF` | `200`, `400 VALIDATION_ERROR`, `401`, `403`, `404 NOT_FOUND`, `409 INVALID_VISIBILITY_TRANSITION` |
| `POST /api/v1/staff/profiles/{userId}/reject` | `STAFF` | `200`, `400 VALIDATION_ERROR`, `401`, `403`, `404 NOT_FOUND`, `409 INVALID_VISIBILITY_TRANSITION` |

### 1.6. Screenshots

Initial implementation screenshots on disk (`docs/images/`):

- `docs/images/hs-05-visibility-private.png` — `PRIVATE`: consent unchecked, publish disabled, history below
- `docs/images/hs-05-visibility-pending.png` — `PENDING`: waiting for staff review, withdraw available
- `docs/images/hs-05-visibility-rejected.png` — `REJECTED`: rejection reason shown in warning alert and history
- `docs/images/hs-05-visibility-public.png` — `PUBLIC`: visible to recruiters, withdraw available

### 1.7. Verification Summary (All Gates Verified)

- **Gate 1 (`.\check.ps1` & `./check.sh`)**: `.\check.ps1` **`26/26 PASS`** (`15m20s`), `./check.sh` **`26/26 PASS`** (`14m58s`); `check-gate-sync.mjs` (`29` definitions), `check-version-drift.mjs` (`32/32`), `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs` (`10/10`), `markdownlint-cli2` (`0` issues), `cspell` (`0` issues).
- **Backend**: `.\mvnw.cmd spotless:check spotbugs:check clean test` — **`1,633/1,633` PASS** across `128` classes (`ProfileVisibilityIntegrationTest` `11/11` including `upgradeFromDevelopBaselineAppliesV49AndV50InOrder`, `ProfileVisibilityServiceTest` `30/30`), Spotless `564` files clean, SpotBugs `0`, SQLFluff `0`, Real LSP (`JDT.LS` + `SpringBoot.LS`) `0` diagnostics.
- **Frontend**: Prettier clean, ESLint/Typecheck `0`, Vitest x3 **`918/918`** (`73` files, `0` `act()` warnings), `rolldown+jsdom` double-click probe (`inFlightRef`) = `1` call, Vite CSS `31,413 B` gzip (`<= 31,744 B`), Entry JS `89,532 B` gzip (`<= 105 kB`), `compute-contrast.mjs` **`149/149` PASS**.
- **Fresh Docker Stack E2E (`:00`)**: **`34/34` suites**, **`379` cases**, **`2,781` assertions** in **`53.13s`** (`< 55s`), then Docker cleaned `0/0/0`.
- **Gate 2 (Reviewer & Challenger)**: Cold-Start Reviewer **PASS**; Empirical Challenger working tree **`100% PASS`**.
- **Live `/browser` (Antigravity Batch 1 + Batch 2)**: **ALL PASS** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`) across `candidate1`, `candidate2`, `candidate3`, `hr2`, `staff1`, `7` widths (`320..1920`), `200%` zoom, Light/Dark themes, `/candidate/skills` & `/candidate/portfolio` regressions, and `/api/docs` Swagger UI (`77/88`).

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan & Các Điểm Đã Xử Lý Trong Đợt Review/Merge

- **Cơ chế Hai Chìa Khóa (`Two-Key Door`)**: Nhà tuyển dụng chỉ thấy hồ sơ khi ứng viên đồng ý công khai (`is_public = true`) và cán bộ đã duyệt (`visibility = 'PUBLIC'`). `PUT /api/v1/profiles/me` với `publicProfile = true` trả `400 VALIDATION_ERROR`; rút công khai có hiệu lực ngay lập tức (HR nhận `404` ở request kế tiếp mà không ảnh hưởng `cv-snapshot` của `UT-01`/`UT-02` và không lộ `email`/`phone`).
- **Đổi số migration `V35/V36 -> V49/V50` (không sửa migration cũ của `develop`), tương thích `develop` (`965efed`) & `HS-06`**: Giữ nguyên toàn bộ migration đã có trên `develop` (`V1..V34`, `V47`, `V48`). Do thử nghiệm thực tế từ `origin/develop` với `outOfOrder=false` phát sinh `FlywayValidateException` khi áp `V35/V36` sau `V47`/`V48`, đã đổi sang **`V49__profile_visibility_hs05.sql`** và **`V50__dev_profile_visibility_seed.sql`** và chứng minh nâng cấp sạch cả `prod` (`17 -> 18`) lẫn `dev` (`30 -> 32`) qua `ProfileVisibilityIntegrationTest.upgradeFromDevelopBaselineAppliesV49AndV50InOrder`. Bổ sung index `idx_candidate_profiles_visibility_updated_at` trong `V49` cho `HS-06`; sửa guard `V50` idempotent theo từng dòng; giữ nguyên hợp đồng 7 endpoint HS-05 (`77` paths / `88` operations trên `/api/api-docs` + `3/3` `public-jobs`). *(Lưu ý: PR `#41` `HS-06` kế tiếp cần renumber lên trên `V50` sau khi `#32` merge).*
- **Đồng bộ FE, khóa `inFlightRef` & Truy cập**: Đồng bộ 4 trạng thái hiển thị + trạng thái trung tính `"Đang kiểm tra..."` trên `CandidateProfilePage`; chuẩn hóa `ProfileVisibilitySection` bằng Direction A primitives, khôi phục focus sau Publish/Withdraw, bổ sung khóa đồng bộ `inFlightRef` chống double-click (+ 3 regression tests + probe `rolldown+jsdom` `1` call) và sửa async race ở `CandidateProfilePage.test.tsx`, `AbortController` + sequence guard khi phân trang, giữ ngân sách CSS `31,413 B` gzip (`<= 31,744 B`) và JS `89,532 B` gzip (`<= 105 kB`).
- **Hướng dẫn chạy & Dữ liệu mẫu**: Chạy Docker Compose stack sạch với `--env-file .env.example`; tham khảo tài khoản dev tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không ghi mật khẩu trong PR).
- **Kết quả kiểm định tổng thể (ALL PASS)**: Gate 1 (`.\check.ps1` `26/26` `15m20s`, `./check.sh` `26/26` `14m58s`), Backend (`1,633/1,633` across `128` classes, `0` LSP), Frontend (`918/918 x3`, `149/149` tương phản), Fresh Docker E2E lúc `:00` (`34/34` suite, `379` ca, `2,781` assertion, `53.13s`), Gate 2 (Reviewer PASS & Challenger `100% PASS`), và Antigravity `/browser` (Batch 1 + Batch 2 `ALL PASS`, `0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`); Docker đã dọn sạch `0/0/0`.
