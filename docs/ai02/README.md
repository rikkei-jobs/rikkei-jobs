# T023DBC — AI-02: AI viết CV từ dữ liệu đã xác thực / Verified-Data CV Drafts & Anti-Fabrication

- **Task / PR**: `T023DBC` (`AI-02`, PR `#37`)
- **Branch**: `feature/T023DBC-ai-cv-verified-data` (reconciled uncommitted on `origin/develop` `ae1fdd0`)
- **Target Branch**: `develop`
- **Migrations**: `V55__ai_cv_drafts.sql` (prod), `V56__dev_ai_drafts_seed.sql` (dev)
- **Status**: **ALL GATES PASS** — M1, M2, M3-E2E, Final Gate 1, Gate 2 Reviewer/Challenger, `check.ps1`/`check.sh` (`26/26`), and **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Behaviour & Data Boundaries

AI writes two free-text CV sections — **SUMMARY** (`Giới thiệu`) and **PROJECT** (`Mô tả dự án`) — strictly from facts already verified in the candidate's profile. Every generated text is stored as a **draft** in `ai_drafts` (`id, user_id, cv_id, section, project_id, target_job_id, input_snapshot, output, warnings, status, created_at`); the candidate's CV and profile remain completely untouched until the candidate explicitly clicks **"Dùng bản này"**.

1. **Generate Draft (`POST /api/v1/cvs/{id}/ai-write {section, projectId?, jobId?}`)**:
   - The `ai` module requests an immutable `CvAiSnapshot` from the `candidate` module via `CandidateCvAiService#buildSnapshot` (headline, `currentText`, **verified skills only** where `verifiedScore != null` — self-declared-only skills are excluded — educations, certificates, IOC internships, and the target portfolio project).
   - When `jobId` is provided, `AiCvDraftService` loads open JD required skills through `JobQueryService#getOpenJob` (`DRAFT` or expired JDs return `404 NOT_FOUND`) so the prompt emphasizes matching JD skills without fabricating missing ones.
   - `AiCvPromptBuilder` strips control characters and fences every untrusted text block with `<<< >>>`. `CvAiSnapshot` carries zero PII (`email`, `phone`, `address`, `fullName`).
   - `AiService` runs outside `@Transactional` and enforces PII masking (`PiiMasker`), daily quota (`429 RATE_LIMITED`), admin kill switch (`409 AI_DISABLED`), and audit logging.
2. **Anti-Fabrication Post-Validation (`AiFabricationValidator`)**:
   - Validates the generated output strictly against the candidate's own verified snapshot facts (`jobSkills()` are excluded from the allowlist so an unprofiled JD-required skill still triggers a warning; `reactjs` and `react` share normalized matching).
   - Any known technology token absent from candidate facts emits `{"kind":"UNSUPPORTED_CLAIM","value":"..."}` (e.g., `"Kubernetes"`). Any quantified claim (`%`, `năm`, `tháng`, `người`, etc.) whose number is absent from candidate facts emits `{"kind":"NUMERIC_CLAIM","value":"..."}` (e.g., `"30"`). Warnings never block human choice; the UI highlights warned spans in yellow.
3. **Single-Use Resolve (`POST /api/v1/ai-drafts/{id}/accept`, `POST /api/v1/ai-drafts/{id}/discard`)**:
   - Both endpoints acquire `LockModeType.PESSIMISTIC_WRITE` (`AiDraftRepository#findByIdAndUserIdForUpdate`) inside `@Transactional(rollbackFor = Exception.class)`. Any replay or concurrent resolve on an already resolved draft returns `409 AI_DRAFT_ALREADY_RESOLVED`.
   - `accept` applies `SUMMARY` via the narrow `CandidateProfile#updateSummary(summary, now)` mutator (`candidate_profiles.summary`) or updates only `portfolio_projects.description` for `PROJECT`. `discard` transitions status to `DISCARDED` and leaves profile/project data byte-identical.
4. **Draft History (`GET /api/v1/cvs/{id}/ai-drafts?page=1&size=20`)**:
   - Returns 1-based paginated history (`size` in `[1, 100]`, newest first `createdAt DESC, id DESC`), including all statuses (`DRAFT`, `ACCEPTED`, `DISCARDED`) and the `currentText` snapshot shown during generation.
5. **Ownership & RBAC**:
   - All four endpoints carry `@PreAuthorize("hasRole('CANDIDATE')")` and Section 12 entries in `RoutePolicyRegistry`. Foreign CV/project/draft IDs return `404 NOT_FOUND` (never `403`). `HR`/`MENTOR`/`STAFF`/`ADMIN` return `403 FORBIDDEN`; `hr1` (`mustChangePassword`) returns `403 MUST_CHANGE_PASSWORD`; anonymous returns `401 UNAUTHORIZED`.
6. **Mock Provider (`AI_PROVIDER=mock`)**:
   - Returns a deterministic Vietnamese draft containing one unprofiled technology (`Kubernetes`) and one unsourced number (`30%`) to demonstrate end-to-end warning detection without an external LLM (`ai.mock.cv-draft` in `application.yml`).

### 1.2. Database Migrations (`V55`, `V56`) & Module Boundaries

- **Renumbering (`V39/V40 -> V55/V56`)**: Because `origin/develop` (`ae1fdd0`) already occupies `V1..V54` (`V47/V48` `DG-02`, `V49/V50` `HS-05`, `V51/V52` `HS-04`, `V53/V54` `HS-06`) with `flyway.out-of-order = false`, legacy `V39/V40` were deleted and renumbered sequentially to **`V55__ai_cv_drafts.sql`** (**`21` prod migrations**) and **`V56__dev_ai_drafts_seed.sql`** (**`38` dev migrations** = `21` prod + `17` dev).
- **Module Boundaries (Rule 14)**: `ai_drafts` is owned exclusively by `ai` with scalar `user_id`, `cv_id`, `project_id`, and `target_job_id` (zero cross-module physical FKs or SQL JOINs). All candidate reads/writes go through `CandidateCvAiService`, and JD lookups go through `JobQueryService#getOpenJob`.
- **Seed Preservation (`V56`)**: Seeds 2 historical drafts for `candidate1` (user `1`), executes `SELECT setval('ai_drafts_id_seq', COALESCE((SELECT MAX(id) FROM ai_drafts), 1))`, and never modifies `candidate_profiles.summary`, `visibility`, or `portfolio_projects.description` so existing visibility, CV builder, and staff review tests remain deterministic.

### 1.3. Run Locally & Sample Data (`V56`)

Follow [local development](../02-local-development-troubleshooting.md) or launch a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for dev seed credentials (`DEV_SEED_PASSWORD`; never store plaintext passwords in docs):

1. Log in as `candidate1@rikkeijobs.test` (`CANDIDATE`, enterprise tab) and open **CV của tôi** (`/candidate/cvs`).
2. `V56` seeds two historical drafts for `candidate1`:
   - `hs04-dev-cand1-backend-token-01`: `SUMMARY` (`target_job_id = 1`, status `ACCEPTED`, warning `UNSUPPORTED_CLAIM` `Kubernetes`).
   - `hs04-dev-cand1-frontend-token-02`: `PROJECT` (`target_job_id = 4`, status `DISCARDED`, warning `NUMERIC_CLAIM` `500`).
3. Click **"AI viết giúp"** in the `Giới thiệu` card header or next to any project item to open `AiDraftDialog`, compare `Hiện tại | AI đề xuất`, inspect highlighted `<mark class="hs04-ai-warn">` warnings, and test **Dùng bản này**, **Bỏ**, and **Viết lại**.

### 1.4. API Contract & OpenAPI (`89` Paths / `103` Operations + `4/4` Public Jobs)

| Endpoint | Role | Purpose |
|---|---|---|
| `POST /api/v1/cvs/{id}/ai-write` | `CANDIDATE` | Generate draft for `SUMMARY` or `PROJECT` (optional `jobId`) |
| `GET /api/v1/cvs/{id}/ai-drafts` | `CANDIDATE` | 1-based paginated draft history (`DRAFT`/`ACCEPTED`/`DISCARDED`) |
| `POST /api/v1/ai-drafts/{id}/accept` | `CANDIDATE` | Apply draft once (`SUMMARY` or `PROJECT` description); `409` on replay |
| `POST /api/v1/ai-drafts/{id}/discard` | `CANDIDATE` | Mark `DISCARDED` once without modifying CV; `409` on replay |

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`89` paths / `103` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`AiCvDraftController#history` returns `PageResponseAiDraftResponse` cleanly).

### 1.5. Frontend Direction A & CSS Budget

- `AiDraftDialog.tsx` and `MyCvsPage.tsx` use shared Direction A `.rj-*` primitives (`.rj-dialog-backdrop`, `.rj-dialog`, `.rj-dialog-header`, `.rj-alert-danger` with `"Lỗi:"` prefix, `.rj-split-console.rj-split-50-50`, `.rj-surface-card--inset`, `.rj-surface-card`, `.rj-alert-warning`, `.rj-badge-*`, `.rj-dialog-actions`, `formatDisplayDate`, `useScrollLock`, `handleDialogTabTrap`, `restoreDialogFocus`), removing ~300 lines of legacy `.hs04-ai-*` CSS from `cv.css`.
- Only 3 minimal rules remain in `cv.css` (`.hs04-ai-dialog`, `.hs04-ai-text`, `.hs04-ai-warn`), keeping Production CSS `gzip -9` at **`31,737 B`** (`<= 31,744 B` budget) and Entry JS `gzip -9` at **`90,110 B`** (`<= 105 kB`), with `0` raw color literals and `0` `window.confirm`/`alert`.
- `"AI viết giúp"` project triggers sit outside `<label class="hs04-item">` as siblings inside `<li class="rj-stack-xs">` with `>= 44x44 px` mobile tap targets. Warning highlighting sorts phrases descending by length and wraps `NUMERIC_CLAIM` values with `(?<!\d)...(?!\d)`.

Live pre-refactor screenshots on disk (`docs/images/`) and live host `/browser` Direction A verification (**`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`**, `302` `.rj-*` classes, `16/16` page matrix & `8/8` dialog matrix `0` overflow/overlap, PDF `38,912 B -> 39,756 B` `+844 B`):
[`ai02-ai-dialog.png`](../images/ai02-ai-dialog.png),
[`ai02-cv-builder.png`](../images/ai02-cv-builder.png),
[`ai02-after-accept.png`](../images/ai02-after-accept.png).

### 1.6. LMS Acceptance Criteria Coverage

| LMS Criterion (`AI-02_T023DBC.md`) | Verified Evidence |
|---|---|
| `AI_PROVIDER=mock` runs end-to-end | `AiCvDraftIntegrationTest` (`10` tests) + `test_ai_cv_drafts.test.mjs` (`5` cases) on `AI_PROVIDER=mock` |
| Unprofiled skill returned by mock triggers warning | Mock returns `Kubernetes` & `30%`; `warnings` returns `UNSUPPORTED_CLAIM` (`Kubernetes`) & `NUMERIC_CLAIM` (`30`); unprofiled JD skills & self-declared-only skills are flagged |
| "Dùng bản này" updates CV | `accept` updates `candidate_profiles.summary` / `portfolio_projects.description` once; preview & PDF reflect update; replay/concurrent calls return `409` |
| "Bỏ" keeps CV unchanged | `discard` sets `DISCARDED`; summary & project description remain byte-identical |
| History stores all drafts | `GET /api/v1/cvs/{id}/ai-drafts` returns `DRAFT`, `ACCEPTED`, `DISCARDED` newest-first with pagination |
| OpenAPI updated; run/sample data/screenshots | `89` paths / `103` operations + `4/4` `public-jobs` verified via `OpenApiCoverageIntegrationTest`, `AiGovernanceIntegrationTest`, `test_openapi_docs.test.mjs`, and `/browser` (`/api/docs` `103` opblocks); **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** |

### 1.7. Verification Summary

- **Repository Gates (`.\check.ps1` & `./check.sh`)**: `.\check.ps1` **`26/26 PASS`** (`17m33s`); `./check.sh` **`26/26 PASS`** (`19m02s`); Gate 2 Reviewer **PASS**; Gate 2 Challenger **PASS**.
- **Backend**: **`139` test classes, `1,712` Maven tests PASS** (`0` failures/errors/skipped), Spotless `620/620`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS (`23` files, `0/0`) & SpringBoot.LS (`8` files, `0/0`).
- **Frontend**: `lint` `0`, `typecheck` `0`, **`77/77` Vitest files, `964/964` tests x3 (3/3 PASS)** (`0 act()`), Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`), Entry JS `gzip -9 = 90,110 B` (`<= 105,000 B`), `compute-contrast.mjs` `149/149`.
- **E2E (Fresh Docker `:00`)**: **`37/37` suites, `394/394` test cases, `3,116/3,116` assertions (`18,664` lines)** PASS (`50.06s` M3-E2E; `57.57s` Final Gate 1 at `:00.133`; `TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
- **Host `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; `16/16` page matrix & `8/8` dialog matrix `0` overflow/overlap; `SUMMARY` & `PROJECT` accept/discard/regenerate & PDF `38,912 B -> 39,756 B` `+844 B`; `/api/docs` `103` opblocks).
- See [verification evidence](VERIFICATION.md) and [round report (VI)](ROUND_REPORT.md).

---

## Part 2: Tiếng Việt

### 2.1. Hành vi & Bảo vệ Dữ liệu

AI viết hai mục văn bản tự do của CV — **Giới thiệu** (`SUMMARY`) và **Mô tả dự án** (`PROJECT`) — chỉ từ dữ liệu đã có và đã được xác thực trong hồ sơ ứng viên. Kết quả được lưu dưới dạng **bản nháp** trong `ai_drafts`; nội dung CV và hồ sơ gốc không thay đổi cho tới khi ứng viên bấm **"Dùng bản này"**.

1. **Tạo bản nháp (`POST /api/v1/cvs/{id}/ai-write {section, projectId?, jobId?}`)**:
   - Module `ai` lấy `CvAiSnapshot` bất biến từ module `candidate` qua `CandidateCvAiService#buildSnapshot` (chỉ lấy kỹ năng đã xác thực có `verifiedScore != null`, loại bỏ kỹ năng chỉ tự khai; kèm học vấn, chứng chỉ, thực tập IOC và dự án mục tiêu).
   - Nếu có `jobId`, `AiCvDraftService` đọc kỹ năng yêu cầu của JD đang mở qua `JobQueryService#getOpenJob` (JD `DRAFT` hoặc hết hạn trả `404`) để nhấn mạnh kỹ năng phù hợp mà không bịa thêm.
   - `AiCvPromptBuilder` loại ký tự điều khiển và rào mọi dữ liệu đầu vào trong `<<< >>>`. `CvAiSnapshot` không chứa PII (`email`, `phone`, `address`, `fullName`); `AiService` chạy ngoài `@Transactional` để che PII, kiểm tra hạn mức (`429 RATE_LIMITED`), công tắc tắt AI (`409 AI_DISABLED`) và ghi nhật ký kiểm toán.
2. **Kiểm chứng chống bịa đặt (`AiFabricationValidator`)**:
   - Chỉ đối chiếu văn bản AI sinh ra với dữ kiện đã xác thực của ứng viên (không đưa `jobSkills()` vào allowlist để kỹ năng JD ứng viên chưa có vẫn bị gắn cờ; chuẩn hóa `reactjs`/`react`).
   - Công nghệ không có trong dữ kiện ứng viên phát sinh `UNSUPPORTED_CLAIM`; con số định lượng không có trong đầu vào phát sinh `NUMERIC_CLAIM`. Cảnh báo được tô vàng để người dùng tự quyết định.
3. **Xử lý dùng một lần (`accept` / `discard`)**:
   - Cả hai endpoint xin khóa `LockModeType.PESSIMISTIC_WRITE` (`findByIdAndUserIdForUpdate`) trong `@Transactional(rollbackFor = Exception.class)` nên thao tác lặp lại hoặc đồng thời đều trả `409 AI_DRAFT_ALREADY_RESOLVED`.
   - `accept` cập nhật `candidate_profiles.summary` qua mutator hẹp `CandidateProfile#updateSummary` (`SUMMARY`) hoặc chỉ cập nhật `portfolio_projects.description` (`PROJECT`). `discard` đánh dấu `DISCARDED` và giữ nguyên CV.
4. **Lịch sử & Phân quyền (`GET /api/v1/cvs/{id}/ai-drafts`)**:
   - Phân trang bắt đầu từ `1` (`size` trong `[1, 100]`), mới nhất trước, lưu đủ `DRAFT`, `ACCEPTED`, `DISCARDED` kèm `currentText` đối chiếu. Mọi route bảo vệ bởi `ROLE_CANDIDATE`, ID không thuộc chủ sở hữu trả `404`.

### 2.2. Migration (`V55`, `V56`), Hướng dẫn chạy & Dữ liệu mẫu

- Vì `origin/develop` (`ae1fdd0`) đã chiếm `V1..V54` với `flyway.out-of-order = false`, `V39/V40` cũ được thay bằng **`V55__ai_cv_drafts.sql`** (**`21` prod**) và **`V56__dev_ai_drafts_seed.sql`** (**`38` dev**, có `SELECT setval(...)` và không thay đổi `candidate_profiles.summary`, `visibility` hay `portfolio_projects.description`).
- Khởi chạy stack sạch theo [hướng dẫn local](../02-local-development-troubleshooting.md), tra cứu thông tin đăng nhập mẫu tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD`, không ghi mật khẩu văn bản thuần trong tài liệu).
- Đăng nhập `candidate1@rikkeijobs.test` (tab doanh nghiệp) -> **CV của tôi** (`/candidate/cvs`) -> bấm **"AI viết giúp"** ở mục Giới thiệu hoặc từng dự án; lịch sử `V56` có sẵn 1 bản `ACCEPTED` (cảnh báo `Kubernetes`) trên `hs04-dev-cand1-backend-token-01` và 1 bản `DISCARDED` (cảnh báo `500`) trên `hs04-dev-cand1-frontend-token-02`.

### 2.3. Tóm tắt Kiểm chứng & Trạng thái Gate

- **Cổng kiểm tra toàn repo**: `.\check.ps1` **`26/26 PASS`** (`17m33s`), `./check.sh` **`26/26 PASS`** (`19m02s`), Gate 2 Reviewer **PASS**, Gate 2 Challenger **PASS**.
- **Backend**: `139` lớp test, **`1,712` Maven tests PASS** (`0` lỗi), Spotless `620/620`, SpotBugs `0/0`, SQLFluff `All Finished!`, Real JDT.LS (`23` files, `0/0`) & SpringBoot.LS (`8` files, `0/0`), OpenAPI **`89` paths / `103` operations** + `4/4` `public-jobs`.
- **Frontend Direction A**: `lint` `0`, `typecheck` `0`, `77/77` tệp Vitest, **`964/964` tests x3 (3/3 PASS, `0 act()`)**, Production CSS `gzip -9 = 31,737 B` (`<= 31,744 B`), Entry JS `gzip -9 = 90,110 B` (`<= 105,000 B`), `compute-contrast.mjs` `149/149`.
- **Docker E2E (`:00`)**: **`37/37` suites, `394/394` test cases, `3,116/3,116` assertions (`18,664` dòng)** PASS (`50.06s` M3-E2E; `57.57s` Final Gate 1 tại `:00.133`).
- **Built-in `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`, `16/16` ma trận trang & `8/8` ma trận `.rj-dialog`, PDF `38,912 B -> 39,756 B` `+844 B`, `/api/docs` `103` opblocks).
- Xem chi tiết tại [VERIFICATION.md](VERIFICATION.md) và [ROUND_REPORT.md](ROUND_REPORT.md).
