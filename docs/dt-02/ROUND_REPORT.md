# Báo cáo Tổng kết Round DT-02 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: `[5/11]` Round `DT-02` — Gợi ý môn, khoá học bổ sung trên LMS, ghi danh, theo dõi (`T023D34`, PR thay thế `#40`)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/T023D34-lms-course-enrollment` (cherry-pick `--no-commit a220ecf` trên nền `origin/develop` `1dd95a2`), giữ toàn bộ thay đổi **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**: **ALL PASS** —
  - Backend (`M1` + `M1-Repair`): **PASS** (`142` Surefire test classes, `1,759` Maven tests `0` fail/error/skip, Spotless `640/640`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS `27` files `0/0` & SpringBoot.LS `11` files `0/0`, OpenAPI `92` paths / `107` operations + `4/4` `public-jobs`).
  - Frontend Direction A (`M2` + `M2-Repair`): **PASS** (`lint` `0`, `typecheck` `0`, Prettier `0`, `78/78` Vitest files, `980/980` tests x3 `3/3 PASS`, `0 act()`, đã xoá sạch `learning.css`, Production CSS `gzip -9 = 31,737 B <= 31,744 B`, Entry JS `gzip -9 = 90,235 B <= 105,000 B`, `compute-contrast.mjs` `149/149`).
  - Fresh Docker Stack E2E (`M3-E2E`): **PASS** (`38/38` suites, `400/400` test cases, `3,198/3,198` assertions, `19,265` lines trong `72.60s`, gồm `16.56s` ở `TC-T1-DT02-02` `docker pause rikkei-mock` và `after()` phục hồi mock + dọn Postgres).
  - Docs & Config Sync (`M3-Docs` + `M3-Docs-FinalBrowser`): **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check`).
  - Built-in `/browser`: **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/dt-02/PHASE0_ACK.md`)

- Trước khi sửa bất kỳ tệp nào, toàn bộ văn bản chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `SPEC.md`, `DT-02_T023D34.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), các quy tắc `.claude/rules/` và các skills áp dụng đã được đọc và ghi nhận tại `docs/dt-02/PHASE0_ACK.md`.
- Nhật ký `Re-read:` được nối đầy đủ trước từng Change Group (`M1`, `M3-E2E`, `M2`, `M3-Docs`, `M1-Repair`, `M2-Repair and M3-Docs-Sync`, `M3-Docs-FinalBrowser`) tại mục 4 của `docs/dt-02/PHASE0_ACK.md`.

---

## 2. Hợp nhất `origin/develop` (`1dd95a2`), PR Thay thế `#40` & Dời Flyway `V41/V42 -> V57/V58`

1. **Lý do tạo PR thay thế `#40`**: PR `#40` gốc bị GitHub tự động đóng do quan hệ ancestry với `#41`. Nhánh `feature/T023D34-lms-course-enrollment` được tạo mới từ `origin/develop` (`1dd95a2`), cherry-pick `a220ecf` (`--no-commit`) và giải quyết toàn bộ `61` tệp (`15` `UU` + `46` `A/M`), bảo toàn đầy đủ `HS-01..HS-06`, `AI-02`, `AI-05`.
2. **Dời Flyway tuân thủ R0 / Rule 06**: `origin/develop` (`1dd95a2`) đã chiếm `V1..V56` (`21` prod / `38` dev) với `flyway.out-of-order = false`. Đã xoá `V41`/`V42` cũ, đánh số mới **`V57__learning_course_enrollments.sql`** (`22` prod, 0 cross-module FK) và **`V58__dev_learning_enrollment_seed.sql`** (`40` dev, `10` `skill_course_mappings` + `10` `skill_mappings` cột `source_code` khớp `V3`, có `SELECT setval(...)`, giữ nguyên `9` seed users).
3. **Sửa lỗi & Gia cố Backend (`M1`)**:
   - Tách `LearningPersistenceService` để toàn bộ lời gọi HTTP `ExternalApiClient` (`getCourses(null)`, `enrollCourse`, `getEnrollments`) trong `LearningService` chạy hoàn toàn ngoài `@Transactional` (Rule 13).
   - Bổ sung đối chiếu catalog LMS `GET /lms/courses` trong `suggestCourses` với fallback an toàn (`log.warn`) khi `ExternalUnavailableException`.
   - Dùng `saveAndFlush` bắt `DataIntegrityViolationException` trên `uq_enrollments_user_course` trả `409 ALREADY_ENROLLED` khi ghi danh đồng thời; giữ `400 VALIDATION_ERROR` với cặp `(skillId, lmsCourseId)` sai hoặc `lmsCourseId > 100`.
   - Kẹp điểm `[0.00, 100.00]`, chia raw score `scale = 4`, chỉ ghi minh chứng `LMS` một lần khi khoá hoàn thành có điểm (`score != null`), gỡ `@Repository` trên 2 repository interface, giữ injectable `Clock` và khóa tư vấn phiên PostgreSQL ở `EnrollmentRefreshJob`.
   - Sửa lỗi Gate 2 Challenger (`M1-Repair`): đưa `candidatePublicService.acquireCandidateSkillLock(userId)` (`pg_advisory_xact_lock`), cập nhật `enrollments`, gọi `recordLmsCourseCompletion` và tính `SkillScoreDeltaDto` vào cùng 1 giao dịch nguyên tử trong `LearningPersistenceService#applySyncedSnapshots`, đồng thời thêm no-op `@Version` guard (`Enrollment#applyProgress` trả về `boolean changed`) để không tăng `@Version` dư thừa khi không đổi trạng thái/tiến độ/điểm.
   - `LearningServiceTest` (`20/20`) + `LearningControllerIntegrationTest` (`10/10`) + `LearningMigrationIntegrationTest` (`3/3`) PASS trong tổng **`1,759` Maven tests (`142` Surefire classes)**.

---

## 3. Bảng Kiểm kê Frontend Direction A & Ngân sách CSS (`M2`)

| Tiêu chí kiểm tra | Tệp / Phạm vi | Bằng chứng đo đạc thực tế | Trạng thái |
|---|---|---|---|
| **Xoá CSS legacy & giữ ngân sách** | `frontend/src/features/learning/` | Xoá hoàn toàn `learning.css` (270 dòng legacy); Production CSS `gzip -9` = **`31,737 B`** (`<= 31,744 B`, **`+0 B`** so với `develop`); Entry JS `gzip -9` = **`90,235 B`** (`<= 105,000 B`). | **PASS** |
| **Chuyển sang `.rj-*` primitives** | `CourseSuggestionsSection.tsx`, `CandidateLearningPage.tsx` | Dùng `PageHeader` (`subtitle`), `SectionTitle` (`actions`), `ListSkeleton`, `ErrorState`, `EmptyState` (CTA `/candidate/gap-analysis`), tối đa 2 tầng `.rj-surface-card` -> `.rj-surface-card--inset`, `.rj-alert-*` (`<span>` + `noticeRef` focus), `.rj-badge-*`, `.rj-progress-fill` (`scaleX()`), `formatDisplayDate`. | **PASS** |
| **Sửa Map `lmsCourseId`, `pendingCourseIds` & `skillDeltas`** | `CourseSuggestionsSection.tsx` | Đổi key `enrollments` từ `${skillId}:${lmsCourseId}` sang `lmsCourseId` (khớp `uq_enrollments_user_course`), hiển thị `result.skillDeltas`, bảo vệ double-click bằng `inFlightRef`, quản lý trạng thái đang gửi theo từng khoá qua `pendingCourseIds` và bỏ `.rj-row-between .rj-flex-1` dư thừa (`M2-Repair`). **`0` màu thô, `0` emoji**. | **PASS** |
| **Kiểm thử & Tương phản** | `CourseSuggestionsSection.test.tsx` (`16`), `SharedAppLayout`, `roleUtils` | Vitest **`78/78` files, `980/980` tests x3 PASS (`0 act()`)**; ESLint/TypeScript/Prettier `0` lỗi; `compute-contrast.mjs` **`149/149` PASS**. | **PASS** |

---

## 4. Bảng Kết quả Kiểm chứng Tổng thể & Bước tiếp theo

| Cổng / Công cụ | Kết quả thực tế | Số liệu / Bằng chứng |
|---|---|---|
| **Backend (`mvnw spotless:check spotbugs:check clean test`, SQLFluff, LSP)** | **PASS** | **`1,759` tests (`142` Surefire classes)** `0` fail/error/skip; Spotless `640/640`; SpotBugs `0/0`; SQLFluff `All Finished!`; Real JDT.LS (`27` files, `0/0`) & SpringBoot.LS (`11` files, `0/0`) |
| **OpenAPI Contract** | **PASS** | `/api/api-docs`: **`92` paths / `107` operations**; `/api/api-docs/public-jobs`: **`4` paths / `4` operations** (`+3` paths / `+4` ops `DT-02`) |
| **Frontend (`Vitest x3`, `lint`, `typecheck`, `Prettier`, `build`, `contrast`)** | **PASS** | `lint` `0`, `typecheck` `0`, Prettier `0`, **`980/980` tests (`78` files)** x3 `3/3 PASS` (`0 act()`); CSS **`31,737 B`** gzip (`<= 31,744 B`); JS **`90,235 B`** gzip (`<= 105,000 B`); Contrast **`149/149`** |
| **Fresh Docker Stack E2E (`M3-E2E`)** | **PASS** | **`38/38` suites, `400/400` cases, `3,198/3,198` assertions (`19,265` lines)** PASS trong `72.60s` (gồm `16.56s` `TC-T1-DT02-02` `docker pause rikkei-mock` + `after()` dọn sạch) |
| **Sync & Doc Linters (`M3-Docs`)** | **PASS** | Đã xoá `6` ảnh legacy `docs/images/dt-02-*.png`; `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` đều **PASS** |
| **Built-in `/browser` Verification** | **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** | **`0 console.error`**, **`0 pageerror`**, **`0 HTTP 429`**, **`0 HTTP >= 500`**; Batch 1 (`7abedb86`): unauth `/candidate/learning -> /login`, `EmptyState` (`75` `.rj-*`, `0` `.learn-*`) + CTA `/candidate/gap-analysis` -> `Java Backend Fresher` (`PUT /me/target -> 200`), `/candidate/learning` 100% Direction A (`88` `.rj-*`, `0` `.learn-*`, tiếng Việt đủ dấu, `0` emoji) hiển thị thiếu `DOCKER` (`60 điểm`) + `Docker căn bản` (`LMS-C-DOCKER-01`), `Ghi danh` (`201`) -> `role="status"` nhận focus & `Đã ghi danh` bền sau reload + re-login, `Cập nhật tiến độ` 2 lần liên tiếp (`200`) giữ focus `role="status"`; Batch 2 (`f9685c43`): R2 interactions `0` lỗi, ma trận **`16/16`** `/candidate/learning` (`320..1920` + zoom `200%` `640x450` Light/Dark) `0` tràn ngang & `0` chồng lấn (`headerB_le_h1T=true`), thử `Frontend ReactJS Fresher` kiểm thẻ chưa ghi danh (`LMS-C-REACT-01`) ở `320x900` & `375x900` `0` tràn & `0` chồng lấn, hồi quy `/candidate/{gap-analysis,skills,cvs,profile}` sạch, Swagger UI `/api/docs` (`107` ops) + `/api/api-docs` (`92/107`) + `/api/api-docs/public-jobs` (`4/4`). |
