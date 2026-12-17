# PR Description — `[TT-04]` T023B25: Mentor IOC nhận phiếu đánh giá từ lms-pm

**Proposed PR Title (copy verbatim)**:

```text
[TT-04] T023B25: Mentor IOC nhận phiếu đánh giá từ lms-pm
```

- **Task Code**: `T023B25` (`TT-04` — `[Thực tập (IOC) · TT-04] Mentor IOC nhận phiếu đánh giá từ lms-pm`)
- **PR**: `PR #46` (`feature/t023b25-tt-04` -> `develop`, uncommitted)
- **Verification Status**: Backend M1 + Final Gate 1 **PASS** (`1,984/1,984` Maven tests, Spotless `785/785`, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` & `vmware.vscode-spring-boot` `0/0` across `32` Java files with `0` Eclipse debris, OpenAPI `119/137` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`90/90` files / `1,072/1,072` Vitest x3 `0 act()`, `0` new CSS, `dist/assets/index-*.css` `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `91,084 B <= 105,000 B`, `149/149` contrast, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`46/46` suites, `456` cases, `4,240` asserts + order-independent re-run `7/7` PASS, `mock/data.json` `0` diff) | Final Gate 1 (`.\check.ps1` `26/26` `17m15s`, `./check.sh` `26/26` `16m37s`) & Final Gate 2 (`Reviewer` + `Challenger` `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (2 Batches: 5831d167, be28770c)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/tt04/README.md`](README.md) | **Verification Evidence**: [`docs/tt04/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/tt04/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: Vietnamese Summary / Tóm tắt PR (Tiếng Việt)

### 1.1. Tổng quan Nghiệp vụ, Kiến trúc Option B & Giao diện / Luồng (`TT-04`)

- **Cơ sở dữ liệu (`V71` production)**:
  - Loại bỏ `V35` sai thứ tự và bổ sung `V71__create_evaluation_links.sql` (`29` migration production / `54` migration dev, giữ nguyên `V1..V70, V72`): tạo bảng `evaluation_links` thuộc module `integration/pm` gồm `id`, `token_hash VARCHAR(64)` (`uq_evaluation_links_token_hash`), `mentor_email`, `user_id`, `batch_id`, `evaluation_id`, `expires_at`, `used_at`, `created_at` (không có khóa ngoại vật lý chéo module theo Rule 14).
- **Backend API, Bảo mật & Kiến trúc Option B (`119` Paths / `137` Ops + `4/4` Public Jobs)**:
  - `POST /api/v1/integrations/pm/evaluation-links`: kiểm tra `X-Service-Key` khác rỗng theo thời gian hằng (`MessageDigest.isEqual` -> `401 INVALID_SERVICE_KEY`), lọc ký tự điều khiển/ẩn và xác thực email ASCII (`400 VALIDATION_ERROR`), kiểm tra ứng viên `lmsUserId` và phân công mentor trong `batchId` (`404 NOT_FOUND`), sinh token `32` byte `SecureRandom` (URL-safe), chỉ lưu bản băm SHA-256 `64` ký tự với TTL `7` ngày theo `Clock`, trả `{ url: "<FE>/evaluate/<token>" }` (`201 Created`).
  - `GET /api/v1/evaluate/{token}`: kiểm tra cú pháp token (`400`), tra cứu `token_hash` (`404`), kiểm tra quá hạn (`410 EVALUATION_LINK_EXPIRED`), gọi `IdentityPublicServiceImpl#createOrFindMentorSession` (`REQUIRES_NEW` + retry `DataIntegrityViolationException`, từ chối vai trò khác `409 CONFLICT` và tài khoản khóa `403 FORBIDDEN`), kiểm tra lại phân công mentor (`404`), khóa `pg_advisory_xact_lock` trong `EvaluationServiceImpl#findOrCreateInternshipEvaluation` (ưu tiên `SUBMITTED` -> `DRAFT` -> tạo mới `DRAFT`), trả JWT phiên `MENTOR`, `evaluationId`, `batchId` chuẩn hóa, `status` và `readOnly`.
  - **Option B (`InternshipBatchResolver` qua `InternshipPublicService`)**: Dùng chung trong `EvaluationServiceImpl#findExistingInternshipEntity`, `MentorEvaluationServiceImpl#getCandidateSummary` (giữ chặt anti-IDOR `404`), `EvaluationServiceImpl#getEvaluation` / `ResolveEvaluationLinkResponse.batchId`, và `MentorEvaluationServiceImpl#getInternshipTasks` (tải `allAssignments` một lần -> dựng `assignedBatchesByUserId` chưa lọc -> đối chiếu 2 lượt exact-wins-over-legacy -> `O(1)` SQL).
  - Cập nhật OpenAPI `/api/api-docs` lên **`119` paths / `137` operations**, giữ `/api/api-docs/public-jobs` ở **`4` paths / `4` operations**.
- **Mock `lms-pm` (`mock/send-evaluation-links.js`)**:
  - Script Node độc lập `node send-evaluation-links.js <batchId>` đọc `mock/data.json` (không sửa dữ liệu gốc) và gọi `POST /api/v1/integrations/pm/evaluation-links` kèm `X-Service-Key` cho các thực tập sinh thuộc đợt.
- **Giao diện Direction A (`/evaluate/:token`, `0` CSS mới)**:
  - `MentorEvaluationLinkPage` (`App.tsx` + `features/assessment/index.ts`) dùng 100% lớp `.rj-*`, lưu JWT trong RAM (không lưu `localStorage`/`sessionStorage`), tự động điều hướng vào `/mentor/evaluations/{evaluationId}?returnTo=/mentor/evaluations?context=INTERNSHIP` (kèm `&mode=view` chỉ đọc khi phiếu ở trạng thái `SUBMITTED`), kèm phòng thủ `evaluationId: matched.evaluationId ?? detail.id` trên `MentorEvaluationFormPage.tsx`, và hiển thị trang lỗi rõ ràng hướng dẫn liên hệ cán bộ khi link hết hạn (`410`) hoặc sai/hỏng (`404`).

### 1.2. Cách chạy (Docker + Local) & Dữ liệu mẫu (Không chứa Mật khẩu / Token)

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
cd mock; node send-evaluation-links.js IOC-JB-2026-09
```

Chạy cục bộ riêng lẻ (sau khi bật `docker compose up -d postgres mailpit` và `mock` cổng `9000`):

```powershell
cd backend; .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
cd frontend; npm run dev
cd mock; node send-evaluation-links.js IOC-JB-2026-09
```

- Tra cứu tài khoản mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu văn bản thuần, service key thật hay token sống trong PR/tài liệu).
- **Dữ liệu mẫu liên quan (`V2` / `V8` / `V72` / `mock/data.json`)**:
  - `candidate1@rikkeijobs.test` (`lms-sv-001`), đợt `IOC-JB-2026-09`, `mentor1@rikkeijobs.test` (phiếu `evaluations.id = 1` đã `SUBMITTED` trong `V8` -> mở link tự động chuyển sang `&mode=view` chỉ đọc).
  - `candidate3@rikkeijobs.test` (`lms-sv-003`), đợt `IOC-JB-2026-09` (`V72`), `mentor-ioc@rikkei.edu.vn` (chưa có tài khoản trong `users` -> mở link tự động cấp tài khoản `MENTOR` mới và tạo phiếu `DRAFT`).

### 1.3. Giới hạn Đã biết & Đề xuất Tiếp theo

- `EvaluationServiceImpl#createEvaluation` (`POST /api/v1/evaluations`) giữ kiểm tra trùng lặp theo `batchId` chính xác dưới Option B vì `V8__dev_evaluation_seed.sql` seed `evaluations.id = 1` với `batch_id = '1'` cũ và bài test E2E đã hợp nhất `TC-T1-DG01-03` (`e2e/tier1-features/test_evaluation_features.test.mjs`) dựa vào việc tạo phiếu mới trên `(userId = 1, IOC-JB-2026-09)`. Đề xuất mở một PR riêng sau chu kỳ này để chuẩn hóa dữ liệu seed `V8` và tách `TC-T1-DG01-03` sang một đợt thực tập tạm biệt lập.

---

## Part 2: English Summary, Acceptance Checklist & Host `/browser` Evidence

### 2.1. LMS Acceptance Checklist (`TT-04_T023B25.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| Calling link-generation API without valid `X-Service-Key` -> `401` | **PASS** — Constant-time `MessageDigest.isEqual` guard in `PmEvaluationLinkController` (`401 INVALID_SERVICE_KEY`), verified in `EvaluationLink*Test` and Docker E2E (`46/46`) |
| Valid link opens exact student & batch evaluation (`DG-01`/`DG-04`) without manual login | **PASS** — `EvaluationLinkServiceImpl`, `IdentityPublicServiceImpl#createOrFindMentorSession`, `EvaluationServiceImpl#findOrCreateInternshipEvaluation`, Option B `InternshipBatchResolver`, `MentorEvaluationLinkPage`, and Host `/browser` Batch 1 (`5831d167`) & Batch 2 (`be28770c`) |
| Expired or 1-char tampered link -> clear error page | **PASS** — `410 EVALUATION_LINK_EXPIRED` / `404 NOT_FOUND` mapped to Direction A `<ErrorState headingLevel={1} />` with staff-contact guidance, verified in Docker E2E and Host `/browser` Batch 1 (`5831d167` Link 3/4, `Tab`/`Enter` + reload) & Batch 2 (`be28770c` `8/8` viewports) |
| Already `SUBMITTED` evaluation -> opens read-only (`mode=view`), cannot edit | **PASS** — `readOnly: true` triggers `&mode=view` on `/mentor/evaluations/:id`; verified in Host `/browser` Batch 1 (`5831d167` Link 1 `evaluationId=1` `16/16` disabled & Link 2 reopen after submit) and Batch 2 (`be28770c` `16/16` Light/Dark matrix) |
| Database persists only hashed tokens (`token_hash`) | **PASS** — `V71__create_evaluation_links.sql` stores 64-char SHA-256 hex digest only (`uq_evaluation_links_token_hash`), verified in integration tests and Docker E2E |
| PR to `develop` includes run guide, sample data, updated OpenAPI, and `/browser` verification | **PASS** — Run guide (`docs/tt04/README.md`), sample data, OpenAPI `119/137` + `4/4` (Swagger UI `/api/docs` Batch 2 `be28770c`), Final Gate 1 (`26/26`), Final Gate 2 (`0` defects), **`HOST-VERIFIED PASS (2 Batches: 5831d167, be28770c)`** |

### 2.2. Verification Summary & Host `/browser` Evidence

- **Backend M1 + Final Gate 1**: **PASS** (**`1,984/1,984` Maven Surefire tests PASS**, Spotless `785/785`, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` & `vmware.vscode-spring-boot` **`0/0`** across `32` Java files with `0` Eclipse debris, OpenAPI **`119` paths / `137` ops + `4/4` `public-jobs`**).
- **Frontend Direction A M2 + Final Gate 1**: **PASS** (`90/90` files / **`1,072/1,072` Vitest x3 `0 act()`**, `0` new CSS, CSS `dist/assets/index-*.css` **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`**, Entry JS `dist/assets/index-*.js` **`91,084 B <= 105,000 B`**, `149/149` contrast pairs, ESLint `0` / `tsc 0` / Prettier `0`).
- **Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1)**: **PASS** (**`46/46` suites, `456` cases, `4,240` assertions** + order-independent re-run after `test_evaluation_features` **`7/7` PASS**; `mock/data.json` `0` diff).
- **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2**: **PASS** (`.\check.ps1` `26/26 PASS` `17m15s`, `./check.sh` `26/26 PASS` `16m37s`; `Reviewer` + `Challenger` **`0 defects`**).
- **M3-Docs**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all exit `0`).
- **Host `/browser` Verification (`HOST-VERIFIED PASS`, `http://127.0.0.1:3000`, `2` Batches: `5831d167`, `be28770c`)**: **`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`**:
  - **Batch 1 (`5831d167`)**: Link 1 (`SUBMITTED` `evaluationId=1`, `candidate-summary -> 200`, `16/16` disabled, `0` alert), Link 2 (`DRAFT -> submit -> reopen readOnly=true`, auto-provision `MENTOR`), Link 3 (`410`) & Link 4 (`404`) Direction A error states + `Tab`/`Enter` + reload, regular `mentor1` flow (`/mentor/evaluations?context=INTERNSHIP` shows `"Đã gửi"` / `"Xem"` -> `/mentor/evaluations/1`, `0` alert).
  - **Batch 2 (`be28770c`)**: Link 3 error page **`8/8` viewports** `0` overflow/overlap; `/mentor/evaluations/1?...&mode=view` **`16/16` matrix** (`320..1920` + `640x450`, Light & Dark) `0` overflow; Link 5 (`DRAFT`) mobile submit confirm dialog **`4/4`** (`320`/`375` Light & Dark, `Escape` restores focus); Swagger UI `/api/docs` verified `/api/api-docs` = `119` paths / `137` ops and `/api/api-docs/public-jobs` = `4/4`.
