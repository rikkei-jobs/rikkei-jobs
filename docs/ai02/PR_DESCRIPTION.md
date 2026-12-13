# PR Description — `[AI-02]` T023DBC: AI viết Giới thiệu và mô tả dự án từ dữ liệu hồ sơ đã xác thực

**Proposed PR Title (copy verbatim)**:

```text
[AI-02] T023DBC: add verified-profile AI CV draft writing with anti-fabrication checks
```

- **Task Code**: `T023DBC` (`AI-02` — AI góp ý và viết CV từ dữ liệu đã xác thực)
- **PR**: `#37` (`feature/T023DBC-ai-cv-verified-data` -> `develop`, reconciled uncommitted onto `origin/develop` `ae1fdd0`)
- **Verification Status**: **ALL PASS** — M1, M2, M3-E2E, Doc/Config Gates, Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`), Gate 2 Reviewer/Challenger **PASS**, and **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/ai02/README.md`](README.md) | **Verification Evidence**: [`docs/ai02/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/ai02/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: English

### 1.1. Summary

Candidates can now ask AI to draft free-text CV sections (**`SUMMARY`** / `Giới thiệu` and **`PROJECT`** / `Mô tả dự án`) strictly from verified profile data without modifying their CV until they explicitly click **"Dùng bản này"**:

- **Verified-Data Snapshot & JD Emphasis (`POST /api/v1/cvs/{id}/ai-write`)**: `ai` fetches an immutable `CvAiSnapshot` from `candidate` via `CandidateCvAiService#buildSnapshot` containing **verified skills only** (`verifiedScore != null`; self-declared-only skills are excluded), portfolio projects, IOC internships, educations, and certificates, with zero PII (`email`, `phone`, `address`, `fullName`). Optional `jobId` reads open JD required skills via `JobQueryService#getOpenJob` (`DRAFT`/expired JDs return `404`). `AiCvPromptBuilder` strips control chars and fences untrusted data with `<<< >>>`.
- **Candidate-Only Anti-Fabrication Validator (`AiFabricationValidator`)**: Post-validates generated text strictly against candidate-owned verified facts (`jobSkills()` excluded from the allowlist so unprofiled JD skills still trigger `UNSUPPORTED_CLAIM`; `reactjs`/`react` normalized), flagging unknown technologies (`UNSUPPORTED_CLAIM`) and unsourced numbers (`NUMERIC_CLAIM`).
- **Single-Use Pessimistic Locking & Narrow Mutators (`accept` / `discard`)**: Both endpoints acquire `LockModeType.PESSIMISTIC_WRITE` (`AiDraftRepository#findByIdAndUserIdForUpdate`) inside `@Transactional(rollbackFor = Exception.class)` so concurrent or replayed resolves return `409 AI_DRAFT_ALREADY_RESOLVED`. `accept` uses `CandidateProfile#updateSummary` (`SUMMARY`) or updates only `portfolio_projects.description` (`PROJECT`); `discard` leaves CV/profile untouched.
- **History & RBAC (`GET /api/v1/cvs/{id}/ai-drafts`)**: 1-based paginated history (`size` `1..100`, newest first) preserving all `DRAFT`, `ACCEPTED`, and `DISCARDED` entries plus `currentText`. All 4 endpoints enforce `@PreAuthorize("hasRole('CANDIDATE')")`, `RoutePolicyRegistry` section 12, and `404 NOT_FOUND` on foreign IDs.

### 1.2. Merge Reconciliation, Flyway Renumbering & Direction A Redesign

- **`origin/develop` (`ae1fdd0`) Reconciliation & `V39/V40 -> V55/V56`**: Deleted `V39`/`V40` and created **`V55__ai_cv_drafts.sql`** (`21` prod) and **`V56__dev_ai_drafts_seed.sql`** (`38` dev, with `SELECT setval(...)` and zero edits to `candidate_profiles.summary`, `visibility`, or `portfolio_projects.description`), preserving `HS-05` (`V49/V50`), `HS-04` (`V51/V52`), and `HS-06` (`V53/V54`) with `flyway.out-of-order = false`. Resolved all `10` `UU` conflicts across backend, frontend, and E2E, and removed `@Content` override on `AiCvDraftController#history` so OpenAPI generates `PageResponseAiDraftResponse`.
- **Frontend Direction A & Hard CSS Budget (`<= 31,744 B` gzip)**: Removed ~300 lines of legacy `.hs04-ai-*` CSS from `cv.css` (keeping only 3 minimal rules), refactored `AiDraftDialog.tsx` and `MyCvsPage.tsx` onto shared `.rj-*` primitives (`.rj-dialog*`, `.rj-split-console.rj-split-50-50`, `.rj-surface-card*`, `.rj-alert-*` with `"Lỗi:"` prefix, `.rj-badge-*`, `useScrollLock`, `handleDialogTabTrap`, `restoreDialogFocus`, `skipRestoreFocusRef`, `inFlightRef`, `abortRef`, Unicode word & numeric boundary regexes), and placed `"AI viết giúp"` project triggers outside `<label>` (`>= 44x44 px` mobile tap target). Production CSS `gzip -9` = **`31,737 B`** (`<= 31,744 B`), Entry JS `gzip -9` = **`90,110 B`** (`<= 105 kB`).

### 1.3. How to Run Locally & Sample Data (`V56`)

Start a clean Docker Compose stack with `--env-file .env.example` (`AI_PROVIDER=mock` enabled by default):

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- **Sample accounts & V56 seeds**: Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD`; zero plaintext passwords in PR prose). Log in as `candidate1@rikkeijobs.test` -> **CV của tôi** (`/candidate/cvs`) -> click **"AI viết giúp"** on `Giới thiệu` or a project item. `V56` seeds 2 historical drafts for `candidate1`: `ACCEPTED` `SUMMARY` (`Kubernetes` warning) on `hs04-dev-cand1-backend-token-01` and `DISCARDED` `PROJECT` (`500` warning) on `hs04-dev-cand1-frontend-token-02`.

### 1.4. Screenshots & Live `/browser` Evidence

Live Direction A behavior verified on Docker `:3000` (**`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`**, `302` `.rj-*` classes, `16/16` page matrix & `8/8` dialog matrix `0` overflow/overlap, `SUMMARY` `<mark>` `["Kubernetes", "30"]`, `Dùng bản này` PDF `38,912 B -> 39,756 B` `+844 B`, `PROJECT` `insideLabelCount: 0`, `/api/docs` `103` opblocks); reference screenshots checked in under `docs/images/`:

![AI compare dialog](../images/ai02-ai-dialog.png)

![CV builder with AI trigger](../images/ai02-cv-builder.png)

![CV preview after accept](../images/ai02-after-accept.png)

### 1.5. LMS Acceptance Checklist

| LMS Acceptance Criterion (`AI-02_T023DBC.md`) | Verified Result |
|---|---|
| `AI_PROVIDER=mock` runs end-to-end | **PASS** — `AiCvDraftIntegrationTest` (`10/10`), E2E `test_ai_cv_drafts.test.mjs` (`5/5`), and `/browser` Batch 1 (`535ae13b`) |
| Mock returns unprofiled skill -> triggers warning | **PASS** — `Kubernetes` (`UNSUPPORTED_CLAIM`) & `30%` (`NUMERIC_CLAIM`) flagged in API & highlighted `<mark>` in UI; unprofiled JD & self-declared skills excluded from allowlist |
| "Dùng bản này" changes CV; "Bỏ" keeps CV unchanged | **PASS** — `SUMMARY` accept updates preview & PDF (`38,912 B -> 39,756 B` `+844 B`); `PROJECT` & `SUMMARY` discard leave CV byte-identical; replay returns `409` |
| History stores all drafts | **PASS** — `GET /api/v1/cvs/{id}/ai-drafts` stores `DRAFT`, `ACCEPTED`, `DISCARDED` newest-first including `V56` seed rows |
| PR into `develop`: run steps, sample data, screenshots, OpenAPI updated | **PASS** — `V55/V56` run guide + `README.md` account ref (zero plaintext passwords), `89` paths / `103` ops + `4/4` `public-jobs`, `docs/images/ai02-*.png`, and `/browser` `HOST-VERIFIED PASS` |

### 1.6. OpenAPI & Verification Summary

- **Repository Gates & Reviews**: `.\check.ps1` **`26/26 PASS`** (`17m33s`), `./check.sh` **`26/26 PASS`** (`19m02s`), Gate 2 Reviewer **PASS**, Gate 2 Challenger **PASS**.
- **OpenAPI (`dev` profile only)**: **`89` paths / `103` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`4` new `AI-02` routes).
- **Backend**: **`139` test classes, `1,712` Maven tests PASS** (`0` fail/error/skip, including Gate 2 Challenger validator fixes for 4+ digit/decimal-comma boundaries and `.NET` normalization), Spotless `620/620`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS (`23` files, `0/0`) & SpringBoot.LS (`8` files, `0/0`).
- **Frontend**: `lint` `0`, `typecheck` `0`, **`77/77` Vitest files, `964/964` tests x3 (3/3 PASS)** (`0 act()`, including Gate 2 Challenger highlight boundary and status-banner focus-race fixes), Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`), Entry JS `gzip -9 = 90,110 B` (`<= 105,000 B`), `compute-contrast.mjs` `149/149`.
- **Fresh Docker E2E (`:00`)**: **`37/37` suites, `394/394` test cases, `3,116/3,116` assertions (`18,664` lines)** ALL PASS (`50.06s` M3-E2E; `57.57s` Final Gate 1 at `:00.133`; `test_ai_cv_drafts.test.mjs` + `test_openapi_docs.test.mjs`).
- **Sync & Doc Linters**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all PASS.
- **Built-in `/browser` (`535ae13b`, `984cff6a`)**: **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** — `0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; unauth `/candidate/cvs -> /login`; Direction A (`302` `.rj-*`, `0` emoji); `16/16` `/candidate/cvs` & `8/8` `.rj-dialog` responsive/zoom/theme matrices (`0` overflow/overlap); `SUMMARY` `<mark>` `["Kubernetes", "30"]`, `V56` history, `Tab`/`Shift+Tab` trap, `Escape` focus restore, `Viết lại -> Bỏ -> Dùng bản này` #1 (`role="status"` focus, PDF `38,912 B -> 39,756 B` `+844 B`) & #2 consecutive accept; `PROJECT` `"AI viết giúp"` outside `<label>` (`insideLabelCount: 0`); HS-05/HS-04/HS-06 regressions `0` errors; `/api/docs` (`103` opblocks, `89/103` + `4/4`).

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan & Các Điểm Đã Xử Lý

- **Nghiệp vụ `AI-02` (`/candidate/cvs`)**: Cho phép ứng viên gọi AI viết nháp mục `Giới thiệu` (`SUMMARY`) và `Mô tả dự án` (`PROJECT`) chỉ từ dữ liệu hồ sơ đã xác thực (`verifiedScore != null`, loại bỏ kỹ năng tự khai và PII; hỗ trợ nhấn mạnh kỹ năng JD mở qua `JobQueryService#getOpenJob`). `AiFabricationValidator` chỉ đối chiếu trên dữ kiện ứng viên (không đưa `jobSkills()` vào allowlist) để gắn cờ `UNSUPPORTED_CLAIM` và `NUMERIC_CLAIM`. `accept`/`discard` khóa bi quan `PESSIMISTIC_WRITE` (`409 AI_DRAFT_ALREADY_RESOLVED` khi xử lý trùng), ghi `SUMMARY` qua mutator hẹp `CandidateProfile#updateSummary` hoặc chỉ sửa `portfolio_projects.description` cho `PROJECT`.
- **Hợp nhất `origin/develop` (`ae1fdd0`) & Đánh số Flyway `V55/V56`**: Xoá `V39/V40`, đánh số mới **`V55__ai_cv_drafts.sql`** (`21` prod) và **`V56__dev_ai_drafts_seed.sql`** (`38` dev, bổ sung `SELECT setval(...)`, giữ nguyên dữ liệu hồ sơ/CV/visibility hiện có), giải quyết trọn vẹn `10` xung đột `UU` và sửa schema OpenAPI `AiCvDraftController#history` sang `PageResponseAiDraftResponse`.
- **Giao diện Direction A (`31,737 B <= 31,744 B` CSS gzip)**: Xoá ~300 dòng CSS `.hs04-ai-*` cũ trong `cv.css`, nâng cấp `AiDraftDialog.tsx` và `MyCvsPage.tsx` sang `.rj-*` primitives dùng chung (`0` màu thô, `0` `window.confirm`/`alert`, `0` emoji, nút `"AI viết giúp"` đặt ngoài `<label>`).
- **Kết quả đo thực tế**: `.\check.ps1` **`26/26 PASS`** (`17m33s`), `./check.sh` **`26/26 PASS`** (`19m02s`), Gate 2 Reviewer & Challenger **PASS**; Backend **`1,712` tests (`139` classes)** PASS (đã xử lý toàn bộ 4 phát hiện Challenger + focus race Vitest), Spotless `620/620`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real LSP `0/0`; OpenAPI **`89` paths / `103` ops + `4/4` `public-jobs`**; Frontend `lint`/`typecheck` `0`, **`964/964` tests (`77` files)** x3 (3/3 PASS, `0 act()`), CSS **`31,737 B`** gzip, JS **`90,110 B`** gzip, Contrast **`149/149`**; Fresh Docker E2E `:00` **`37/37` suites / `394/394` cases / `3,116/3,116` assertions** PASS (`50.06s` M3-E2E; `57.57s` Final Gate 1 tại `:00.133`); Sync & Doc linters PASS; Antigravity `/browser` **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`, `16/16` ma trận trang & `8/8` ma trận `.rj-dialog` `0` tràn/chồng lấn, `SUMMARY` `<mark>` `["Kubernetes", "30"]`, `Dùng bản này` PDF `38,912 B -> 39,756 B` `+844 B`, `PROJECT` ngoài `<label>`, `/api/docs` `103` opblocks).
