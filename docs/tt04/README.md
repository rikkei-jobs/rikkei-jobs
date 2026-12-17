# T023B25 — TT-04: Mentor IOC nhận phiếu đánh giá từ lms-pm / One-Click Mentor Evaluation Links from lms-pm

- **Task / PR**: `T023B25` (`TT-04`, `PR #46`)
- **Branch**: `feature/t023b25-tt-04` (merged with `origin/develop` / `TT-03` baseline, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V71__create_evaluation_links.sql` (`29` prod migrations / `54` dev migrations combined; `V1..V70, V72` remain immutable)
- **Status**: Backend M1 + Final Gate 1 **PASS** (`1,984/1,984` Maven tests, Spotless `785/785`, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` & `vmware.vscode-spring-boot` `0/0` across `32` Java files with `0` Eclipse debris, OpenAPI `119/137` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`90/90` files / `1,072/1,072` Vitest x3 `0 act()`, `0` new CSS, CSS `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `91,084 B <= 105,000 B`, Contrast `149/149`, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`46/46` suites, `456` cases, `4,240` asserts + order-independent re-run after `test_evaluation_features` `7/7` PASS, `mock/data.json` `0` diff) | Final Gate 1 (`.\check.ps1` `26/26` `17m15s`, `./check.sh` `26/26` `16m37s`) & Final Gate 2 (`Reviewer` + `Challenger` `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (2 Batches: 5831d167, be28770c)`** (`0` console/page/`429`/`500` errors)

---

## Part 1: English

### 1.1. Architecture (`TT-04`), Schema `V71`, Option B Resolver & Security Contracts

`TT-04` (`T023B25`) enables one-click, signed-in mentor access from `lms-pm` directly into a student's `DG-01` / `DG-04` internship evaluation form without separate login, while maintaining strict token-hash storage, constant-time service authentication, race-safe persistence, unambiguous legacy batch resolution, and Modular Monolith boundaries:

1. **Schema Evolution (`V71__create_evaluation_links.sql`, 29th Prod Migration / 54th Dev Migration)**:
   - Creates `evaluation_links` owned by `com.rikkei.jobs.integration.pm` (`package-info.java`) with columns `(id BIGSERIAL PRIMARY KEY, token_hash VARCHAR(64) NOT NULL, mentor_email VARCHAR(100) NOT NULL, user_id BIGINT NOT NULL, batch_id VARCHAR(255) NOT NULL, evaluation_id BIGINT, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`.
   - Enforces `CONSTRAINT uq_evaluation_links_token_hash UNIQUE (token_hash)` and lookup indexes `idx_evaluation_links_user_batch (user_id, batch_id)` and `idx_evaluation_links_expires_at (expires_at)`.
   - Carries **zero cross-module physical foreign keys** (`user_id` and `evaluation_id` are plain `BIGINT` scalars per Rule 14).

2. **Link Issuance (`POST /api/v1/integrations/pm/evaluation-links`)**:
   - Guarded by `RoutePolicyRegistry` (`publicRoute`, `methodScoped = false`) and controller-level constant-time `MessageDigest.isEqual` verification of non-blank `X-Service-Key` (`401 INVALID_SERVICE_KEY` when missing, blank, or mismatched).
   - Validates `mentorEmail` (control/hidden characters rejected before `trim()`, ASCII email + Jakarta `InternetAddress` validation, max `100` chars), `lmsUserId` (max `50`), and `batchId` (max `255`) -> `400 VALIDATION_ERROR`.
   - Resolves `userId` via `IdentityPublicService#findCandidateIdByLmsUserId` and checks mentor-batch assignment via `InternshipPublicService#isMentorAssignedToBatch(userId, batchId, mentorEmail)` -> `404 NOT_FOUND` if missing or unassigned.
   - Generates a `32`-byte cryptographically random URL-safe token (`SecureRandom`, Base64 URL without padding), persists **only** its 64-character lowercase hex SHA-256 `token_hash` with `Clock`-based `7`-day TTL (`expires_at = now + 7 days`), never logs raw tokens or URLs, and returns `201 Created` `{ url: "<app.frontend-url>/evaluate/<token>" }`.

3. **One-Click Resolution, Race-Safe Provisioning & Option B `InternshipBatchResolver` (`GET /api/v1/evaluate/{token}`)**:
   - Validates URL-safe token syntax (`^[A-Za-z0-9_-]+$`, no control/hidden chars -> `400 VALIDATION_ERROR`), hashes via SHA-256 to look up `evaluation_links` (`404 NOT_FOUND` on tampered/unknown tokens), and enforces `Clock`-injected expiry (`!now.isBefore(expiresAt)` -> `410 EVALUATION_LINK_EXPIRED`).
   - Calls `IdentityPublicServiceImpl#createOrFindMentorSession(mentorEmail)`: runs auto-provisioning inside `requiresNewTxTemplate` (`REQUIRES_NEW`) with `DataIntegrityViolationException` retry so parallel link opens never fail on duplicate email or poison the outer transaction; rejects non-`MENTOR` emails (`409 CONFLICT`) and locked/inactive mentor accounts (`403 FORBIDDEN`), then issues a signed `MENTOR` JWT.
   - Re-verifies `InternshipPublicService#isMentorAssignedToBatch(...)` (`404 NOT_FOUND` if assignment was revoked) and calls `EvaluationServiceImpl#findOrCreateInternshipEvaluation(...)`, which acquires PostgreSQL transaction-scoped advisory lock `pg_advisory_xact_lock` (`acquireCreateLock`) before finding an existing evaluation (`SUBMITTED` prioritized over `DRAFT`) or creating a new `DRAFT` using the active `"Java Backend"` `INTERNSHIP` template.
   - **Option B Final Architecture (`InternshipBatchResolver` via `InternshipPublicService`)**:
     - Shared DRY `InternshipBatchResolver` handles exact vs legacy numeric/blank batch matching and unambiguous canonical batch resolution across `TT-03` and `TT-04`:
     - Wired into `EvaluationServiceImpl#findExistingInternshipEntity` (exact match first, then `matchesLegacyOrExactBatch` across `allCandidateBatchIds`).
     - Wired into `MentorEvaluationServiceImpl#getCandidateSummary` (`resolveCanonicalBatchId`, preserving strict anti-IDOR `404`).
     - Wired into `EvaluationServiceImpl#getEvaluation` and `ResolveEvaluationLinkResponse.batchId` (normalizing legacy numeric `batchId` to canonical `batchId`).
     - Wired into `MentorEvaluationServiceImpl#getInternshipTasks`: fetches `allAssignments` once, builds `assignedBatchesByUserId` from unfiltered assignments (preventing `?batchId=...` filter shrinkage on multi-batch interns), and executes a 2-pass exact-wins-over-unambiguous-legacy resolution (`isLegacyBatchIdentifier` + `resolveUnambiguousLegacyBatch`) in `O(1)` SQL.
   - Updates `evaluation_id` and initial `used_at` on `evaluation_links`, returning `200 OK` `ResolveEvaluationLinkResponse(accessToken, user, evaluationId, batchId, status, readOnly)` where `readOnly = (status == SUBMITTED)`.

4. **Mock `lms-pm` Batch Link Generator (`mock/send-evaluation-links.js`)**:
   - Standalone Node CLI script (`node send-evaluation-links.js <batchId>`) reading `mock/data.json` (read-only) to find all interns assigned to `<batchId>` and calling `POST /api/v1/integrations/pm/evaluation-links` with `X-Service-Key`.

### 1.2. OpenAPI Contract (`119` Paths / `137` Operations + `4/4` Public Jobs)

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`119` paths / `137` operations** on `/api/api-docs` (`+2` paths / `+2` operations for `TT-04`) plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`123` paths / `141` operations combined):

| Method & Endpoint | Access / Auth | Success | Key Error Codes |
|---|---|---|---|
| `POST /api/v1/integrations/pm/evaluation-links` | Server-to-server `X-Service-Key` (constant-time) | `201` (`CreateEvaluationLinkResponse`) | `400 VALIDATION_ERROR`, `401 INVALID_SERVICE_KEY`, `404 NOT_FOUND` |
| `GET /api/v1/evaluate/{token}` | Public token link (`methodScoped = false`) | `200` (`ResolveEvaluationLinkResponse`) | `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`, `410 EVALUATION_LINK_EXPIRED` |

### 1.3. Frontend Direction A (`/evaluate/:token`, `0` New CSS)

- **Route & Preloading (`frontend/src/App.tsx`)**:
  - Registers lazy `<Route path="/evaluate/:token" element={<MentorEvaluationLinkPage />} />` with prefix preloader `registerPrefixRoutePreloader('/evaluate/', ...)`.
- **`MentorEvaluationLinkPage` (`frontend/src/features/assessment/pages/MentorEvaluationLinkPage.tsx`, exported via `features/assessment/index.ts`)**:
  - Built 100% on existing Direction A `.rj-*` primitives (`.rj-workflow-shell`, `.rj-auth-topbar`, `.rj-brand-lockup`, `.rj-auth-centered-flow`, `.rj-surface-card`, `<ListSkeleton />`, `<ErrorState headingLevel={1} />`, `<Icon />`) with **`0` new CSS rules**.
  - Calls `GET /api/v1/evaluate/{token}` (`skipAuth: true`, `AbortSignal`), stores the returned `accessToken` and `user` **in memory only** (`setAuthToken`, `setAccessToken`, `setUser` — zero `localStorage`/`sessionStorage`), and navigates (`replace: true`) to `/mentor/evaluations/${evaluationId}?returnTo=/mentor/evaluations?context=INTERNSHIP` (appending `&mode=view` when `status === 'SUBMITTED' || readOnly` so `MentorEvaluationFormPage` opens strictly read-only).
  - `MentorEvaluationFormPage.tsx` also applies a defensive fallback (`evaluationId: matched.evaluationId ?? detail.id`, `status: matched.evaluationId == null ? detail.status : matched.status`) with **`0` CSS changes**.
  - On expired (`410`), tampered/invalid (`404`/`400`), role conflict (`409`), or disabled mentor (`403`) states, renders a clear Vietnamese `<ErrorState headingLevel={1} />` instructing the mentor to contact recruitment/IOC staff alongside a `"Quay lại đăng nhập"` action.
- **CSS & Bundle Budget**:
  - Production CSS (`dist/assets/index-*.css`) measures **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`), Entry JS (`dist/assets/index-*.js`) **`91,084 B`** (`<= 105,000 B`), and **`149/149`** contrast pairs passing.

### 1.4. How to Run (Docker + Local) & Sample Data (Zero Secrets)

Start the full 5-service Docker Compose stack cleanly using `.env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Generate evaluation links from the mock `lms-pm` simulator for batch `IOC-JB-2026-09`:

```powershell
cd mock; node send-evaluation-links.js IOC-JB-2026-09
```

Standalone local workflow (after starting `docker compose up -d postgres mailpit` and `mock` on port `9000`):

```powershell
cd backend; .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
cd frontend; npm run dev
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (never store plaintext passwords, raw tokens, or service keys in docs):

- `candidate1@rikkeijobs.test` (`user_id = 1`, `lms-sv-001`), batch `IOC-JB-2026-09`, `mentor1@rikkeijobs.test` (`user_id = 6`, `evaluations.id = 1` already `SUBMITTED` in `V8` -> opens `/mentor/evaluations/1?...&mode=view` read-only).
- `candidate3@rikkeijobs.test` (`user_id = 3`, `lms-sv-003`), batch `IOC-JB-2026-09` (`V72`), `mentor-ioc@rikkei.edu.vn` (not yet in `users` -> auto-provisions `MENTOR` account on first `/evaluate/{token}` open and creates a `DRAFT` internship evaluation).

### 1.5. Known Limitation & Follow-Up Proposal

- **Known Limitation (`EvaluationServiceImpl#createEvaluation`)**: Under Option B, `POST /api/v1/evaluations` (`EvaluationServiceImpl#createEvaluation`) intentionally retains exact-`batchId` duplicate checking (`existsByMentorIdAndContextAndUserIdAndBatchId`) instead of blocking on legacy `batch_id = '1'` rows, because `V8__dev_evaluation_seed.sql` seeds `evaluations.id = 1` with legacy numeric `batch_id = '1'` and merged `DG-01` E2E test `TC-T1-DG01-03` (`e2e/tier1-features/test_evaluation_features.test.mjs`) relies on creating a new evaluation on `(userId = 1, batchId = 'IOC-JB-2026-09')`.
- **Follow-Up Proposal**: Open a dedicated follow-up PR after this cycle to normalize legacy `V8` seed data (`batch_id = '1'` -> `'IOC-JB-2026-09'`) and isolate `TC-T1-DG01-03` onto an ephemeral batch so `createEvaluation` can enforce full canonical duplicate prevention across legacy and non-legacy batches.

---

## Part 2: Tiếng Việt

### 2.1. Kiến trúc `TT-04`, Lược đồ `V71`, Option B Resolver & Hợp đồng Bảo mật

`TT-04` (`T023B25`) cho phép mentor bấm liên kết từ `lms-pm` để mở thẳng phiếu đánh giá `DG-01` / `DG-04` của thực tập sinh mà không phải đăng nhập thủ công, đồng thời đảm bảo chỉ lưu băm token, xác thực khóa dịch vụ theo thời gian hằng, an toàn đồng thời, chuẩn hóa đợt thực tập cũ qua `InternshipBatchResolver` và giữ ranh giới Modular Monolith:

1. **Lược đồ CSDL (`V71__create_evaluation_links.sql`, migration production thứ `29` / dev thứ `54`)**:
   - Tạo bảng `evaluation_links` thuộc module `com.rikkei.jobs.integration.pm` (`package-info.java`) gồm `(id BIGSERIAL PRIMARY KEY, token_hash VARCHAR(64) NOT NULL, mentor_email VARCHAR(100) NOT NULL, user_id BIGINT NOT NULL, batch_id VARCHAR(255) NOT NULL, evaluation_id BIGINT, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`.
   - Ràng buộc duy nhất `uq_evaluation_links_token_hash UNIQUE (token_hash)`, chỉ mục tra cứu `idx_evaluation_links_user_batch`, `idx_evaluation_links_expires_at`, và **không có khóa ngoại vật lý chéo module** (Rule 14).

2. **Phát sinh & Xác thực Link (`POST /api/v1/integrations/pm/evaluation-links` & `GET /api/v1/evaluate/{token}`)**:
   - `POST /api/v1/integrations/pm/evaluation-links`: kiểm tra `X-Service-Key` khác rỗng theo thời gian hằng (`MessageDigest.isEqual`, trả `401 INVALID_SERVICE_KEY` nếu thiếu/sai); lọc ký tự điều khiển/ẩn trước khi `trim()`, xác thực email ASCII, kiểm tra ứng viên `lmsUserId` và phân công mentor trong đợt (`404 NOT_FOUND` nếu chưa phân công); sinh token ngẫu nhiên `32` byte (`SecureRandom`, URL-safe), chỉ lưu `token_hash` SHA-256 `64` ký tự với hạn `7` ngày theo `Clock`, trả `{ url: "<FE>/evaluate/<token>" }` (`201 Created`).
   - `GET /api/v1/evaluate/{token}`: kiểm tra cú pháp URL-safe (`400`), tra cứu bằng SHA-256 (`404` nếu sai/giả mạo), kiểm tra quá hạn theo `Clock` (`410 EVALUATION_LINK_EXPIRED`), gọi `IdentityPublicServiceImpl#createOrFindMentorSession` (`REQUIRES_NEW` + retry `DataIntegrityViolationException` chống race condition; `409 CONFLICT` nếu email thuộc vai trò khác; `403 FORBIDDEN` nếu tài khoản bị khóa), kiểm tra lại phân công mentor (`404`), và gọi `EvaluationServiceImpl#findOrCreateInternshipEvaluation` (khóa `pg_advisory_xact_lock`, ưu tiên phiếu `SUBMITTED` -> `DRAFT` -> tạo mới `DRAFT`), trả về JWT phiên `MENTOR`, `evaluationId`, `batchId` chuẩn hóa, `status` và `readOnly` (`true` khi `SUBMITTED`).
   - **Kiến trúc Option B (`InternshipBatchResolver` qua `InternshipPublicService`)**: tích hợp dùng chung vào `EvaluationServiceImpl#findExistingInternshipEntity`, `MentorEvaluationServiceImpl#getCandidateSummary` (giữ chặt anti-IDOR `404`), `EvaluationServiceImpl#getEvaluation` / `ResolveEvaluationLinkResponse.batchId`, và `MentorEvaluationServiceImpl#getInternshipTasks` (tải `allAssignments` một lần -> dựng `assignedBatchesByUserId` từ danh sách chưa lọc -> đối chiếu 2 lượt ưu tiên khớp chính xác trước bản ghi cũ không mơ hồ -> `O(1)` SQL).
   - **Script giả lập `mock/send-evaluation-links.js`**: đọc `mock/data.json` (không sửa dữ liệu mẫu) và gọi `POST /api/v1/integrations/pm/evaluation-links` cho từng thực tập sinh thuộc `<batchId>`.

### 2.2. Hợp đồng OpenAPI & Giao diện Direction A (`/evaluate/:token`, `0` CSS mới)

- **OpenAPI (`dev` only)**: `/api/api-docs` tăng từ `117/135` lên **`119` paths / `137` operations**; `/api/api-docs/public-jobs` giữ **`4` paths / `4` operations** (`123/141` tổng cộng).
- **Frontend Direction A**: `MentorEvaluationLinkPage` (`/evaluate/:token`, export qua `features/assessment/index.ts`, preload tại `App.tsx`) dùng hoàn toàn lớp `.rj-*` hiện có (**`0` dòng CSS mới**, giữ CSS ở **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`** và Entry JS **`91,084 B <= 105,000 B`**), lưu JWT hoàn toàn trong bộ nhớ RAM và điều hướng tới `/mentor/evaluations/{evaluationId}?returnTo=/mentor/evaluations?context=INTERNSHIP` (kèm `&mode=view` chỉ đọc khi phiếu đã `SUBMITTED`), kèm fallback phòng thủ `evaluationId: matched.evaluationId ?? detail.id` trên `MentorEvaluationFormPage.tsx`, hoặc hiển thị trang lỗi rõ ràng kèm nút `"Quay lại đăng nhập"` hướng dẫn liên hệ cán bộ khi link hết hạn/sai.

### 2.3. Giới hạn Đã biết & Đề xuất Tiếp theo (`Known Limitation / Follow-Up Proposal`)

- **Giới hạn đã biết**: Trong phương án Option B, `EvaluationServiceImpl#createEvaluation` (`POST /api/v1/evaluations`) giữ kiểm tra trùng lặp theo `batchId` chính xác vì dữ liệu mẫu `V8__dev_evaluation_seed.sql` gắn `evaluations.id = 1` với `batch_id = '1'` cũ và bài test E2E đã hợp nhất `TC-T1-DG01-03` (`e2e/tier1-features/test_evaluation_features.test.mjs`) dựa vào việc tạo phiếu mới cho `(userId = 1, IOC-JB-2026-09)`.
- **Đề xuất xử lý tiếp theo**: Mở một PR riêng sau chu kỳ này để chuẩn hóa dữ liệu seed `V8` (`batch_id = '1'` -> `'IOC-JB-2026-09'`) và tách `TC-T1-DG01-03` sang một đợt thực tập tạm biệt lập.

### 2.4. Cách chạy, Dữ liệu mẫu & Trạng thái Kiểm chứng

Khởi động stack Docker Compose và chạy `node send-evaluation-links.js IOC-JB-2026-09` trong `mock/` theo mục 1.4; tra cứu mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile).

- **Trạng thái kiểm chứng hoàn tất (`ALL PASS`)**:
  - **Final Gate 1 & Backend M1**: `.\check.ps1` **`26/26 PASS` (`17m15s`)**, `./check.sh` **`26/26 PASS` (`16m37s`)**, Maven (`spotless:check clean test-compile spotbugs:check test`) **`1,984/1,984` PASS**, Spotless `785/785`, SpotBugs `0/0`, SQLFluff `0`, Real LSP (`redhat.java` + `vmware.vscode-spring-boot`) **`0/0`** trên `32` tệp Java (`0` rác Eclipse), OpenAPI **`119/137` + `4/4`**.
  - **Frontend Direction A M2 & Final Gate 1**: Vitest `3` lần liên tiếp **`90/90` tệp / `1,072/1,072` tests (`0 act()`)**, CSS **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`**, Entry JS **`91,084 B <= 105,000 B`**, `compute-contrast.mjs` **`149/149`**, ESLint/tsc/Prettier `0`.
  - **Docker Compose E2E**: **`46/46` suites (`456` cases, `4,240` asserts)** + chạy lại độc lập thứ tự sau `test_evaluation_features` (**`7/7` PASS**), `mock/data.json` `0` diff.
  - **Final Gate 2 (`Reviewer` + `Challenger`)**: **PASS (`0` defects)**.
  - **Host `/browser`**: **`HOST-VERIFIED PASS`** trên cả Batch 1 (`5831d167`) và Batch 2 (`be28770c`) với `0` `console.error`, `0` `pageerror`, `0` HTTP `429`, `0` HTTP `>= 500` (chi tiết tại [VERIFICATION.md](VERIFICATION.md)).
