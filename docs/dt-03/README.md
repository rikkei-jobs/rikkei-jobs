# T023D55 — DT-03: Khoảng Thiếu Hụt & Lộ Trình Học Bổ Sung / Supplementary Learning Path & Progress Roadmap

- **Task / PR**: `T023D55` (`DT-03`, `[6/11] PR #43`)
- **Branch**: `feature/T023D55-learning-path` (merged with `origin/develop` `fe0ca68`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V59__learning_paths.sql` (`23` prod), `V60__dev_learning_path_seed.sql` (`42` dev)
- **Status**: **ALL GATES PASS** — Backend M1 (`+ M1-ChallengerFix`) (`143` classes / `1,785` tests) | Frontend Direction A M2 (`+ M2-ChallengerFix`) (`80` files / `994` tests x3, CSS `31,737 B <= 31,744 B`) | E2E M3-E2E (`39/39` suites, `406` cases, `3,331` assertions) | Docs & Config Sync **PASS** | **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Behaviour & Data Boundaries

`DT-03` turns the candidate's `DT-01` skill gap and `DT-02` supplementary LMS course suggestions into an ordered roadmap with readiness comparison, a 2-layer skill radar chart, live step tracking, and automatic target-change archival:

1. **Generate Learning Path (`POST /api/v1/me/learning-path`)**:
   - `LearningService#generateLearningPath` fetches the optional live LMS catalog (`GET /lms/courses`) outside `@Transactional` (Rule 13), falling back safely when LMS is unavailable.
   - `LearningPersistenceService#saveGeneratedPath` acquires `CandidatePublicService#acquireCandidateSkillLock(userId)` (`pg_advisory_xact_lock`) **before** calling `getGapSnapshot(userId)` (eliminating TOCTOU races; returns `404 NOT_FOUND` if no target is saved).
   - Archives any previous `ACTIVE` path (`saveAndFlush` under partial unique index `uq_learning_paths_one_active_per_user`), persists the new `ACTIVE` `LearningPath` with `readiness_at_start`, orders missing skills (**mandatory first, larger `gap` descending, `skillCode` ascending**), selects **`1–2` level-applicable & catalog-matching courses per skill** (deduplicated across skills), and initializes step status (`PENDING`, `DOING`, `DONE` + `doneAt`) from `enrollments`.
   - When `readiness == 100%` (`missingSkills` empty), returns `201` with `steps = []`, `completionPercent = 100`, `currentReadiness = 100`, and populated `radarSkills`.
2. **Read Roadmap, Radar Comparison & History (`GET /api/v1/me/learning-path`)**:
   - Resolves target metrics through `CandidatePublicService#getTargetEvaluation(userId, targetType, targetId)` and batch `getTargetSummaries(targets)` instead of `getGapSnapshot(userId)`, preventing spurious `404` responses when `candidate_targets` is absent.
   - Returns ordered `steps`, `completionPercent`, `readinessAtStart` vs `currentReadiness`, `radarSkills` (`current` vs `required` per target skill), and `ARCHIVED` `history`.
   - Step status syncs seamlessly on `POST /api/v1/me/enrollments` (`PENDING -> DOING`) and `POST /api/v1/me/enrollments/refresh` (`PENDING|DOING -> DONE` with `doneAt`), guarded against spurious `@Version` bumps by `LearningPathStep#syncWithEnrollment` (`boolean changed`).
3. **Target-Change Auto-Archive (`CandidateTargetChangedEvent`)**:
   - `GapAnalysisService#chooseTarget` runs inside `@Transactional(rollbackFor = Exception.class)` with `saveAndFlush` and publishes `CandidateTargetChangedEvent` whenever `(targetType, targetId)` changes.
   - `LearningTargetChangeListener#onTargetChanged` calls `LearningPersistenceService#archiveAndRegenerateIfTargetDiffers` synchronously using DB state only (zero HTTP calls inside TX) to archive the previous `ACTIVE` path and generate a new `ACTIVE` path for the new target.

### 1.2. Flyway Renumbering (`V45/V46 -> V59/V60`) & Module Boundaries

- **Why Renumbered (`V45/V46 -> V59/V60`)**: `origin/develop` (`fe0ca68`) already occupies `V1..V58` (`22` prod / `40` dev) with `spring.flyway.out-of-order: false` and `validate-on-migrate: true`. Legacy `V45`/`V46` were deleted and renumbered sequentially to **`V59__learning_paths.sql`** (**`23` prod migrations**) and **`V60__dev_learning_path_seed.sql`** (**`42` dev migrations**).
- **Schema & Lint Discipline**: `learning_paths` and `learning_path_steps` belong exclusively to `learning` with plain scalar `user_id`, `target_id`, `skill_id`, and `lms_course_id` columns (zero cross-module physical FKs or JOINs, Rule 14). Step status uses `PENDING` instead of `TODO` so the repository's `\b(TODO|FIXME)\b` gate stays clean; UI displays `"Chưa bắt đầu"`.
- **Conflict-Free `V60` Dev Seed**:
  - `candidate1` (`user_id = 1`): 1 `ARCHIVED` path (`POSITION 2` `FRONTEND_REACTJS_FRESHER`, `readiness_at_start = 20`, 7 days ago) + 1 `ACTIVE` path (`POSITION 1` `JAVA_BACKEND_FRESHER`, `readiness_at_start = 71`, `DOCKER` `PENDING`), keeping `0` enrollments and `0` LMS `external_records` so `DT-02` and `DT-01` tests stay isolated.
  - `candidate2` (`user_id = 2`): 1 `ACTIVE` path (`POSITION 1`, `readiness_at_start = 14`, `DOCKER` `DONE` + `COMPLETED` enrollment `progress = 100`, `score = 92.00`), keeping `0` LMS `external_records` and `0` extra `skill_scores`.

### 1.3. Run Locally & Sample Data (`V60`)

Follow [local development](../02-local-development-troubleshooting.md) or launch a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for dev seed credentials (`DEV_SEED_PASSWORD`; never store plaintext passwords in docs):

1. Log in as `candidate1@rikkeijobs.test` (`CANDIDATE`, `lms-sv-001`) and open **Khoá học** (`/candidate/learning`):
   - Displays the `V60` seeded `ACTIVE` path for **Java Backend Fresher** (`71%` readiness, step 1 `Docker căn bản` `PENDING`), 2-layer radar chart, and `Lịch sử lộ trình` (`Frontend ReactJS Fresher`, `ARCHIVED`).
   - Click **Ghi danh** on step 1 -> step transitions to `DOING` (`Tiếp tục học`) and syncs cleanly with `CourseSuggestionsSection`.
   - Patch mock LMS (`PATCH http://127.0.0.1:9000/mock/enrollments` with `progress=100, score=9.2, status=COMPLETED`) and click **Tiếp tục học** -> step becomes `DONE` with `doneAt`, completion reaches `100%`, readiness rises, and the `100%` celebration banner appears.
2. Log in as `candidate2@rikkeijobs.test` (`lms-sv-002`) to verify a pre-completed `DONE` step (`100%` path progress) immediately on first load.

### 1.4. API Contract & OpenAPI (`93` Paths / `109` Operations + `4/4` Public Jobs)

| Endpoint | Role | Purpose |
|---|---|---|
| `POST /api/v1/me/learning-path` | `CANDIDATE` | Generate ordered learning path from `DT-01` gap & `DT-02` courses (`201`, `404` if no target) |
| `GET /api/v1/me/learning-path` | `CANDIDATE` | Return `ACTIVE` path, ordered steps, `%` completion, `radarSkills`, and `ARCHIVED` `history` (`200`, `404` if none) |

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`93` paths / `109` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs`.

### 1.5. Frontend Direction A & CSS Budget (`31,737 B <= 31,744 B`)

- **Deleted legacy `learning.css` (`UD`)** and rebuilt `LearningPathSection.tsx` + `CandidateLearningPage.tsx` on 100% shared Direction A `.rj-*` primitives (`PageHeader`/`SectionTitle`, `ListSkeleton`, `ErrorState`, `EmptyState`, `.rj-surface-card*`, `.rj-metrics-strip`, `.rj-grid-8-4`, `.rj-alert-*` with `role="status"`/`role="alert"` focus restoration, `.rj-badge-*`, `.rj-progress-track`/`.rj-progress-fill`, `.rj-radar-*`).
- **2-Layer Radar Chart (`Hiện tại` vs `Yêu cầu`)**: Uses `viewBox="0 0 460 320"` with `overflow: hidden` (avoiding `.rj-competency-radar-svg` `overflow: visible` so `320px`/`375px`/`200%` zoom never clips or overflows horizontally), concise `skillCode` vertex labels, interactive keyboard/hover/click detail box, accessible breakdown list, and comparison bar fallback when `< 3` skills.
- **2-Way Synchronization**: `CandidateLearningPage.tsx` coordinates `pathSyncKey` and `suggestionsSyncKey` between `LearningPathSection` and `CourseSuggestionsSection` so enroll/refresh/generate mutations stay synchronized in both sections.
- **Budgets & Legacy Screenshots**: Production CSS `gzip -9` = **`31,737 B`** (`<= 31,744 B`, `+0 B` vs `develop`), Entry JS `gzip -9` = **`90,208 B`** (`<= 105,000 B`), `0` raw color literals, `0` emoji. The `2` legacy screenshots (`docs/images/dt-03-learning-path-{seeded,generated}.png`) were deleted; live `/browser` verification returned **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`**.

### 1.6. Verification Summary

- **Backend (`M1`)**: **`143` Surefire test classes, `1,785` Maven tests PASS** (`0` failures/errors/skipped; `LearningServiceTest` `24`, `LearningControllerIntegrationTest` `18`, `LearningPathMigrationIntegrationTest` `3`), Spotless `658` files clean, SpotBugs `0/0`, Real JDT.LS (`36` files, `0/0`) & SpringBoot.LS (`24` files, `0/0`).
- **Frontend (`M2`)**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`80` Vitest files, `994` tests x3 (`3/3` PASS, `0 act()`; `LearningPathSection.test.tsx` `12`, `CourseSuggestionsSection.test.tsx` `17`, `CandidateLearningPage.test.tsx` `1`)**, CSS **`31,737 B`**, Entry JS **`90,208 B`**, `compute-contrast.mjs` **`149/149`**.
- **Docker E2E (`M3-E2E`)**: **`39/39` suites, `406/406` test cases, `3,331/3,331` assertions (`19,882` lines) PASS** (including `test_learning_path.test.mjs` `TC-T1-DT03-01..06`: `6` tests, `130` assertions; API-only reference cases `TC-T1-DT03-01..06`, `TC-T1-DOCS-01..06`, `TC-T2-RBAC-01/04/16`, `TC-T1-DT02-01..05` PASS).
- **Doc & Config Sync Gates (`M3-Docs`)**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` **PASS** (see [VERIFICATION.md](VERIFICATION.md)).
- **Host `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; `candidate3` CTA -> 5-step path, `candidate1` Direction A `232` `.rj-*`/`0` `.learn-*` + 2-layer radar + 2-way sync + target switch `ARCHIVED`, `candidate2` `DONE` `100%` banner, `16/16` matrix `320..1920` + `200%` Light/Dark `0` overflow/overlap/radar clipping, candidate regressions & `/api/docs` `93/109` + `4/4` clean).

---

## Part 2: Tiếng Việt

### 2.1. Hành vi & Bảo vệ Dữ liệu

`DT-03` biến kết quả khoảng thiếu hụt `DT-01` và khoá học gợi ý `DT-02` thành lộ trình học bổ sung có thứ tự kèm đối chiếu sẵn sàng, biểu đồ radar 2 lớp, đồng bộ từng bước và tự động lưu trữ khi đổi mục tiêu:

1. **Sinh lộ trình (`POST /api/v1/me/learning-path`)**:
   - `LearningService#generateLearningPath` tải catalog LMS (`GET /lms/courses`) ngoài `@Transactional` (Rule 13), rồi gọi `LearningPersistenceService#saveGeneratedPath` xin khóa `pg_advisory_xact_lock` (`acquireCandidateSkillLock`) **trước khi** đọc `getGapSnapshot(userId)` (loại bỏ TOCTOU; trả `404 NOT_FOUND` nếu chưa chọn mục tiêu).
   - Chuyển lộ trình `ACTIVE` cũ sang `ARCHIVED` (`saveAndFlush` dưới chỉ mục bán phần `uq_learning_paths_one_active_per_user`), lưu lộ trình `ACTIVE` mới kèm `readiness_at_start`, sắp xếp theo **kỹ năng bắt buộc trước, thiếu nhiều giảm dần, mã kỹ năng tăng dần**, chọn **`1–2` khoá phù hợp bậc mỗi kỹ năng** (khử trùng khoá), và đồng bộ trạng thái ban đầu (`PENDING`/`DOING`/`DONE` + `doneAt`) từ `enrollments`. Đạt `100%` sẵn sàng trả `201` với `steps = []`, `completionPercent = 100`, `currentReadiness = 100` và đầy đủ `radarSkills`.
2. **Đọc lộ trình, Radar & Lịch sử (`GET /api/v1/me/learning-path`)**:
   - Dùng `CandidatePublicService#getTargetEvaluation` và `getTargetSummaries` thay cho `getGapSnapshot(userId)` để không bao giờ trả `404` khi `candidate_targets` trống; trả `steps`, `completionPercent`, `readinessAtStart` vs `currentReadiness`, `radarSkills` và `history` (`ARCHIVED`).
   - Trạng thái bước đồng bộ theo `enrollments` khi ghi danh (`PENDING -> DOING`) và đồng bộ (`DONE` + `doneAt`), kèm no-op `@Version` guard trong `LearningPathStep#syncWithEnrollment`.
3. **Tự động lưu trữ khi đổi mục tiêu (`CandidateTargetChangedEvent`)**:
   - `GapAnalysisService#chooseTarget` dùng `saveAndFlush` trong `@Transactional(rollbackFor = Exception.class)` và phát `CandidateTargetChangedEvent` khi đổi mục tiêu; `LearningTargetChangeListener` xử lý đồng bộ thuần DB (không gọi HTTP trong TX) để lưu trữ lộ trình cũ và tạo lộ trình mới.

### 2.2. Flyway (`V59`, `V60`), Direction A (`31,737 B` CSS) & Hướng dẫn Chạy

- **Đánh số lại Flyway (`V45/V46 -> V59/V60`)**: `origin/develop` (`fe0ca68`) đã sử dụng `V1..V58` (`22` prod / `40` dev) với `flyway.out-of-order = false`. Đã xóa `V45`/`V46` cũ và nâng tuần tự lên **`V59__learning_paths.sql`** (**`23` prod**) và **`V60__dev_learning_path_seed.sql`** (**`42` dev**, `ON CONFLICT DO NOTHING`, `SELECT setval(...)`, giữ nguyên `9` seed users và cô lập dữ liệu test cho `candidate1`/`candidate2`).
- **Direction A (`31,737 B` CSS)**: Chấp nhận xóa `learning.css` (`UD`), tái thiết kế `LearningPathSection.tsx` + `CandidateLearningPage.tsx` trên hệ lớp `.rj-*` dùng chung (vòng tròn `%` sẵn sàng, radar 2 lớp `viewBox="0 0 460 320"` `overflow: hidden` + thanh ngang dự phòng khi `< 3` kỹ năng, dòng thời gian bước học, thông báo `100%`, lịch sử `ARCHIVED`, CTA `404` và đồng bộ 2 chiều với `CourseSuggestionsSection.tsx`). Đã xóa 2 ảnh cũ `docs/images/dt-03-learning-path-*.png`.
- **Chạy thử**: Khởi chạy Docker Compose sạch theo mục 1.3; tra cứu mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu văn bản thuần).

### 2.3. Tóm tắt Kiểm chứng & Trạng thái Gate

- **Backend**: **`143` lớp test Surefire, `1,785` Maven tests PASS**, Spotless `658` files clean, SpotBugs `0/0`, Real JDT.LS (`36` files `0/0`) & SpringBoot.LS (`24` files `0/0`), OpenAPI **`93` paths / `109` operations + `4/4` `public-jobs`**.
- **Frontend Direction A**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`80` tệp Vitest, `994` tests x3 (`3/3` PASS, `0 act()`)**, CSS **`31,737 B`** (`<= 31,744 B`), Entry JS **`90,208 B`**, `compute-contrast.mjs` **`149/149`**.
- **Docker E2E (`M3-E2E`)**: **`39/39` suites, `406/406` cases, `3,331/3,331` assertions (`19,882` dòng) PASS** (gồm `test_learning_path.test.mjs` `TC-T1-DT03-01..06`: `6` tests, `130` asserts; các ca API tham chiếu `TC-T1-DT03-01..06`, `TC-T1-DOCS-01..06`, `TC-T2-RBAC-01/04/16`, `TC-T1-DT02-01..05` đều PASS).
- **Docs & Config Sync (`M3-Docs`)**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` **PASS**.
- **Built-in `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `29b928bf` kiểm đủ unauth redirect, `candidate3` CTA -> `5` bước, `candidate1` Direction A `232` `.rj-*`/`0` `.learn-*` + radar 2 lớp + đồng bộ 2 chiều `Ghi danh` + đổi mục tiêu `ARCHIVED`, `candidate2` `DONE` `100%` banner; Batch 2 `d44ab485` R2 `0` lỗi, ma trận `16/16` `320..1920` + zoom `200%` Light/Dark `0` tràn/chồng lấn/cắt nhãn radar, hồi quy 3 trang ứng viên & `/api/docs` `93/109` + `4/4` sạch).
