# PR Description — `[DT-02]` T023D34: Gợi ý Khoá học LMS Bổ sung, Ghi danh & Theo dõi Tiến độ

**Proposed PR Title (copy verbatim)**:

```text
[DT-02] T023D34: add LMS supplementary course suggestions, enrollment tracking and completion evidence
```

- **Task Code**: `T023D34` (`DT-02` — Gợi ý môn, khoá học bổ sung trên LMS, ghi danh, theo dõi)
- **PR**: Replacement PR for `#40` (`feature/T023D34-lms-course-enrollment` -> `develop`, cherry-picked `a220ecf` uncommitted onto `origin/develop` `1dd95a2`)
- **Verification Status**: **ALL GATES PASS** — M1 + M1-Repair, M2 + M2-Repair, M3-E2E, M3-Docs, Gate 2 Challenger fixes, and **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/dt-02/README.md`](README.md) | **Verification Evidence**: [`docs/dt-02/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/dt-02/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: English

### 1.1. Summary & Why This Replaces PR `#40`

- **Why Replacement PR for `#40`**: Original PR `#40` was auto-closed by GitHub due to `#41` branch ancestry. Branch `feature/T023D34-lms-course-enrollment` was cleanly recreated from `origin/develop` (`1dd95a2`), cherry-picking `a220ecf` (`--no-commit`) and reconciling all `61` changed files (`15` `UU` conflicts + `46` `A/M`) so `HS-01`, `HS-04`, `HS-05`, `HS-06`, `AI-02`, `AI-05`, and Direction A UI/CSS budgets remain 100% intact.
- **Course Suggestions (`GET /api/v1/me/course-suggestions`)**: Reads `DT-01` missing skills via `CandidatePublicService#getMissingSkills`, filters `skill_course_mappings` by proficiency band (`level_from..level_to`) and live LMS catalog `GET /lms/courses` outside `@Transactional` (falling back safely with `log.warn` on `ExternalUnavailableException`).
- **Enrollment & Outage Isolation (`POST /api/v1/me/enrollments`)**: Validates `(skillId, lmsCourseId)` mapping (`400 VALIDATION_ERROR`), calls `ExternalApiClient#enrollCourse` outside `@Transactional` (Rule 13 — `503 EXTERNAL_UNAVAILABLE` persists zero rows), and delegates DB write to `LearningPersistenceService#saveNewEnrollment` (`saveAndFlush` catching `DataIntegrityViolationException` on `uq_enrollments_user_course` -> `409 ALREADY_ENROLLED`).
- **Progress Refresh & Verified Evidence (`GET /api/v1/me/enrollments`, `POST /api/v1/me/enrollments/refresh`, `EnrollmentRefreshJob`)**: Fetches LMS progress outside `@Transactional`, then executes `LearningPersistenceService#applySyncedSnapshots` inside one atomic transaction guarded by `pg_advisory_xact_lock` (`CandidatePublicService#acquireCandidateSkillLock`) with a no-op `@Version` guard (`Enrollment#applyProgress` returns `boolean changed`), updating `enrollments` monotonically (`ENROLLED -> IN_PROGRESS -> COMPLETED`, score clamped `[0.00, 100.00]`) and idempotently recording `LMS` evidence (`scale = 4` raw division, `external_records` + `recomputeSkills`) once per scored completion, returning `skillDeltas`. Daily `EnrollmentRefreshJob` uses a PostgreSQL session advisory lock.

### 1.2. Flyway Renumbering (`V41/V42 -> V57/V58`) & Direction A Redesign

- **Flyway `V41/V42 -> V57/V58`**: Because `origin/develop` (`1dd95a2`) already occupies `V1..V56` (`21` prod / `38` dev) with `flyway.out-of-order: false` and `validate-on-migrate: true`, keeping `V41/V42` would fail startup. Legacy `V41/V42` were deleted and renumbered sequentially to **`V57__learning_course_enrollments.sql`** (`22` prod, zero cross-module FKs) and **`V58__dev_learning_enrollment_seed.sql`** (`40` dev, `10` `skill_course_mappings` + `10` `skill_mappings` using `source_code` + `SELECT setval(...)`, preserving `9` seed users).
- **Frontend Direction A & CSS Budget (`31,737 B <= 31,744 B`)**: Deleted legacy `frontend/src/features/learning/learning.css` (`270` lines of sub-12px fonts, Blue palette, and 3-level Paper UI) and rebuilt `CourseSuggestionsSection.tsx` + `CandidateLearningPage.tsx` on 100% shared `.rj-*` primitives (`PageHeader`/`SectionTitle`, `ListSkeleton`, `ErrorState`, `EmptyState` linking to `/candidate/gap-analysis`, `.rj-surface-card` -> `.rj-surface-card--inset`, `.rj-alert-*` with `<span>` & focus restoration, `.rj-badge-*`, `.rj-progress-fill` `scaleX()`, `formatDisplayDate`). Indexed enrollments by `lmsCourseId` for multi-skill courses, tracked concurrent loading via `pendingCourseIds`, removed unused `.rj-row-between .rj-flex-1`, and rendered `skillDeltas`. Production CSS `gzip -9` stays at **`31,737 B`** (`+0 B` vs `develop`, `<= 31,744 B`), Entry JS `gzip -9` = **`90,235 B`** (`<= 105,000 B`).

### 1.3. How to Run Locally & Sample Data (`V58`)

Start a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- **Sample accounts & `V58` seeds**: Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD`; zero plaintext passwords in PR prose).
- Log in as `candidate1@rikkeijobs.test` (`lms-sv-001`), set target **Java Backend Fresher** (`positionId = 1`) at `/candidate/gap-analysis`, and open `/candidate/learning` (`Khoá học`).
- `V58` seeds `10` mappings matching `mock/data.json` (`LMS-C-DOCKER-01` -> `DOCKER`/`LINUX`, `LMS-C-JAVA-02` -> `JAVA`/`OOP`, `LMS-C-SQL-01` -> `SQL`, `LMS-C-SPRING-01` -> `SPRING_BOOT`/`REST_API`, `LMS-C-REACT-01` -> `REACTJS`/`JAVASCRIPT`, `LMS-C-GIT-01` -> `GIT`).
- Example cURL walkthrough (set `DEV_SEED_PASSWORD` in shell from `README.md` before running):

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"candidate1@rikkeijobs.test\",\"password\":\"${DEV_SEED_PASSWORD}\"}" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])')

curl -s -X PUT http://127.0.0.1:8080/api/v1/me/target \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"positionId":1}'
curl -s http://127.0.0.1:8080/api/v1/me/course-suggestions -H "Authorization: Bearer $TOKEN"
curl -s -X POST http://127.0.0.1:8080/api/v1/me/enrollments \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"lmsCourseId":"LMS-C-DOCKER-01","skillId":9}'

# Simulate LMS completion with raw score 9.2
curl -s -X PATCH http://127.0.0.1:9000/mock/enrollments \
  -H 'Content-Type: application/json' \
  -d '{"lmsUserId":"lms-sv-001","courseId":"LMS-C-DOCKER-01","progress":100,"score":9.2,"status":"COMPLETED"}'

curl -s -X POST http://127.0.0.1:8080/api/v1/me/enrollments/refresh -H "Authorization: Bearer $TOKEN"
curl -s http://127.0.0.1:8080/api/v1/me/gap-analysis -H "Authorization: Bearer $TOKEN"
```

### 1.4. Live `/browser` Evidence & Legacy Screenshot Cleanup

- The `6` legacy `docs/images/dt-02-*.png` screenshots (from the retired Blue/sidebar layout) were deleted so no obsolete visual artifacts remain.
- Live Direction A verification on clean Docker `:3000`: **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `7abedb86`: unauth redirect, EmptyState `75` `.rj-*`/`0` `.learn-*` + CTA `/candidate/gap-analysis` -> `Java Backend Fresher`, `/candidate/learning` `88` `.rj-*`/`0` `.learn-*`, `Ghi danh` `201` durable across reload/re-login, 2x `Cập nhật tiến độ` `200` keeping `role="status"` focus; Batch 2 `f9685c43`: R2 interactions `0` errors, `16/16` `/candidate/learning` matrix `320..1920` + `200%` `640x450` Light/Dark `0` overflow/overlap + `headerB_le_h1T=true`, `Frontend ReactJS Fresher` un-enrolled `LMS-C-REACT-01` at `320x900` & `375x900` clean, `/candidate/{gap-analysis,skills,cvs,profile}` regression clean, `/api/docs` `107` ops + `92/107` + `4/4`).

### 1.5. LMS Acceptance Checklist

| LMS Acceptance Criterion (`DT-02_T023D34.md`) | Status & Evidence |
|---|---|
| Missing skills suggest courses per mapping table | **PASS** — `LearningServiceTest` (`20`), `LearningControllerIntegrationTest` (`10`), `CourseSuggestionsSection.test.tsx` (`16`), `TC-T1-DT02-01` |
| Duplicate enrollment in same course -> `409` | **PASS** — `409 ALREADY_ENROLLED` (pre-check + `saveAndFlush` `uq_enrollments_user_course`), `TC-T1-DT02-03` |
| Completed course with score + Refresh -> skill score rises, gap shrinks | **PASS** — `9.2 -> 92.00` `LMS` verified evidence, `DOCKER` gap cleared, readiness rises (`LearningControllerIntegrationTest`, `TC-T1-DT02-05`) |
| Mock error on enroll -> error shown, nothing persisted | **PASS** — `503 EXTERNAL_UNAVAILABLE`, `0` rows written (`LearningControllerIntegrationTest`, `TC-T1-DT02-02` `docker pause rikkei-mock`) |
| PR into `develop`: run guide, sample data, OpenAPI updated, live UI verification | **PASS** — Run guide, `V58` sample data (zero plaintext passwords), OpenAPI **`92/107` + `4/4`** (`/api/docs` `107` ops), 6 legacy Blue/sidebar screenshots removed, and **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** |

### 1.6. OpenAPI & Verification Summary

- **OpenAPI (`dev` profile only)**: **`92` paths / `107` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`GET /api/v1/me/course-suggestions`, `GET /api/v1/me/enrollments`, `POST /api/v1/me/enrollments`, `POST /api/v1/me/enrollments/refresh`).
- **Backend**: **`142` Surefire test classes, `1,759` Maven tests PASS** (`0` fail/error/skip, including Gate 2 Challenger `M1-Repair` atomic single-TX `pg_advisory_xact_lock` refresh + no-op `@Version` guard), Spotless `640/640`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS (`27` files, `0/0`) & SpringBoot.LS (`11` files, `0/0`).
- **Frontend**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`78/78` Vitest files, `980/980` tests x3 (3/3 PASS, `0 act()`, including `M2-Repair` `pendingCourseIds` & `.rj-row-between .rj-flex-1` cleanup)**, Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`, `+0 B` vs `develop`), Entry JS `gzip -9 = 90,235 B` (`<= 105,000 B`), `compute-contrast.mjs` `149/149`.
- **Fresh Docker E2E**: **`38/38` suites, `400/400` test cases, `3,198/3,198` assertions (`19,265` lines)** PASS in `72.60s` (`TC-T1-DT02-02` `docker pause rikkei-mock` = `16.56s`; clean `after()` mock reset + Postgres restoration).
- **Sync & Doc Linters**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all **PASS**.
- **Built-in `/browser` (`7abedb86`, `f9685c43`)**: **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** — `0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 (`7abedb86`): unauth `/candidate/learning -> /login`, `EmptyState` (`75` `.rj-*`, `0` `.learn-*`) + CTA `/candidate/gap-analysis` -> `Java Backend Fresher` (`PUT /me/target -> 200`), `/candidate/learning` 100% Direction A (`88` `.rj-*`, `0` `.learn-*`, full diacritics, `0` emoji), missing `DOCKER` (`60 điểm`) + `Docker căn bản` (`LMS-C-DOCKER-01`), `Ghi danh` (`201`) -> `role="status"` focus & durable `Đã ghi danh` across reload + re-login, 2x consecutive `Cập nhật tiến độ` (`200`) retaining `role="status"` focus; Batch 2 (`f9685c43`): R2 interactions `0` errors, `16/16` `/candidate/learning` matrix (`320..1920` + `200%` `640x450` Light/Dark) `0` overflow/overlap + `headerB_le_h1T=true`, `Frontend ReactJS Fresher` un-enrolled `LMS-C-REACT-01` at `320x900` & `375x900` `0` overflow/overlap, `/candidate/{gap-analysis,skills,cvs,profile}` regressions clean, `/api/docs` `107` ops + `/api/api-docs` `92/107` + `/api/api-docs/public-jobs` `4/4`.

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan & Lý do Thay thế PR `#40`

- **Lý do tạo PR thay thế `#40`**: PR `#40` cũ bị GitHub tự động đóng (`auto-closed`) do liên quan lịch sử nhánh `#41`. Nhánh `feature/T023D34-lms-course-enrollment` được dựng lại sạch trên nền `origin/develop` (`1dd95a2`), cherry-pick `a220ecf` (`--no-commit`) và hợp nhất toàn bộ `61` tệp thay đổi (`15` `UU` + `46` `A/M`), bảo toàn đầy đủ `HS-01`, `HS-04`, `HS-05`, `HS-06`, `AI-02`, `AI-05` và ngân sách CSS/JS Direction A.
- **Nghiệp vụ `DT-02` (`/candidate/learning` & `/api/v1/me/*`)**: Gợi ý khoá học LMS theo kỹ năng thiếu từ `DT-01` (lọc theo dải bậc `level_from..level_to` và catalog sống `GET /lms/courses` kèm fallback an toàn khi LMS lỗi); ghi danh và đồng bộ tiến độ ngoài `@Transactional` (`LearningPersistenceService`, Rule 13 — lỗi LMS `503` không lưu DB, trùng ghi danh trả `409 ALREADY_ENROLLED` kể cả khi đua đồng thời qua `saveAndFlush`); `applySyncedSnapshots` chạy trong 1 giao dịch nguyên tử giữ khóa `pg_advisory_xact_lock` kèm no-op `@Version` guard (`Enrollment#applyProgress`), kẹp điểm `[0.00, 100.00]`, chia `scale = 4`, ghi minh chứng `LMS` một lần khi hoàn thành có điểm để `recomputeSkills` và trả về `skillDeltas`.
- **Dời Flyway `V41/V42 -> V57/V58`**: Nâng số phiên bản lên **`V57__learning_course_enrollments.sql`** (`22` prod) và **`V58__dev_learning_enrollment_seed.sql`** (`40` dev, cột `source_code` khớp `V3`, có `setval`, giữ `9` tài khoản dev) để tương thích `flyway.out-of-order = false`.
- **Giao diện Direction A (`31,737 B <= 31,744 B` CSS gzip)**: Xoá sạch `learning.css` (`270` dòng legacy), tái thiết kế `CourseSuggestionsSection.tsx` 100% bằng `.rj-*` primitives, đánh chỉ mục `enrollments` theo `lmsCourseId` (đồng bộ khoá đa kỹ năng), dùng `pendingCourseIds` & bỏ `.rj-row-between .rj-flex-1`, hiển thị `skillDeltas` và giữ Production CSS ở mức `31,737 B` (`+0 B` so với `develop`), Entry JS `90,235 B`. Đã xoá `6` ảnh legacy cũ `docs/images/dt-02-*.png`.
- **Kết quả đo thực tế & Trạng thái Gate**: Backend **`1,759` Maven tests (`142` Surefire classes)** PASS (gồm `M1-Repair` sửa 2 lỗi Gate 2 Challenger), Spotless `640/640`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS (`27` files, `0/0`) & SpringBoot.LS (`11` files, `0/0`); OpenAPI **`92` paths / `107` ops + `4/4` `public-jobs`**; Frontend `lint`/`typecheck`/`Prettier` `0`, **`980/980` Vitest tests (`78` files) x3 (`0 act()`)**, CSS **`31,737 B`**, JS **`90,235 B`**, Contrast **`149/149`**; Fresh Docker E2E **`38/38` suites / `400/400` cases / `3,198/3,198` assertions (`19,265` dòng, `72.60s`)** PASS; Sync & Doc linters PASS; Antigravity built-in `/browser` **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`, EmptyState `75` `.rj-*`, `/candidate/learning` `88` `.rj-*`/`0` `.learn-*`, `Ghi danh` `201` bền sau reload/re-login, 2x `Cập nhật tiến độ` `200` giữ focus `role="status"`, ma trận `16/16` `320..1920` + `200%` Light/Dark `0` tràn/chồng lấn, thẻ chưa ghi danh `LMS-C-REACT-01` `320x900`/`375x900` sạch, hồi quy 4 màn hình ứng viên sạch, `/api/docs` `107` ops + `92/107` + `4/4`).
