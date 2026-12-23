# Báo cáo Tổng kết Round AI-02 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: Round AI-02 — AI góp ý và viết CV từ dữ liệu đã xác thực (`T023DBC`, PR `#37`)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/T023DBC-ai-cv-verified-data`, hợp nhất uncommitted trên nền `origin/develop` (`ae1fdd0`), giữ toàn bộ thay đổi **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**: **ALL PASS** —
  - Cổng toàn repo (`Final Gate 1`): `.\check.ps1` **`26/26 PASS`** (`17m33s`), `./check.sh` **`26/26 PASS`** (`19m02s`), Gate 2 Reviewer **PASS**, Gate 2 Challenger **PASS**.
  - Backend (`M1` + `M1-Repair`): **PASS** (`139` test classes, `1,712` Maven tests, Spotless `620/620`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS `23` files `0/0` & SpringBoot.LS `8` files `0/0`, OpenAPI `89` paths / `103` operations + `4/4` `public-jobs`).
  - Frontend Direction A (`M2` + `M2-Repair`): **PASS** (`lint` `0`, `typecheck` `0`, `77/77` Vitest files, `964/964` tests x3 `3/3 PASS`, `0 act()`, Production CSS `gzip -9 = 31,737 B <= 31,744 B`, Entry JS `gzip -9 = 90,110 B <= 105,000 B`, `compute-contrast.mjs` `149/149`).
  - Fresh Docker Stack E2E (`M3-E2E` & `Final Gate 1`): **PASS** (`37/37` suites, `394/394` test cases, `3,116/3,116` assertions, `18,664` lines; `50.06s` M3-E2E / `57.57s` Final Gate 1 tại `:00.133`).
  - Docs & Config Sync (`M3-Docs` + `M3-Docs-FinalBrowser`): **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check`).
  - Built-in `/browser`: **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/ai02/PHASE0_ACK.md`)

- Trước khi sửa bất kỳ tệp nào, toàn bộ văn bản chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `SPEC.md`, `AI-02_T023DBC.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), các quy tắc `.claude/rules/` và các skills áp dụng đã được đọc và ghi nhận tại `docs/ai02/PHASE0_ACK.md`.
- Nhật ký `Re-read:` được nối đầy đủ trước từng Change Group (`M1`, `M2`, `M3-E2E`, `M3-Docs`, `M1-Repair`, `M2-Repair and M3-Docs-Sync`, `M3-Docs-FinalBrowser`) tại mục 4 của `docs/ai02/PHASE0_ACK.md`.

---

## 2. Hợp nhất `origin/develop` (`ae1fdd0`) & Dời Flyway `V39/V40 -> V55/V56`

1. **Nguyên nhân gốc**: `origin/develop` (`ae1fdd0`) đã sử dụng `V1..V54` (`V47/V48` `DG-02`, `V49/V50` `HS-05`, `V51/V52` `HS-04`, `V53/V54` `HS-06`) với `flyway.out-of-order = false`. Giữ `V39/V40` sẽ gây `FlywayValidateException` khi nâng cấp từ `develop`.
2. **Giải pháp tuân thủ R0 / Rule 06**: Xoá `V39__ai_cv_drafts.sql` & `V40__dev_ai_drafts_seed.sql` (chưa merge vào `develop`), giữ nguyên toàn bộ `V1..V54`, đánh số mới **`V55__ai_cv_drafts.sql`** (`21` prod) và **`V56__dev_ai_drafts_seed.sql`** (`38` dev, bổ sung `SELECT setval('ai_drafts_id_seq', COALESCE((SELECT MAX(id) FROM ai_drafts), 1))`, không chạm `candidate_profiles.summary`, `visibility`, hay `portfolio_projects.description`).
3. **Bằng chứng & Sửa lỗi Backend (`M1`)**:
   - Lọc chỉ kỹ năng đã xác thực (`verifiedScore != null`) trong `CandidateCvAiServiceImpl#skillFacts` (loại bỏ kỹ năng tự khai khỏi `CvAiSnapshot` & prompt).
   - Loại bỏ `jobSkills()` khỏi allowlist của `AiFabricationValidator#haystack()` và bổ sung `"React"` vào `TECH_TERMS` để kỹ năng JD ứng viên chưa có vẫn bị gắn cờ `UNSUPPORTED_CLAIM`.
   - Gỡ `@Repository` trên `AiDraftRepository`, bổ sung `LockModeType.PESSIMISTIC_WRITE` (`findByIdAndUserIdForUpdate`) chống race condition single-use (`409 AI_DRAFT_ALREADY_RESOLVED`), thêm mutator hẹp `CandidateProfile#updateSummary`, và gỡ `@Content` override sai trên `AiCvDraftController#history` để OpenAPI sinh `PageResponseAiDraftResponse`.
   - `AiCvDraftMigrationIntegrationTest` (`3/3`) + `AiCvDraftIntegrationTest` (`10/10`) + `AiFabricationValidatorTest` (`11/11`, gồm sửa Challenger cho biên số 4+ chữ số / dấu phẩy thập phân, chuẩn hóa `.NET` cho `ASP.NET`/`VB.NET`, và alias đối xứng) + `AiCvPromptBuilderTest` (`5/5`) đều PASS trong tổng số **`1,712` Maven tests (`139` classes)**.

---

## 3. Bảng Kiểm kê Frontend Direction A & Ngân sách CSS (`M2`)

| Tiêu chí kiểm tra | Tệp / Phạm vi | Bằng chứng đo đạc thực tế | Trạng thái |
|---|---|---|---|
| **Cắt giảm CSS cũ & giữ ngân sách** | `frontend/src/features/candidate/cv.css` | Xoá ~300 dòng `.hs04-ai-*` cũ, chỉ giữ `3` rule tối giản (`.hs04-ai-dialog`, `.hs04-ai-text`, `.hs04-ai-warn`); Production CSS `gzip -9` = **`31,737 B`** (`<= 31,744 B`); Entry JS `gzip -9` = **`90,110 B`** (`<= 105 kB`). | **PASS** |
| **Chuyển sang `.rj-*` primitives** | `AiDraftDialog.tsx`, `MyCvsPage.tsx`, `cvApi.ts` | Dùng `.rj-dialog-backdrop`, `.rj-dialog`, `.rj-dialog-header`, `.rj-alert-danger` (kèm tiền tố `"Lỗi:"`), `.rj-split-console.rj-split-50-50`, `.rj-surface-card*`, `.rj-alert-warning`, `.rj-badge-*`, `.rj-dialog-actions`, `formatDisplayDate`, `useScrollLock`, `handleDialogTabTrap`, `restoreDialogFocus`. | **PASS** |
| **A11y, Focus & Anti-Double-Click** | `AiDraftDialog.tsx`, `MyCvsPage.tsx` | Đóng/abort qua `abortRef`, giữ focus `statusBannerRef` bằng `skipRestoreFocusRef` khi accept, khoá `inFlightRef`, đặt nút `"AI viết giúp"` của `PROJECTS` ngoài `<label>` (`>= 44x44 px` trên mobile), `renderHighlighted` sắp theo độ dài giảm dần + biên số `(?<!\d)...(?!\d)`. **`0` màu thô, `0` `window.confirm`/`alert`, `0` emoji**. | **PASS** |
| **Kiểm thử & Tương phản** | `AiDraftDialog.test.tsx` (`13`), `MyCvsPage.test.tsx` (`17`) | Vitest **`77/77` files, `964/964` tests x3 PASS (`0 act()`)** (gồm sửa Challenger biên từ Unicode / dấu phẩy thập phân và race focus banner trạng thái khi accept liên tiếp); ESLint/TypeScript/Prettier `0` lỗi; `compute-contrast.mjs` **`149/149` PASS**. | **PASS** |

---

## 4. Bảng Kết quả Kiểm chứng Tổng thể & Bước tiếp theo

| Cổng / Công cụ | Kết quả thực tế | Số liệu / Bằng chứng |
|---|---|---|
| **Cổng toàn repo (`.\check.ps1`, `./check.sh`, Gate 2)** | **PASS** | `.\check.ps1` **`26/26 PASS`** (`17m33s`); `./check.sh` **`26/26 PASS`** (`19m02s`); Gate 2 Reviewer **PASS**; Gate 2 Challenger **PASS** |
| **Backend (`mvnw spotless:check spotbugs:check clean test`, SQLFluff, LSP)** | **PASS** | **`1,712` tests (`139` classes)** `0` fail/error/skip; Spotless `620/620`; SpotBugs `0/0`; SQLFluff `All Finished!`; Real JDT.LS (`23` files, `0/0`) & SpringBoot.LS (`8` files, `0/0`) |
| **OpenAPI Contract** | **PASS** | `/api/api-docs`: **`89` paths / `103` operations**; `/api/api-docs/public-jobs`: **`4` paths / `4` operations** |
| **Frontend (`Vitest x3`, `lint`, `typecheck`, `Prettier`, `build`, `contrast`)** | **PASS** | `lint` `0`, `typecheck` `0`, **`964/964` tests (`77` files)** x3 `3/3 PASS` (`0 act()`); CSS **`31,737 B`** gzip (`<= 31,744 B`); JS **`90,110 B`** gzip (`<= 105,000 B`); Contrast **`149/149`** |
| **Fresh Docker Stack E2E (`:00`)** | **PASS** | **`37/37` suites, `394/394` cases, `3,116/3,116` assertions (`18,664` lines)** PASS (`50.06s` M3-E2E; `57.57s` Final Gate 1 tại `:00.133`) |
| **Sync & Doc Linters (`M3-Docs`)** | **PASS** | `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` |
| **Built-in `/browser` Verification** | **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** | **`0 console.error`**, **`0 pageerror`**, **`0 HTTP 429`**, **`0 HTTP >= 500`**; Batch 1 (`535ae13b`): unauth `/candidate/cvs -> /login`, Direction A (`302` `.rj-*`, tiếng Việt đủ dấu, `0` emoji), PDF baseline `38,912 B`, `SUMMARY` `.rj-dialog` 2 cột + `<mark>` `["Kubernetes", "30"]` + lịch sử `V56` + `Tab`/`Shift+Tab` trap + `Escape` focus restore, `Viết lại` (`201`) -> `Bỏ` (`200 DISCARDED`, CV giữ nguyên), `Dùng bản này` #1 (`200`, `role="status"` focus, Preview & PDF `38,912 B -> 39,756 B` `+844 B`) & #2 liên tiếp (`role="status"` giữ focus), `PROJECT` nút `"AI viết giúp"` ngoài `<label>` (`insideLabelCount: 0`), `Bỏ` & `Dùng bản này`; Batch 2 (`984cff6a`): R2 interactions `0` lỗi, ma trận `16/16` `/candidate/cvs` (`320..1920` + `200%` Light/Dark) & `8/8` `.rj-dialog` (`320, 375, 640x450, 1280` Light/Dark) `0` tràn ngang & `0` chồng lấn, hồi quy HS-05/HS-04/HS-06 `0` lỗi, `/api/docs` (`103` opblocks, `89/103` + `4/4`). |
