# PR Description — `[DT-03]` T023D55: Khoảng Thiếu Hụt & Lộ Trình Học Bổ Sung

**Proposed PR Title (copy verbatim)**:

```text
[DT-03] T023D55: Lộ trình học bổ sung từ khoảng thiếu hụt DT-01 và gợi ý khoá học DT-02
```

- **Task Code**: `T023D55` (`DT-03` — `[Đào tạo bổ sung · DT-03] Màn khoảng thiếu hụt và lộ trình bổ sung`)
- **PR**: `[6/11] PR #43` (`feature/T023D55-learning-path` -> `develop`, merged cleanly with `origin/develop` `fe0ca68`, uncommitted)
- **Verification Status**: Backend M1 (`+ M1-ChallengerFix`) **PASS** (`143` classes / `1,785` tests, Spotless `658`, SpotBugs `0/0`, Real LSP `0/0`), Frontend Direction A M2 (`+ M2-ChallengerFix`) **PASS** (`80` files / `994` tests x3 `0 act()`, CSS `31,737 B <= 31,744 B`, JS `90,208 B`, Contrast `149/149`), Fresh Docker E2E M3-E2E **PASS** (`39/39` suites, `406/406` test cases, `3,331/3,331` assertions, `19,882` lines), Docs/Config Sync **PASS**, and **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/dt-03/README.md`](README.md) | **Verification Evidence**: [`docs/dt-03/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/dt-03/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: English

### 1.1. Summary & Architecture

- **Ordered Roadmap Generation (`POST /api/v1/me/learning-path`)**:
  - `LearningService#generateLearningPath` fetches the optional live LMS catalog (`GET /lms/courses`) strictly outside `@Transactional` (Rule 13), then delegates to `LearningPersistenceService#saveGeneratedPath` which acquires `CandidatePublicService#acquireCandidateSkillLock(userId)` (`pg_advisory_xact_lock`) **before** calling `getGapSnapshot(userId)` (eliminating TOCTOU races).
  - Archives any existing `ACTIVE` path (`saveAndFlush` under partial unique index `uq_learning_paths_one_active_per_user`), inserts the new `ACTIVE` `LearningPath` with `readiness_at_start`, orders missing skills (**mandatory first, larger `gap` descending, `skillCode` ascending**), selects **`1–2` level-applicable & catalog-matching courses per skill** (deduplicated across skills), and seeds each step's initial status (`PENDING` / `DOING` / `DONE` + `doneAt`) from `enrollments`.
  - Returns `404 NOT_FOUND` when no target is saved; supports `100%` readiness (`201`, `steps = []`, `completionPercent = 100`, `currentReadiness = 100`, `radarSkills` populated).
- **Progress Tracking, Radar Comparison & History (`GET /api/v1/me/learning-path`)**:
  - Uses `CandidatePublicService#getTargetEvaluation(userId, targetType, targetId)` and batch `getTargetSummaries(targets)` instead of `getGapSnapshot(userId)`, so reading an `ACTIVE` path never fails with `404` when `candidate_targets` is absent.
  - Returns ordered `steps`, `completionPercent`, `readinessAtStart` vs `currentReadiness`, `radarSkills` (`current` vs `required` per target skill), and `ARCHIVED` `history`.
  - Step status synchronizes automatically with `DT-02` `enrollments` (`PENDING` -> `DOING` -> `DONE` + `doneAt`) during enrollment and refresh inside `LearningPersistenceService`, with a `@Version` no-op guard (`LearningPathStep#syncWithEnrollment` returns `boolean changed`).
- **Automatic Target-Change Archival (`CandidateTargetChangedEvent`)**:
  - `GapAnalysisService#chooseTarget` saves via `saveAndFlush` inside `@Transactional(rollbackFor = Exception.class)` and publishes `CandidateTargetChangedEvent` whenever the target changes; `LearningTargetChangeListener#onTargetChanged` handles it synchronously using DB state only (zero external HTTP calls inside TX) to archive the previous `ACTIVE` path and generate a new path for the updated target.

### 1.2. Flyway Renumbering (`V45/V46 -> V59/V60`) & Direction A Redesign

- **Flyway `V45/V46 -> V59/V60`**: `origin/develop` (`fe0ca68`) occupies `V1..V58` (`22` prod / `40` dev) with `flyway.out-of-order: false`. Legacy `V45/V46` were deleted and renumbered sequentially to **`V59__learning_paths.sql`** (`23` prod migrations, zero cross-module physical FKs, `PENDING` status matching repo lint gates, `version` optimistic locking) and **`V60__dev_learning_path_seed.sql`** (`42` dev migrations, `ON CONFLICT DO NOTHING`, `SELECT setval(...)`, `candidate1` `ARCHIVED` `POSITION 2` + `ACTIVE` `POSITION 1` with `0` enrollments/LMS `external_records`, and `candidate2` `ACTIVE` `POSITION 1` `readiness_at_start = 14` with `DOCKER` `DONE` + `COMPLETED` enrollment `92.00` and `0` LMS `external_records`).
- **Frontend Direction A & CSS Budget (`31,737 B <= 31,744 B`)**:
  - Accepted deletion of legacy `frontend/src/features/learning/learning.css` (`UD`) and rebuilt `LearningPathSection.tsx` + `CandidateLearningPage.tsx` on 100% shared `.rj-*` Direction A primitives (`PageHeader`/`SectionTitle`, `ListSkeleton`, `ErrorState`, `EmptyState`, `.rj-surface-card*`, `.rj-metrics-strip`, `.rj-grid-8-4`, `.rj-alert-*`, `.rj-badge-*`, `.rj-progress-track`/`.rj-progress-fill`, `.rj-radar-*`).
  - Added header circular `%` readiness gauge (`role="progressbar"`), 2-layer SVG radar chart (`Hiện tại` vs `Yêu cầu` in `viewBox="0 0 460 320"` with `overflow: hidden` — avoiding `.rj-competency-radar-svg` so mobile/200% zoom has `0` clipping/overflow — plus bar fallback when `< 3` skills and keyboard/click detail box), step actions (`Ghi danh` / `Tiếp tục học`), `100%` completion celebration banner, `Lịch sử lộ trình` (`ARCHIVED`), `404` CTA to `/candidate/gap-analysis`, and 2-way sync (`pathSyncKey`/`suggestionsSyncKey`) with `CourseSuggestionsSection.tsx`.
  - Production CSS `gzip -9` remains **`31,737 B`** (`<= 31,744 B` budget, `+0 B` vs `develop`), Entry JS `gzip -9` = **`90,208 B`** (`<= 105,000 B`), `0` raw color literals, `0` emoji.

### 1.3. How to Run Locally & Sample Data (`V60`)

Start a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- **Sample accounts & `V60` seeds**: Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD`; zero plaintext passwords in PR prose).
- Log in as `candidate1@rikkeijobs.test` (`lms-sv-001`) at `/candidate/learning` (`Khoá học`) to view the seeded `ACTIVE` path (`Java Backend Fresher`, `readinessAtStart = 71%`, `DOCKER` `PENDING`) and `ARCHIVED` history (`Frontend ReactJS Fresher`), or log in as `candidate2@rikkeijobs.test` (`lms-sv-002`) to view a `DONE` step (`100%` path completion).
- Example cURL walkthrough (set `DEV_SEED_PASSWORD` in shell from `README.md` before running):

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"candidate1@rikkeijobs.test\",\"password\":\"${DEV_SEED_PASSWORD}\"}" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])')

curl -s -X PUT http://127.0.0.1:8080/api/v1/me/target \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"positionId":1}'
curl -s -X POST http://127.0.0.1:8080/api/v1/me/learning-path -H "Authorization: Bearer $TOKEN"
curl -s http://127.0.0.1:8080/api/v1/me/learning-path -H "Authorization: Bearer $TOKEN"
```

### 1.4. Live UI Verification & Legacy Screenshot Cleanup

- Removed the `2` obsolete legacy screenshots (`docs/images/dt-03-learning-path-seeded.png` and `docs/images/dt-03-learning-path-generated.png`) and cleared their links from this PR description.
- Live Direction A UI verification via built-in `/browser` against clean Docker `:3000`: **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`):
  - **Batch 1 (`29b928bf`)**: Unauthenticated `/candidate/learning` redirected cleanly to `/login`; `candidate3` `404` CTA to `/candidate/gap-analysis` -> selected `Java Backend Fresher` -> generated `5` mandatory steps sorted by gap descending (`70.00 -> 5.00`); `candidate1` rendered Direction A (`232` `.rj-*`, `0` `.learn-*`), `71%` readiness ring, `ARCHIVED` history (`20%`), 2-layer radar (`required` dashed vs `current` solid), 1st click set `aria-pressed="true"` + populated detail box (`onFocus`+`onClick` conflict fixed), 2nd click toggled `"false"`, switching target moved old path to `ARCHIVED`, clicking `Ghi danh` synced 2-way to `Đang học 0%` + `Đã ghi danh`; `candidate2` rendered `DONE` `100%` + celebration banner. *(Honest non-blocking observation: activating a radar vertex solely via `Enter`/`Space` without mouse hover toggles `aria-pressed="true"`, while `.rj-radar-detail-box` does not auto-populate until hover.)*
  - **Batch 2 (`d44ab485`)**: Full R2 interactions `0` errors; **`16/16` PASS** viewport/theme matrix (`320..1920` + `200%` zoom `640x450`, Light & Dark) with `0` horizontal overflow, `0` overlap across header/`<h1>`/cards/`%` ring/step badges, and `0` clipping/overflow on Radar SVG labels at `320/375px`; regressions on `/candidate/gap-analysis`, `/candidate/cvs`, `/candidate/profile` clean; Swagger UI `/api/docs` exposed `93` paths / `109` ops + `4/4` `public-jobs`.

### 1.5. LMS Acceptance Checklist (`DT-03_T023D55.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| Generate path -> step order matches rule (mandatory first, larger gap first, 1–2 courses/skill) | **PASS** — `LearningServiceTest` (`24`), `LearningControllerIntegrationTest` (`18`), E2E `TC-T1-DT03-01..02` (`test_learning_path.test.mjs`) |
| Complete course in mock -> step becomes `DONE`, `%` rises | **PASS** — `LearningControllerIntegrationTest`, `LearningPathSection.test.tsx` (`12`), `CandidateLearningPage.test.tsx` (`1`), E2E `TC-T1-DT03-03` |
| Radar shows 2 layers: current vs required | **PASS** — `radarSkills` DTO (`TC-T1-DT03-01`) + 2-layer `<polygon data-layer="required">` and `<polygon data-layer="current">` (`LearningPathSection.test.tsx`), **`HOST-VERIFIED PASS (29b928bf, d44ab485)`** |
| Switch target -> old path archived, new path created | **PASS** — `CandidateTargetChangedEvent` + `LearningTargetChangeListener` (`LearningControllerIntegrationTest`), E2E `TC-T1-DT03-04`, **`HOST-VERIFIED PASS (29b928bf)`** |
| PR to `develop`: run guide, sample data, OpenAPI updated, UI check | **PASS** — Run guide, `V60` sample data (zero secrets), OpenAPI **`93/109` + `4/4`** (`TC-T1-DOCS-01..06`), `2` legacy screenshots removed, **`HOST-VERIFIED PASS (29b928bf, d44ab485)`** |

### 1.6. OpenAPI & Verification Summary

- **OpenAPI (`dev` profile only)**: **`93` paths / `109` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (adds `POST /api/v1/me/learning-path` and `GET /api/v1/me/learning-path`).
- **Backend**: **`143` Surefire test classes, `1,785` Maven tests PASS** (`0` failures/errors/skipped), Spotless `658` files clean, SpotBugs `0/0`, Real JDT.LS (`36` files, `0/0`) & SpringBoot.LS (`24` files, `0/0`).
- **Frontend**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`80` Vitest files, `994` tests x3 (`3/3` PASS, `0 act()`)**, Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`, `+0 B` vs `develop`), Entry JS `gzip -9 = 90,208 B` (`<= 105,000 B`), `compute-contrast.mjs` `149/149`.
- **Docker E2E (`M3-E2E`)**: **`39/39` suites, `406/406` test cases, `3,331/3,331` assertions (`19,882` lines) PASS**, including `e2e/tier1-features/test_learning_path.test.mjs` (`TC-T1-DT03-01..06`, `6` tests, `130` asserts) and API-only reference checks `TC-T1-DT03-01..06`, `TC-T1-DOCS-01..06`, `TC-T2-RBAC-01/04/16`, `TC-T1-DT02-01..05`.
- **Built-in `/browser` (`29b928bf`, `d44ab485`)**: **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `29b928bf` unauth redirect, `candidate3` 404 CTA -> 5-step path, `candidate1` Direction A `232` `.rj-*`/`0` `.learn-*`, 2-layer radar click toggle + 2-way `Ghi danh` sync + target switch `ARCHIVED`, `candidate2` `DONE` `100%` banner; Batch 2 `d44ab485` R2 `0` errors, `16/16` matrix `320..1920` + `200%` Light/Dark `0` overflow/overlap/radar clipping, candidate regression pages & `/api/docs` `93/109` + `4/4` clean).
- **Doc & Config Sync Gates**: `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` **PASS**.

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan Nghiệp Vụ & Kiến Trúc

- **Sinh lộ trình có thứ tự (`POST /api/v1/me/learning-path`)**: `LearningService#generateLearningPath` tải catalog LMS (`GET /lms/courses`) bên ngoài `@Transactional` (Rule 13), rồi gọi `LearningPersistenceService#saveGeneratedPath` xin khóa `pg_advisory_xact_lock` (`acquireCandidateSkillLock`) **trước khi** đọc `getGapSnapshot(userId)` để loại bỏ race condition TOCTOU; lưu trữ lộ trình `ACTIVE` cũ (`ARCHIVED`), tạo lộ trình `ACTIVE` mới kèm `readiness_at_start`, sắp xếp theo **kỹ năng bắt buộc trước, thiếu nhiều điểm giảm dần, mã kỹ năng tăng dần**, chọn **`1–2` khoá phù hợp bậc mỗi kỹ năng** (khử trùng giữa các kỹ năng), đồng bộ trạng thái ban đầu từ `enrollments`. Chưa chọn mục tiêu trả `404 NOT_FOUND`; đạt `100%` trả `201` với `steps = []`, `completionPercent = 100`, `currentReadiness = 100` và đầy đủ `radarSkills`.
- **Theo dõi tiến độ, Radar 2 lớp & Lịch sử (`GET /api/v1/me/learning-path`)**: Dùng `CandidatePublicService#getTargetEvaluation` và `getTargetSummaries` thay cho `getGapSnapshot(userId)` nên không bao giờ trả `404` khi `candidate_targets` trống; trả các bước kèm `completionPercent`, `readinessAtStart` so với `currentReadiness`, `radarSkills` (`Hiện tại` vs `Yêu cầu`) và `history` (`ARCHIVED`). Trạng thái bước tự động đồng bộ `PENDING -> DOING -> DONE` (+ `doneAt`) kèm no-op `@Version` guard (`LearningPathStep#syncWithEnrollment`).
- **Tự động lưu trữ khi đổi mục tiêu (`CandidateTargetChangedEvent`)**: `GapAnalysisService#chooseTarget` dùng `saveAndFlush` trong `@Transactional(rollbackFor = Exception.class)` và phát `CandidateTargetChangedEvent`; `LearningTargetChangeListener` dùng thuần dữ liệu DB (0 HTTP trong TX) để chuyển lộ trình cũ sang `ARCHIVED` và tạo lộ trình mới.

### 2.2. Dời Flyway (`V59/V60`), Direction A (`31,737 B` CSS) & Hướng Dẫn Chạy

- **Flyway `V45/V46 -> V59/V60`**: Nâng lên **`V59__learning_paths.sql`** (`23` prod migrations, 0 khóa ngoại chéo module, trạng thái `PENDING` hợp lệ với gate quét code) và **`V60__dev_learning_path_seed.sql`** (`42` dev migrations, `ON CONFLICT DO NOTHING`, `SELECT setval(...)`, giữ an toàn dữ liệu cho `candidate1` và `candidate2`).
- **Giao diện Direction A**: Xóa sạch `learning.css` (`UD`), tái thiết kế `LearningPathSection.tsx` và `CandidateLearningPage.tsx` trên hệ lớp `.rj-*` dùng chung: vòng tròn `%` sẵn sàng (`role="progressbar"`), biểu đồ radar 2 lớp (`viewBox="0 0 460 320"`, `overflow: hidden`, có thanh ngang dự phòng khi `< 3` kỹ năng và hộp chi tiết theo bàn phím/click), nút `Ghi danh` / `Tiếp tục học`, thông báo chúc mừng `100%`, lịch sử `ARCHIVED`, CTA `404` về `/candidate/gap-analysis` và đồng bộ 2 chiều với `CourseSuggestionsSection.tsx`. CSS Production `gzip -9 = 31,737 B` (`<= 31,744 B`, `+0 B` so với `develop`), Entry JS `90,208 B` (`<= 105,000 B`), `0` màu thô, `0` emoji.
- **Cách chạy & dữ liệu mẫu**: Khởi chạy Docker Compose theo lệnh ở mục 1.3; tra cứu tài khoản và mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không ghi mật khẩu văn bản thuần trong tài liệu). Đăng nhập `candidate1@rikkeijobs.test` (`lms-sv-001`) hoặc `candidate2@rikkeijobs.test` (`lms-sv-002`) tại `/candidate/learning` hoặc gọi `/api/v1/me/learning-path`.
- **Ảnh legacy & Trạng thái kiểm chứng**: Đã xóa 2 ảnh giao diện cũ (`docs/images/dt-03-learning-path-seeded.png`, `docs/images/dt-03-learning-path-generated.png`). Backend **`143` classes / `1,785` tests PASS** (gồm `M1-ChallengerFix`, Spotless `658`, SpotBugs `0/0`, Real LSP `0/0`, OpenAPI **`93` paths / `109` ops + `4/4` `public-jobs`**); Frontend **`80` files / `994` tests x3 (`0 act()`, gồm `M2-ChallengerFix`)**, CSS **`31,737 B`**, Contrast **`149/149`**; Fresh Docker E2E **`39/39` suites / `406/406` test cases / `3,331/3,331` assertions (`19,882` dòng)** PASS (gồm `test_learning_path.test.mjs` `TC-T1-DT03-01..06` `6` tests / `130` asserts và các ca tham chiếu `TC-T1-DOCS-01..06`, `TC-T2-RBAC-01/04/16`, `TC-T1-DT02-01..05`); Docs/Config Sync **PASS**; Antigravity built-in `/browser` **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `29b928bf`: unauth -> `/login`, `candidate3` CTA -> `5` bước giảm dần `70.00 -> 5.00`, `candidate1` Direction A `232` `.rj-*`/`0` `.learn-*` + vòng `71%` + `ARCHIVED` `20%` + Radar 2 lớp click 1/2 `aria-pressed` + đổi mục tiêu `ARCHIVED` + `Ghi danh` đồng bộ 2 chiều, `candidate2` `DONE` `100%` + banner; lưu ý nhỏ không chặn: nhấn `Enter`/`Space` không hover bật `aria-pressed="true"` nhưng `.rj-radar-detail-box` chưa tự điền tới khi hover; Batch 2 `d44ab485`: R2 `0` lỗi, ma trận `16/16` `320..1920` + zoom `200%` Light/Dark `0` tràn/chồng lấn/cắt nhãn Radar, hồi quy các trang ứng viên & Swagger UI `93/109` + `4/4` sạch).
