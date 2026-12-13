# T023D34 — DT-02: Gợi ý Khoá học LMS Bổ sung, Ghi danh & Theo dõi Tiến độ / Supplementary LMS Course Suggestions, Enrollment & Tracking

- **Task / PR**: `T023D34` (`DT-02`, replacement PR for `#40` which was auto-closed by GitHub due to `#41` branch ancestry)
- **Branch**: `feature/T023D34-lms-course-enrollment` (cherry-picked `a220ecf` onto `origin/develop` `1dd95a2`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V57__learning_course_enrollments.sql` (`22` prod), `V58__dev_learning_enrollment_seed.sql` (`40` dev)
- **Status**: **ALL GATES PASS** — M1 + M1-Repair, M2 + M2-Repair, M3-E2E, M3-Docs, Gate 2 Challenger fixes, and **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Behaviour & Data Boundaries

`DT-02` turns the candidate's `DT-01` skill gap into actionable supplementary LMS training, tracks enrollment progress from the external LMS, and feeds verified `LMS` evidence back into the `HS-01`/`NT-05` skill score pipeline when a course completes:

1. **Course Suggestions (`GET /api/v1/me/course-suggestions`)**:
   - Reads the candidate's missing skills from `CandidatePublicService#getMissingSkills` (`DT-01` gap over the saved target; returns `{ "skills": [] }` with HTTP `200` when no target or no missing skills exist).
   - Loads matching rows from `skill_course_mappings` and filters by both proficiency level band (`level_from <= currentLevel <= level_to`) and live LMS catalog availability via `ExternalApiClient#getCourses(null)` outside `@Transactional`.
   - If the LMS catalog endpoint throws `ExternalUnavailableException` (or returns empty/malformed JSON), `LearningService` logs a warning (`log.warn`) and falls back safely to local `skill_course_mappings` so the page remains resilient.
2. **Enrollment (`POST /api/v1/me/enrollments { lmsCourseId, skillId }`)**:
   - Validates `lmsCourseId` (non-blank, `<= 100` chars), `skillId > 0`, and membership of `(skillId, lmsCourseId)` in `skill_course_mappings` (`400 VALIDATION_ERROR` if unmapped).
   - Rejects local duplicates immediately with `409 ALREADY_ENROLLED`. Resolves `lmsUserId` via `IdentityPublicService#findLmsUserIdByUserId`.
   - Calls `ExternalApiClient#enrollCourse(lmsUserId, lmsCourseId)` **outside any database transaction** (Rule 13). On LMS outage (`503 EXTERNAL_UNAVAILABLE`), timeout, or `409` conflict, zero rows are written to Postgres.
   - Delegates persistence to `LearningPersistenceService#saveNewEnrollment` (`@Transactional(rollbackFor = Exception.class)` using `saveAndFlush`), translating any concurrent `DataIntegrityViolationException` on `uq_enrollments_user_course` cleanly into `409 ALREADY_ENROLLED`.
3. **Tracked Enrollments & Progress Refresh (`GET /api/v1/me/enrollments`, `POST /api/v1/me/enrollments/refresh`, `EnrollmentRefreshJob`)**:
   - `GET /api/v1/me/enrollments` returns tracked enrollments newest first (`enrolledAt DESC, id DESC`).
   - `POST /api/v1/me/enrollments/refresh` fetches LMS progress via `ExternalApiClient#getEnrollments(lmsUserId)` **outside `@Transactional`**, then executes `LearningPersistenceService#applySyncedSnapshots` inside **one atomic transaction guarded by `pg_advisory_xact_lock`** (`CandidatePublicService#acquireCandidateSkillLock(userId)`, preventing concurrent refresh/@Version races and committing enrollment updates + verified `LMS` evidence together; `Enrollment#applyProgress` returns `boolean changed` as a no-op `@Version` guard). `progress` is monotonic non-decreasing in `[0, 100]`, status advances `ENROLLED -> IN_PROGRESS -> COMPLETED`, `completedAt` is set once, and scaled score `score * 10` is clamped strictly to `[0.00, 100.00]`.
   - When an enrollment newly transitions to `COMPLETED` with `score != null` (or receives/changes a completion score), `LearningPersistenceService` divides the 0-100 score by `10` with `scale = 4` (`RoundingMode.HALF_UP`, preserving precision such as `85.50 -> 8.5500`), invokes `CandidatePublicService#recordLmsCourseCompletion` to upsert `external_records` (`source = LMS`, `source_code = lmsCourseId`) and run `SkillRecomputeService#recomputeSkills` via `skill_mappings`, and computes `skillDeltas`. Unscored `COMPLETED` rows update `enrollments` without fabricating `skill_evidences`.
   - `EnrollmentRefreshJob` runs daily (`app.learning.refresh-cron`, `Asia/Ho_Chi_Minh`) guarded by a PostgreSQL session advisory lock (`pg_try_advisory_lock`) and pages over candidates with pending (`ENROLLED`/`IN_PROGRESS`) enrollments.
4. **Ownership & RBAC**:
   - All four `/api/v1/me/*` routes carry `@PreAuthorize("hasRole('CANDIDATE')")` and `RoutePolicyRegistry` Section 5 entries (`methodScoped = true`, `devOnly = false`). Anonymous calls return `401 UNAUTHORIZED`; `HR`/`MENTOR`/`STAFF`/`ADMIN` return `403 FORBIDDEN`; `hr1` (`mustChangePassword`) returns `403 MUST_CHANGE_PASSWORD`.

### 1.2. Replacement PR Rationale (`#40`), Flyway Renumbering (`V57`/`V58`) & Module Boundaries

- **Why Replace PR `#40`**: Legacy PR `#40` (`[DT-02]`) shared branch ancestry with `#41`, causing GitHub to auto-close `#40`. This replacement branch `feature/T023D34-lms-course-enrollment` was created cleanly from `origin/develop` (`1dd95a2`) with `git cherry-pick --no-commit a220ecf`, reconciling all `61` files (`15` `UU` conflicts + `46` `A/M`) while preserving `HS-01`, `HS-04`, `HS-05`, `HS-06`, `AI-02`, `AI-05`, and Direction A CSS/JS budgets.
- **Migration Renumbering (`V41/V42 -> V57/V58`)**: `origin/develop` (`1dd95a2`) already occupies `V1..V56` (`21` prod / `38` dev) with `spring.flyway.out-of-order: false` and `validate-on-migrate: true`. Keeping `V41/V42` would fail Flyway validation. Legacy `V41`/`V42` were deleted and renumbered sequentially to **`V57__learning_course_enrollments.sql`** (**`22` prod migrations**) and **`V58__dev_learning_enrollment_seed.sql`** (**`40` dev migrations**).
- **Module Boundaries (Rule 14)**: `skill_course_mappings` and `enrollments` are owned exclusively by `learning` with plain scalar `user_id` and `skill_id` columns (zero cross-module physical FKs or SQL JOINs). All candidate reads/writes go through `CandidatePublicService`, user `lms_user_id` lookups go through `IdentityPublicService`, and skill metadata lookups go through `SkillCatalogService`.
- **Seed Preservation (`V58`)**: Seeds `10` `skill_course_mappings` rows (`SELECT setval('skill_course_mappings_id_seq', ...)`) and `10` `skill_mappings` rows (`source = 'LMS'`, column `source_code` matching `V3__skill_profile.sql`) using `ON CONFLICT DO NOTHING`, preserving all `9` dev seed users.

### 1.3. Run Locally & Sample Data (`V58`)

Follow [local development](../02-local-development-troubleshooting.md) or launch a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for dev seed credentials (`DEV_SEED_PASSWORD`; never store plaintext passwords in docs):

1. Log in as `candidate1@rikkeijobs.test` (`CANDIDATE`, `lms-sv-001`), open **Lộ trình** (`/candidate/gap-analysis`), and select **Java Backend Fresher** (`positionId = 1`).
2. Open **Khoá học** (`/candidate/learning`) or view the embedded **Khoá học bổ sung** section in `/candidate/gap-analysis`:
   - `V58` seeds `10` course mappings aligned with `mock/data.json`: `LMS-C-DOCKER-01` (`DOCKER`, `LINUX`), `LMS-C-JAVA-02` (`JAVA`, `OOP`), `LMS-C-SQL-01` (`SQL`), `LMS-C-SPRING-01` (`SPRING_BOOT`, `REST_API`), `LMS-C-REACT-01` (`REACTJS`, `JAVASCRIPT`), and `LMS-C-GIT-01` (`GIT`).
   - For `candidate1` + Java Backend Fresher, `DOCKER` (`0/60`, `BASIC`) shows `Docker căn bản` (`LMS-C-DOCKER-01`), whereas `CLEAN_CODE` (unmapped in `V58`) is omitted.
3. Click **Ghi danh** (`POST /api/v1/me/enrollments` -> `201 ENROLLED`), patch mock LMS enrollment progress via `PATCH http://127.0.0.1:9000/mock/enrollments` (`progress=100, score=9.2, status=COMPLETED`), and click **Cập nhật tiến độ** (`POST /api/v1/me/enrollments/refresh` -> `DOCKER` `0 -> 92 điểm`, readiness rises, `DOCKER` leaves the gap).

### 1.4. API Contract & OpenAPI (`92` Paths / `107` Operations + `4/4` Public Jobs)

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/me/course-suggestions` | `CANDIDATE` | Missing-skill LMS course suggestions filtered by level & live catalog |
| `GET /api/v1/me/enrollments` | `CANDIDATE` | Tracked enrollments for the candidate, newest first |
| `POST /api/v1/me/enrollments` | `CANDIDATE` | Enroll in a mapped course (`400` unmapped, `409 ALREADY_ENROLLED`, `503` LMS down) |
| `POST /api/v1/me/enrollments/refresh` | `CANDIDATE` | Sync LMS progress/score, record `LMS` evidence on completion, return `skillDeltas` |

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`92` paths / `107` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`+3` paths / `+4` operations from `DT-02`).

### 1.5. Frontend Direction A & CSS Budget

- **Deleted legacy `learning.css` (270 lines)** and redesigned `CourseSuggestionsSection.tsx` + `CandidateLearningPage.tsx` on 100% shared Direction A `.rj-*` primitives (`PageHeader` with `subtitle` / `SectionTitle` with `actions`, `ListSkeleton`, `ErrorState`, `EmptyState` linking to `/candidate/gap-analysis`, max 2 card surface levels `.rj-surface-card` -> `.rj-surface-card--inset`, `.rj-alert-*` with `<span>` & focus restoration, `.rj-badge-*`, `.rj-progress-track` + `.rj-progress-fill` GPU `scaleX()`, `formatDisplayDate` in `Asia/Ho_Chi_Minh`).
- Fixed enrollment map indexing from `${skillId}:${lmsCourseId}` to `lmsCourseId` (matching DB `uq_enrollments_user_course`) so multi-skill courses stay synchronized across skills, tracked concurrent button pending state per course via `pendingCourseIds` (`ReadonlySet<string>`), removed unused `.rj-row-between .rj-flex-1` wrapper styling, and surfaced `result.skillDeltas` in the status banner.
- Production CSS `gzip -9` remains **`31,737 B`** (`<= 31,744 B` budget, **`+0 B`** vs `origin/develop`) and Entry JS `gzip -9` is **`90,235 B`** (`<= 105,000 B`), with `0` raw color literals and `0` emoji.
- **Live `/browser` Verification & Retired Legacy Screenshots**: The 6 legacy `docs/images/dt-02-*.png` screenshots (captured from the retired Blue/sidebar UI) were removed. Live Direction A UI verification completed via Antigravity built-in `/browser` (**`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`**, `88` `.rj-*` classes, `0` `.learn-*`, `16/16` responsive/zoom/theme matrix `0` overflow/overlap, `/api/docs` `107` opblocks).

### 1.6. LMS Acceptance Criteria Coverage

| LMS Criterion (`DT-02_T023D34.md`) | Verified Evidence |
|---|---|
| Missing skills suggest courses per mapping | `LearningServiceTest` (`20`), `LearningControllerIntegrationTest` (`10`), `CourseSuggestionsSection.test.tsx` (`16`), `TC-T1-DT02-01` |
| Duplicate enrollment -> `409` | `LearningServiceTest`, `LearningControllerIntegrationTest#duplicateEnrollmentAnswers409` (incl. `saveAndFlush` race catch), `TC-T1-DT02-03` |
| Completed course with score + Refresh -> skill score rises, gap shrinks | `LearningControllerIntegrationTest#completionRaisesScoreAndShrinksGap` (`9.2 -> 92.00`), `TC-T1-DT02-05` (`DOCKER -> 92`, readiness rises, gap removed) |
| Mock error on enroll -> error shown, zero DB persistence | `LearningControllerIntegrationTest#lmsOutagePersistsNothing`, `CourseSuggestionsSection.test.tsx` (`503`), `TC-T1-DT02-02` (`docker pause rikkei-mock` -> `503 EXTERNAL_UNAVAILABLE`, `0` rows saved) |
| PR to `develop`: run guide, sample data, OpenAPI, live UI verification | Run guide + `V58` sample data (zero plaintext passwords) + OpenAPI `92/107` + `4/4` (`/api/docs` `107` opblocks); **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (6 legacy Blue/sidebar screenshots removed) |

### 1.7. Verification Summary

- **Backend**: **`142` Surefire test classes, `1,759` Maven tests PASS** (`0` failures/errors/skipped), Spotless `640/640`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS (`27` files, `0/0`) & SpringBoot.LS (`11` files, `0/0`).
- **Frontend**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`78/78` Vitest files, `980/980` tests x3 (3/3 PASS, `0` `act()`)**, Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`, `+0 B` vs `develop`), Entry JS `gzip -9 = 90,235 B` (`<= 105,000 B`), `compute-contrast.mjs` `149/149`.
- **E2E (Fresh Docker Stack)**: **`38/38` suites, `400/400` test cases, `3,198/3,198` assertions (`19,265` lines)** PASS in `72.60s` (includes `16.56s` in `TC-T1-DT02-02` `docker pause rikkei-mock` outage test; `after()` unpauses/resets mock and cleans Postgres seed state).
- **Doc & Config Sync Gates**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` **PASS** (see [VERIFICATION.md](VERIFICATION.md)).
- **Host `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `7abedb86`: unauth redirect, EmptyState + CTA -> `Java Backend Fresher` target, `/candidate/learning` 100% Direction A `88` `.rj-*` / `0` `.learn-*`, `Ghi danh` `201` + reload/re-login persistence, 2x `Cập nhật tiến độ` `200` with `role="status"` focus; Batch 2 `f9685c43`: R2 interactions `0` errors, `16/16` `/candidate/learning` matrix `320..1920` + `200%` `640x450` Light/Dark `0` overflow/overlap + `headerB_le_h1T=true`, `Frontend ReactJS Fresher` un-enrolled `LMS-C-REACT-01` at `320x900` & `375x900` `0` overflow/overlap, `/candidate/{gap-analysis,skills,cvs,profile}` regression clean, `/api/docs` `107` ops + `/api/api-docs` `92/107` + `/api/api-docs/public-jobs` `4/4`).
- See [verification evidence](VERIFICATION.md) and [round report (VI)](ROUND_REPORT.md).

---

## Part 2: Tiếng Việt

### 2.1. Hành vi & Bảo vệ Dữ liệu

`DT-02` kết nối trực tiếp phân tích khoảng thiếu hụt `DT-01` với hệ thống khoá học bổ sung trên LMS: gợi ý khoá học phù hợp theo kỹ năng thiếu và bậc năng lực, ghi danh không lưu bẩn khi LMS lỗi, đồng bộ tiến độ/điểm và ghi nhận minh chứng `LMS` đã xác thực để tự động tính lại điểm kỹ năng:

1. **Gợi ý Khoá học (`GET /api/v1/me/course-suggestions`)**:
   - Đọc kỹ năng còn thiếu từ `CandidatePublicService#getMissingSkills` (`DT-01`; nếu chưa có mục tiêu hoặc không thiếu kỹ năng trả `200 { "skills": [] }`).
   - Nạp ánh xạ từ `skill_course_mappings`, lọc theo dải bậc (`level_from <= currentLevel <= level_to`) và đối chiếu catalog LMS thực tế qua `ExternalApiClient#getCourses(null)` bên ngoài `@Transactional`. Khi LMS tạm gián đoạn (`ExternalUnavailableException`), `LearningService` ghi `log.warn` và fallback an toàn về bảng ánh xạ cục bộ.
2. **Ghi danh (`POST /api/v1/me/enrollments { lmsCourseId, skillId }`)**:
   - Kiểm tra `lmsCourseId` (không rỗng, `<= 100` ký tự), `skillId > 0`, và cặp `(skillId, lmsCourseId)` phải tồn tại trong `skill_course_mappings` (`400 VALIDATION_ERROR` nếu sai).
   - Trùng cục bộ trả `409 ALREADY_ENROLLED`. Gọi `ExternalApiClient#enrollCourse` **ngoài `@Transactional`** (Rule 13); nếu LMS lỗi (`503 EXTERNAL_UNAVAILABLE`, `409`, timeout) tuyệt đối không ghi Postgres.
   - Ghi qua `LearningPersistenceService#saveNewEnrollment` dùng `saveAndFlush`, bắt `DataIntegrityViolationException` trên `uq_enrollments_user_course` để chuyển thành `409 ALREADY_ENROLLED` khi ghi danh đồng thời.
3. **Theo dõi & Đồng bộ Tiến độ (`GET /api/v1/me/enrollments`, `POST /api/v1/me/enrollments/refresh`, `EnrollmentRefreshJob`)**:
   - `refresh` gọi `ExternalApiClient#getEnrollments(lmsUserId)` **ngoài `@Transactional`**, rồi gọi `LearningPersistenceService#applySyncedSnapshots` (tiến độ đơn điệu không giảm `[0, 100]`, đánh dấu `completedAt` một lần, điểm quy đổi `score * 10` kẹp chặt trong `[0.00, 100.00]`).
   - Khi khoá mới chuyển sang `COMPLETED` có `score != null` (hoặc cập nhật điểm), `LearningPersistenceService` chia lại cho `10` với `scale = 4` (`RoundingMode.HALF_UP`, giữ chính xác `85.50 -> 8.5500`) và gọi `CandidatePublicService#recordLmsCourseCompletion` để tạo `external_records` (`source = LMS`) và chạy `recomputeSkills`. Khoá `COMPLETED` chưa có điểm không sinh `skill_evidences` giả.
   - `EnrollmentRefreshJob` chạy hằng ngày kèm khóa tư vấn phiên PostgreSQL (`pg_try_advisory_lock`).
4. **Phân quyền & Ranh giới Module**:
   - Cả 4 route dưới `/api/v1/me/*` yêu cầu `ROLE_CANDIDATE` (`@PreAuthorize` + `RoutePolicyRegistry` mục 5). `skill_course_mappings` và `enrollments` thuộc sở hữu độc quyền của `learning`, không có khóa ngoại vật lý hay SQL `JOIN` chéo module (Rule 14).

### 2.2. PR Thay thế `#40`, Migration (`V57`, `V58`) & Hướng dẫn Chạy

- **Lý do thay thế PR `#40`**: PR `#40` cũ bị GitHub tự động đóng (auto-close) do lịch sử nhánh liên quan tới `#41`. Nhánh `feature/T023D34-lms-course-enrollment` được dựng sạch từ `origin/develop` (`1dd95a2`), cherry-pick `a220ecf` (`--no-commit`) và hợp nhất toàn bộ `61` tệp ở trạng thái uncommitted.
- **Đánh số lại Flyway (`V41/V42 -> V57/V58`)**: Do `origin/develop` đã sử dụng `V1..V56` (`21` prod / `38` dev) với `flyway.out-of-order = false`, `V41/V42` được nâng tuần tự thành **`V57__learning_course_enrollments.sql`** (**`22` prod**) và **`V58__dev_learning_enrollment_seed.sql`** (**`40` dev**, dùng `SELECT setval(...)`, cột `skill_mappings.source_code` khớp `V3`, giữ nguyên `9` tài khoản seed).
- Khởi chạy stack sạch theo [hướng dẫn local](../02-local-development-troubleshooting.md), tra cứu mật khẩu mẫu tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD`, tuyệt đối không ghi mật khẩu văn bản thuần trong tài liệu).
- Đăng nhập `candidate1@rikkeijobs.test` (`lms-sv-001`) -> **Lộ trình** (`/candidate/gap-analysis`) chọn **Java Backend Fresher** -> mở **Khoá học** (`/candidate/learning`) -> ghi danh `LMS-C-DOCKER-01` -> cập nhật mock LMS (`progress=100, score=9.2, status=COMPLETED`) -> bấm **Cập nhật tiến độ** để thấy `DOCKER` tăng `0 -> 92 điểm` và rời khỏi danh sách thiếu hụt.

### 2.3. Tóm tắt Kiểm chứng & Trạng thái Gate

- **Backend**: **`142` lớp test Surefire, `1,759` Maven tests PASS** (`0` fail/error/skip), Spotless `640/640`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS (`27` files, `0/0`) & SpringBoot.LS (`11` files, `0/0`), OpenAPI **`92` paths / `107` operations** + `4/4` `public-jobs` (đã gia cố Gate 2 Challenger: `applySyncedSnapshots` chạy trong 1 giao dịch nguyên tử giữ khóa `pg_advisory_xact_lock` và no-op `@Version` guard trong `Enrollment#applyProgress`).
- **Frontend Direction A**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`78/78` tệp Vitest, `980/980` tests x3 (3/3 PASS, `0 act()`)**, đã xóa sạch `learning.css` (270 dòng legacy), dùng `pendingCourseIds` & bỏ `.rj-row-between .rj-flex-1`, Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`, `+0 B` so với `develop`), Entry JS `gzip -9 = 90,235 B` (`<= 105,000 B`), `compute-contrast.mjs` `149/149`.
- **Docker E2E**: **`38/38` suites, `400/400` test cases, `3,198/3,198` assertions (`19,265` dòng)** PASS trong `72.60s` (gồm `16.56s` ở `TC-T1-DT02-02` chạy `docker pause rikkei-mock` chứng minh `503` timeout & không lưu DB, kèm `after()` phục hồi mock và dọn sạch Postgres).
- **Đồng bộ & Linter Tài liệu**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` **PASS**.
- **Built-in `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `7abedb86`: chuyển hướng `/login`, EmptyState `75` `.rj-*`/`0` `.learn-*` + CTA `/candidate/gap-analysis` -> `Java Backend Fresher`, `/candidate/learning` `88` `.rj-*`/`0` `.learn-*`, `Ghi danh` `201` bền sau reload/re-login, 2x `Cập nhật tiến độ` `200` giữ focus `role="status"`; Batch 2 `f9685c43`: R2 `0` lỗi, ma trận `16/16` `320..1920` + zoom `200%` `640x450` Light/Dark `0` tràn/chồng lấn + `headerB_le_h1T=true`, thẻ chưa ghi danh `LMS-C-REACT-01` ở `320x900` & `375x900` sạch, hồi quy 4 màn hình ứng viên sạch, `/api/docs` `107` ops + `92/107` + `4/4`).
- Xem chi tiết tại [VERIFICATION.md](VERIFICATION.md) và [ROUND_REPORT.md](ROUND_REPORT.md).
