# Báo cáo Tổng kết Round TT-04 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: PR `#46` — Round `TT-04` (`T023B25`: Mentor IOC nhận phiếu đánh giá từ `lms-pm`)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/t023b25-tt-04` (đã hợp nhất nền `origin/develop` / `TT-03`), toàn bộ thay đổi giữ **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**:
  - Backend (`M1` + Final Gate 1): **PASS** (`1,984/1,984` Maven Surefire tests PASS, Spotless `785/785`, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` & `vmware.vscode-spring-boot` `0/0` trên `32` tệp Java với `0` rác Eclipse, OpenAPI `119` paths / `137` ops + `4/4` `public-jobs`).
  - Frontend Direction A (`M2` + Final Gate 1): **PASS** (`90/90` tệp Vitest, `1,072/1,072` tests x3 `0 act()`, `0` CSS mới, Production CSS `dist/assets/index-*.css` `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `91,084 B <= 105,000 B`, `compute-contrast.mjs` `149/149`, ESLint/tsc/Prettier `0`).
  - Docs & Config Sync (`M3-Docs`): **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` đều exit `0`).
  - Final Gate 1 (`.\check.ps1`, `./check.sh`, Docker E2E): **PASS** (`.\check.ps1` `26/26 PASS` `17m15s`; `./check.sh` `26/26 PASS` `16m37s`; Docker E2E **`46/46` suites, `456` cases, `4,240` assertions** + chạy lại độc lập thứ tự sau `test_evaluation_features` **`7/7` PASS**, `mock/data.json` `0` diff).
  - Final Gate 2 (`Reviewer` + `Challenger`): **PASS (`0` defects)**.
  - Built-in `/browser` Verification (`2` Batches: `5831d167`, `be28770c` tại `http://127.0.0.1:3000`): **`HOST-VERIFIED PASS`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/tt04/PHASE0_ACK.md`)

- Toàn bộ tài liệu đặc tả (`TT-04_T023B25.md`, `SPEC.md`), tệp mẫu chuẩn (`docs/tt03/*`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`) và `16` quy tắc `.claude/rules/` đã được đọc đầy đủ trước khi triển khai.
- Nhật ký `Re-read:` được ghi nhận đầy đủ tại `docs/tt04/PHASE0_ACK.md` trước từng nhóm thay đổi (`M0`, `M2`, `M1`, `M3-Docs`, `M3-E2E`/`M3-Mock`, sửa Option B `InternshipBatchResolver`, `MentorEvaluationFormPage` fallback, chạy E2E độc lập thứ tự và cập nhật `Final Docs`).

---

## 2. Tóm tắt Kiến trúc Option B & Khắc phục Kỹ thuật `TT-04`

| Hạng mục / Rủi ro | Giải pháp Triệt để Đã Triển khai | Kiểm chứng |
|---|---|---|
| **1. Flyway `V71` & Rule 14 (`evaluation_links`)** | Xóa `V35` sai thứ tự; tạo `V71__create_evaluation_links.sql` (`29` prod / `54` dev), khai báo `integration/pm/package-info.java`, dùng `BIGINT` vô hướng cho `user_id`/`evaluation_id` (không FK vật lý chéo module), lưu duy nhất `token_hash` SHA-256 `64` ký tự với `uq_evaluation_links_token_hash`; cập nhật đủ `17` test đếm migration (`28->29`, `53->54`, `"71"`). | `mvnw test` (`1,984/1,984`) + SQLFluff `0` PASS |
| **2. Bảo mật `X-Service-Key`, Token Entropy & Validation** | `PmEvaluationLinkController` kiểm tra `X-Service-Key` khác rỗng theo thời gian hằng (`MessageDigest.isEqual` -> `401 INVALID_SERVICE_KEY`); lọc ký tự điều khiển/ẩn trước `trim()`, xác thực email ASCII, token `32` byte `SecureRandom`, TTL `7` ngày dùng `Clock`, không ghi log token thô hay URL chứa token. | `EvaluationLink*Test`, SpotBugs `0/0` PASS |
| **3. Chống Race Condition & Kiến trúc Option B (`InternshipBatchResolver`)** | `IdentityPublicServiceImpl#createOrFindMentorSession` cấp tài khoản `MENTOR` trong `REQUIRES_NEW` + retry `DataIntegrityViolationException` (`409`/`403`); `EvaluationServiceImpl#findOrCreateInternshipEvaluation` giữ `pg_advisory_xact_lock`. Dùng chung `InternshipBatchResolver` (`InternshipPublicService`) trong `findExistingInternshipEntity`, `getCandidateSummary` (giữ chặt anti-IDOR `404`), `getEvaluation` / `ResolveEvaluationLinkResponse.batchId`, và `MentorEvaluationServiceImpl#getInternshipTasks` (tải `allAssignments` 1 lần -> dựng `assignedBatchesByUserId` chưa lọc -> đối chiếu 2 lượt exact-wins-over-legacy -> `O(1)` SQL). | `mvnw test` (`1,984/1,984`), Real LSP `0/0` (`32` files), Docker E2E `46/46` PASS |
| **4. Direction A `/evaluate/:token` (`0` CSS mới) & Defensive Fallback** | `MentorEvaluationLinkPage` (`App.tsx` + `features/assessment/index.ts`) dùng 100% lớp `.rj-*`, lưu JWT trong RAM, chuyển hướng `DG-04` (`&mode=view` khi `SUBMITTED`), lỗi `410`/`404`/`409`/`403` hướng dẫn liên hệ cán bộ. `MentorEvaluationFormPage.tsx` bổ sung phòng thủ `evaluationId: matched.evaluationId ?? detail.id` (`0` CSS thay đổi). | Vitest `90/90` (`1,072/1,072` x3 `0 act()`), CSS `31,692 B` / `31,557 B`, Entry JS `91,084 B`, Contrast `149/149`, `/browser` PASS |

---

## 3. Giới hạn Đã biết & Đề xuất Tiếp theo (`Known Limitation / Follow-Up Proposal`)

- `EvaluationServiceImpl#createEvaluation` (`POST /api/v1/evaluations`) giữ kiểm tra trùng lặp theo `batchId` chính xác dưới Option B vì `V8__dev_evaluation_seed.sql` seed `evaluations.id = 1` với `batch_id = '1'` cũ và bài test E2E đã hợp nhất `TC-T1-DG01-03` (`e2e/tier1-features/test_evaluation_features.test.mjs`) dựa vào việc tạo phiếu mới trên `(userId = 1, IOC-JB-2026-09)`.
- **Đề xuất**: Mở một PR riêng sau chu kỳ này để chuẩn hóa dữ liệu seed `V8` (`batch_id = '1'` -> `'IOC-JB-2026-09'`) và tách `TC-T1-DG01-03` sang một đợt thực tập tạm biệt lập.

---

## 4. Bảng Tổng hợp Trạng thái Kiểm chứng

| Cổng / Công cụ | Trạng thái | Bằng chứng / Ghi chú |
|---|---|---|
| **Backend M1 + Final Gate 1 (`mvnw`, Spotless, SpotBugs, SQLFluff, Real LSP)** | **PASS** | **`1,984/1,984` Maven Surefire tests PASS**; Spotless `785/785`; SpotBugs `0/0`; SQLFluff `0`; Real `redhat.java` & `vmware.vscode-spring-boot` **`0/0`** trên `32` tệp Java (`0` rác Eclipse); OpenAPI **`119` paths / `137` ops + `4/4` `public-jobs`** |
| **Frontend Direction A M2 + Final Gate 1 (`Vitest x3`, `CSS`, `Entry JS`, `contrast`)** | **PASS** | **`90/90` tệp / `1,072/1,072` tests x3 PASS (`0 act()`)**; `0` CSS mới; CSS `dist/assets/index-*.css` **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`**; Entry JS `dist/assets/index-*.js` **`91,084 B <= 105,000 B`**; `compute-contrast.mjs` **`149/149`**; ESLint `0` / `tsc 0` / Prettier `0` |
| **Docs & Config Sync (`M3-Docs`)** | **PASS** | `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` đều exit `0` |
| **Fresh Docker E2E (`M3-E2E` + Final Gate 1)** | **PASS** | **`46/46` suites (`456` cases, `4,240` asserts)** + chạy lại độc lập thứ tự sau `test_evaluation_features` (**`7/7` PASS**); `mock/data.json` `0` diff |
| **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2 (`Reviewer`, `Challenger`)** | **PASS** | `.\check.ps1`: **`26/26 PASS` (`17m15s`)**; `./check.sh`: **`26/26 PASS` (`16m37s`)**; Gate 2 (`Reviewer` + `Challenger`): **`0` defects** |
| **Built-in `/browser` Verification (`2` Batches: `5831d167`, `be28770c`)** | **`HOST-VERIFIED PASS`** | **`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`**; Batch 1 (`5831d167`): Link 1 (`SUBMITTED` `evaluationId=1`, `candidate-summary -> 200`, `16/16` disabled, `0` alert), Link 2 (`DRAFT -> submit -> reopen readOnly=true`, tự tạo `MENTOR`), Link 3 (`410`) & Link 4 (`404`) Direction A error states + `Tab`/`Enter` + reload, luồng `mentor1` thường (`/mentor/evaluations?context=INTERNSHIP` -> `"Đã gửi"` / `"Xem"` -> `/mentor/evaluations/1`, `0` alert); Batch 2 (`be28770c`): trang lỗi Link 3 `8/8` viewports `0` tràn/chồng lấn, `/mentor/evaluations/1?...&mode=view` `16/16` ma trận (`320..1920` + `640x450`, Light & Dark) `0` tràn, Link 5 (`DRAFT`) hộp thoại xác nhận nộp trên mobile `4/4` (`320/375` Light & Dark, `Escape` trả focus), Swagger UI `/api/docs` đủ `119/137` + `4/4`. |
