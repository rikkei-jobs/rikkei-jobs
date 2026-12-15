# Báo cáo Tổng kết Round DT-03 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: `[6/11]` PR `#43` — Round `DT-03` (`T023D55`: Màn khoảng thiếu hụt và lộ trình bổ sung)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/T023D55-learning-path` (hợp nhất sạch trên nền `origin/develop` `fe0ca68`), giữ toàn bộ thay đổi **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**: **ALL PASS** —
  - Backend (`M1` + `M1-ChallengerFix`): **PASS** (`143` lớp test Surefire, `1,785` Maven tests `0` fail/error/skip, Spotless `658` files clean, SpotBugs `0/0`, Real JDT.LS `36` files `0/0` & SpringBoot.LS `24` files `0/0`, OpenAPI `93` paths / `109` operations + `4/4` `public-jobs`).
  - Frontend Direction A (`M2` + `M2-ChallengerFix`): **PASS** (`80` tệp Vitest, `994` tests x3 `3/3 PASS`, `0 act()`, đã xóa sạch `learning.css`, Production CSS `gzip -9 = 31,737 B <= 31,744 B`, Entry JS `gzip -9 = 90,208 B <= 105,000 B`, `compute-contrast.mjs` `149/149`).
  - Fresh Docker Stack E2E (`M3-E2E`): **PASS** (`39/39` suites, `406/406` test cases, `3,331/3,331` assertions, `19,882` lines; gồm `test_learning_path.test.mjs` `TC-T1-DT03-01..06` `6` tests / `130` asserts và các ca tham chiếu `TC-T1-DOCS-01..06`, `TC-T2-RBAC-01/04/16`, `TC-T1-DT02-01..05`).
  - Docs & Config Sync (`M3-Docs` + `M3-Docs-E2ESync` + `M3-Docs-ChallengerSync` + `M3-Docs-BrowserPass`): **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check`).
  - Built-in `/browser`: **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/dt-03/PHASE0_ACK.md`)

- Toàn bộ văn bản chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `DT-03_T023D55.md`, `SPEC.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), các quy tắc `.claude/rules/` và kỹ năng áp dụng đã được đọc và ghi nhận tại `docs/dt-03/PHASE0_ACK.md`.
- Nhật ký `Re-read:` đã bổ sung đầy đủ cho từng Change Group (`M1`, `M2`, `M3-Docs`, `M3-Docs-E2ESync`, `M1-ChallengerFix`, `M2-ChallengerFix`, `M3-Docs-ChallengerSync`, `M3-Docs-BrowserPass`) tại mục 4 của `docs/dt-03/PHASE0_ACK.md`.

---

## 2. Hợp nhất `origin/develop` (`fe0ca68`), Dời Flyway `V45/V46 -> V59/V60` & Gia cố Backend (`M1`)

1. **Dời Flyway (`V45/V46 -> V59/V60`)**: `origin/develop` (`fe0ca68`) đã chiếm `V1..V58` (`22` prod / `40` dev) với `flyway.out-of-order = false`. Đã xóa `V45`/`V46` cũ, đánh số mới **`V59__learning_paths.sql`** (`23` prod, 0 khóa ngoại chéo module, chỉ mục bán phần `uq_learning_paths_one_active_per_user`, trạng thái `PENDING` tuân thủ gate quét source) và **`V60__dev_learning_path_seed.sql`** (`42` dev, `ON CONFLICT DO NOTHING`, `SELECT setval(...)`, giữ nguyên `9` seed users, cô lập seed cho `candidate1` và `candidate2`).
2. **Tuân thủ Rule 13 & Rule 14**:
   - `LearningService` giữ `0` `@Transactional` và `0` repository field; tải catalog LMS ngoài TX rồi gọi `LearningPersistenceService#saveGeneratedPath` xin `pg_advisory_xact_lock` trước khi đọc `getGapSnapshot(userId)` (chống TOCTOU).
   - `CandidatePublicService` bổ sung `getTargetEvaluation` và `getTargetSummaries` để `GET /api/v1/me/learning-path` không bao giờ trả `404` khi `candidate_targets` trống; `GapAnalysisService#chooseTarget` phát `CandidateTargetChangedEvent` để `LearningTargetChangeListener` tự động lưu trữ lộ trình cũ và tạo lộ trình mới thuần DB (0 HTTP trong TX).
   - `LearningPathStep#syncWithEnrollment` kiểm soát `@Version` bằng cờ `boolean changed`; gỡ `@Repository` trên 2 repository interface.
   - **Khắc phục Gate 2 Challenger (`M1-ChallengerFix`)**: Bổ sung `candidatePublicService.acquireCandidateSkillLock(userId)` trong `LearningPersistenceService#saveNewEnrollment` (kèm kiểm chứng `InOrder` trong `LearningServiceTest`) và xóa sạch tệp rác Eclipse/JDT (`backend/.classpath`, `backend/.project`, `backend/.settings/`).
3. **OpenAPI & Tests**: `/api/api-docs` đạt **`93` paths / `109` operations** + `4/4` `public-jobs`; toàn bộ **`143` lớp test Surefire / `1,785` Maven tests PASS** (`LearningServiceTest` `24`, `LearningControllerIntegrationTest` `18`, `LearningPathMigrationIntegrationTest` `3`).

---

## 3. Bảng Kiểm kê Nâng cấp Giao diện Cũ -> Direction A `.rj-*` (`M2`)

| Hạng mục nâng cấp | Giao diện cũ (`392416c`) | Giao diện mới Direction A (`M2`) | Trạng thái |
|---|---|---|---|
| **Stylesheet feature & ngân sách CSS** | `learning.css` (palette xanh dương cũ, font nhỏ `< 12px`, Paper UI nhiều tầng) | Chấp nhận xóa hoàn toàn `learning.css` (`UD`), dùng 100% lớp `.rj-*` dùng chung; Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`, `+0 B` vs `develop`), Entry JS `90,208 B` | **PASS** |
| **Vòng tròn `%` sẵn sàng & Header** | Thẻ thống kê phẳng đơn giản | Inline SVG circular gauge (`role="progressbar"`, `stroke="--rj-color-positive-fill"` trên `--rj-color-track-bg`), `PageHeader`/`SectionTitle`, `.rj-metrics-strip`, `.rj-progress-track`/`.rj-progress-fill` (`scaleX()`) | **PASS** |
| **Biểu đồ Radar 2 lớp** | Chưa có radar 2 lớp chống cắt trên mobile | Radar SVG 2 lớp (`Hiện tại` vs `Yêu cầu`) dùng `viewBox="0 0 460 320"` và `overflow: hidden` (không dùng `.rj-competency-radar-svg`), tách riêng `selectedRadarSkillId`/`hoveredRadarSkillId`/`focusedRadarSkillId` tránh xung đột `onFocus`+`onClick`, nhãn `Thiếu X điểm`, thanh ngang dự phòng khi `< 3` kỹ năng | **PASS** |
| **Dòng thời gian bước học, Lịch sử & Đồng bộ 2 chiều** | Chưa đồng bộ 2 chiều với `CourseSuggestionsSection`; thiếu banner `100%` / lịch sử `ARCHIVED` | Nút `Ghi danh` (`PENDING`), `Tiếp tục học` (`DOING`), `doneAt` (`DONE`), banner chúc mừng `100%`, `Lịch sử lộ trình` (`ARCHIVED`), CTA `404` -> `/candidate/gap-analysis`, `flex: 1 1 16rem` / `13rem` chống ép co/đè badge ở `320/375px`, đồng bộ 2 chiều qua `pathSyncKey`/`suggestionsSyncKey` trong `CandidateLearningPage.tsx` | **PASS** |
| **Ảnh legacy & Kiểm thử FE** | Còn 2 ảnh cũ `docs/images/dt-03-learning-path-{seeded,generated}.png` | Đã xóa 2 ảnh legacy trên disk; Vitest **`80` files / `994` tests x3 PASS (`0 act()`)**, `compute-contrast.mjs` **`149/149`** | **PASS** |

---

## 4. Bảng Kết quả Kiểm chứng Tổng thể & Bước tiếp theo

| Cổng / Công cụ | Kết quả thực tế | Số liệu / Bằng chứng |
|---|---|---|
| **Backend (`mvnw spotless:check spotbugs:check clean test`, LSP)** | **PASS** | **`1,785` tests (`143` Surefire classes)** `0` fail/error/skip; Spotless `658` files clean; SpotBugs `0/0`; Real JDT.LS (`36` files, `0/0`) & SpringBoot.LS (`24` files, `0/0`) |
| **OpenAPI Contract** | **PASS** | `/api/api-docs`: **`93` paths / `109` operations**; `/api/api-docs/public-jobs`: **`4` paths / `4` operations** |
| **Frontend (`Vitest x3`, `build`, `contrast`)** | **PASS** | **`994` tests (`80` files)** x3 `3/3 PASS` (`0 act()`); CSS **`31,737 B`** gzip (`<= 31,744 B`); JS **`90,208 B`** gzip (`<= 105,000 B`); Contrast **`149/149`** |
| **Sync & Doc Linters (`M3-Docs`)** | **PASS** | Đã xóa `2` ảnh legacy `docs/images/dt-03-learning-path-*.png`; `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` đều **PASS** |
| **Fresh Docker Stack E2E (`M3-E2E`)** | **PASS** | **`39/39` suites, `406/406` cases, `3,331/3,331` assertions (`19,882` lines)** PASS; gồm `test_learning_path.test.mjs` (`TC-T1-DT03-01..06`, `6` tests / `130` asserts) và các ca API tham chiếu `/browser`: `TC-T1-DT03-01..06`, `TC-T1-DOCS-01..06`, `TC-T2-RBAC-01/04/16`, `TC-T1-DT02-01..05` |
| **Built-in `/browser` Verification** | **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** | **`0 console.error`**, **`0 pageerror`**, **`0 HTTP 429`**, **`0 HTTP >= 500`**; Batch 1 (`29b928bf`): unauth `/candidate/learning -> /login`; `candidate3` `404` CTA `/candidate/gap-analysis` -> chọn `Java Backend Fresher` -> sinh `5` bước bắt buộc giảm dần (`70.00 -> 5.00`); `candidate1` Direction A (`232` `.rj-*`, `0` `.learn-*`), vòng `71%`, lịch sử `ARCHIVED` `20%`, Radar 2 lớp (`required` nét đứt vs `current` nét liền), click 1 bật `aria-pressed="true"` + hộp chi tiết (hết xung đột `onFocus`+`onClick`), click 2 tắt `"false"`, đổi mục tiêu đưa lộ trình cũ vào `ARCHIVED`, bấm `Ghi danh` đồng bộ 2 chiều sang `Đang học 0%` + `Đã ghi danh`; `candidate2` `DONE` `100%` + banner chúc mừng (quan sát nhỏ không chặn: kích hoạt đỉnh Radar chỉ bằng `Enter`/`Space` không hover chuột bật `aria-pressed="true"` nhưng `.rj-radar-detail-box` không tự điền nội dung tới khi hover); Batch 2 (`d44ab485`): R2 interactions `0` lỗi, ma trận **`16/16` PASS** (`320..1920` + zoom `200%` `640x450`, Light & Dark) `0` tràn ngang, `0` chồng lấn header/`<h1>`/thẻ/vòng `%`/badge bước, `0` cắt/tràn nhãn Radar SVG ở `320/375px`, hồi quy `/candidate/{gap-analysis,cvs,profile}` sạch, Swagger UI `/api/docs` `93` paths / `109` ops + `4/4` `public-jobs` |
