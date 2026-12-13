# PR Description — `[HS-06]` Giao diện cán bộ duyệt hồ sơ

**Proposed PR Title (copy verbatim)**:

```text
[HS-06] T022EFA: add staff profile review queue, masked preview, and audited self-declared edits
```

- **Task Code**: `T022EFA` (`HS-06` — Giao diện cán bộ duyệt hồ sơ)
- **PR**: `#41` (`feature/T022EFA-staff-profile-review` -> `develop`, cleanly reconciled onto `origin/develop` `ef5729d` with `DT-02` removed)
- **Verification Status**: **ALL PASS** — M1, M2, M3-E2E, Doc/Config Gates, and Built-in `/browser` Verification **PASS (HOST-VERIFIED, 3 BATCHES)**.
- **Detailed Guide**: [`docs/hs06/README.md`](README.md) | **Verification Evidence**: [`docs/hs06/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/hs06/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: English

### 1.1. Summary

`STAFF` can now review candidate profile publication requests end-to-end on `/staff/profile-reviews`:

- **PENDING-only queue (`GET /api/v1/staff/profile-reviews`)**: Ordered oldest submission first (`consentAt ASC, userId ASC`) via `PropertyPath.of(...)`, showing `userId`, `fullName` (safe `"Ứng viên #" + userId` fallback when blank), `classCode`, `courseName`, `submittedAt`, and `rejectedTimes`. Server-side `JpaSpecificationExecutor<CandidateProfile>` filtering supports `q` (`fullName` only with escaped `!`/`%`/`_`, never searching `email`/`phone`), `classCode`, and `courseName`; `status != PENDING` or invalid pagination returns `400 VALIDATION_ERROR`.
- **Recruiter-identical preview with `UT-03` contact masking (`GET /api/v1/staff/profiles/{userId}/preview`)**: Renders `headline`, `summary`, `dob`, `gender`, `program`, `classCode`, `courseName`, `skills` (`verifiedScore` vs `selfScore` via `SkillProfileService#toItem`), `educations`, `certificates`, and `edits` audit history while omitting `email`, `phone`, and `address` from both queue and preview DTOs.
- **Approve / Reject workflow (`POST /approve`, `POST /reject`)**: `Duyệt hồ sơ` moves `PENDING -> PUBLIC` (`409` otherwise); `Trả lại hồ sơ` requires a non-blank reason (`<= 500` chars) and moves `PENDING -> REJECTED`. After each decision, the UI reloads the queue, advances automatically to the next candidate, and focuses the status banner.
- **Audited self-declared corrections (`PUT /api/v1/staff/profiles/{userId}/self-declared`)**: Restricts edits strictly to `HEADLINE` (`<= 200`), `SUMMARY` (`<= 2000`), and `SELF_SKILL` (`[0, 100]`, `.setScale(2, RoundingMode.HALF_UP)`) with a mandatory reason (`<= 500`), rejecting verified-score or non-self fields (`VERIFIED_SCORE`, `verifiedScore`, `EMAIL`, `CLASS_CODE`, `PROGRAM`) with `400 VALIDATION_ERROR`. Uses `@Transactional(rollbackFor = Exception.class)` + injectable `Clock`, `saveAndFlush` for `@Version` optimistic locking on `HEADLINE`/`SUMMARY` (`409 CONFLICT` rolls back `profile_edits`), and `CandidateSkillLockService#acquireUserLock` for `SELF_SKILL` (replacing only `EvidenceSource.SELF` before `SkillRecomputeService#recomputeSkills`).

### 1.2. Clean Separation from `DT-02`, Merge Reconciliation & Direction A Redesign

- **Clean `DT-02` Removal & `origin/develop` (`ef5729d`) Reconciliation**: Removed all `DT-02` files (`34` added files across backend `learning/**`, frontend `features/learning/*`, E2E `test_learning_enrollment.test.mjs`, `docs/dt-02/**`, `docs/images/dt-02-*.png`) and restored `origin/develop` versions of shared files (`HS-05` `V49/V50`, `DG-02` `V47/V48`, `HS-04` `V51/V52`, `UpdateProfileRequest.Boolean`, `Clock`, `inFlightRef`), resolving all `38` `UU` conflicts.
- **Flyway Renumbering (`V43/V44 -> V53/V54`) & `V50` Seed Preservation**: Removed legacy `V35/V36/V41/V42/V43/V44` and created **`V53__staff_profile_edits_hs06.sql`** (`20` prod) and **`V54__dev_staff_profile_review_seed.sql`** (`36` dev). `V54` preserves all `9` dev users and `V50` visibility states (`candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`), seeding 1 historical `profile_edits` row for `candidate2`.
- **Frontend Direction A & Hard CSS Budget (`<= 31,744 B` gzip)**: Deleted `frontend/src/features/candidate/profile.css` and `frontend/src/features/candidate/styles/staffProfileReview.css` (`286` lines of `.spr-*` and fake `--rj-color-status-*` tokens), redesigning `StaffProfileReviewPage.tsx` with 100% shared `.rj-*` primitives (**`+0 B` CSS added -> `31,673 B` gzip**), portaled `.rj-dialog` modals (`useScrollLock`, `handleDialogTabTrap`, `Escape`/backdrop close, trigger focus restoration), synchronous `inFlightRef`, stale `selectedId` & empty-preview clearing, server-side queue filtering without client-side `useMemo` re-filtering, and `registerRoutePreloader` preserved in `App.tsx`.

### 1.3. How to Run Locally & Sample Data (`V54`)

Start a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- **Sample accounts (`V54`)**: Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD`; zero plaintext passwords in PR prose).
- **Important dev queue preparation**: Because `V54` preserves `V50` states (`candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`), a fresh dev stack starts with **`0` `PENDING` rows**. Before opening `/staff/profile-reviews` as `staff1@rikkeijobs.test`, log in as `candidate1@rikkeijobs.test` and/or `candidate3@rikkeijobs.test` and submit **Công khai hồ sơ** (`/candidate/profile` -> `"Gửi duyệt công khai"`) to populate the `PENDING` queue.

### 1.4. Screenshots

Live stack (`staff1`, `/staff/profile-reviews`):

![Staff queue and recruiter preview](../images/hs-06-staff-queue.png)

![Reject dialog with mandatory reason](../images/hs-06-staff-reject-dialog.png)

### 1.5. OpenAPI & Verification Summary

- **OpenAPI (`dev` profile only)**: **`85` paths / `99` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (all 5 `/api/v1/staff/**` endpoints protected by `@PreAuthorize("hasRole('STAFF')")` and `RoutePolicyRegistry`).
- **Backend**: `135` Surefire classes (`138` test source files), **`1,682` tests PASS** (`mvnw clean test`), Spotless `600` files clean, SpotBugs `0`, SQLFluff `0`, Real JDT.LS + SpringBoot.LS `0` errors / `0` warnings.
- **Frontend**: `76` files, **`947` tests PASS** (`StaffProfileReviewPage.test.tsx`: `11` tests, Vitest x3 `0 act()`), Prettier `15/15`, ESLint/TypeScript `0`, CSS `31,673 B` gzip (`<= 31,744 B`, `+0 B`), JS `90,118 B` gzip (`<= 105 kB`), Contrast `149/149` PASS; live Docker `:3000` mobile header measurement (`320x900` & `375x900`) confirms `header.bottom = 57 <= h1.top = 73` (`/candidate/profile`) & `119` (`/candidate`), `scrollWidth === innerWidth`, `0` overlap.
- **Gate 2 Challenger Follow-ups**: Fixed `dialog.userId` targeting + closing dialog on `409` with `shouldSuppressFocusRestore` & `shouldFocusFeedbackRef`, clamped `pageNumber` to `data.totalPages` when a `>= 2` page becomes empty after approve/reject, and added `if (queueLoading) return` in filter `onSubmit` (+ `4` regression tests).
- **Fresh Docker E2E (`:00`)**: **`36` suites, `389` test cases, `3,016` assertions (`17,963` lines) in `52.70s`** (`< 55s`) ALL PASS (`test_staff_profile_review.test.mjs`: `5` cases, `113` asserts).
- **Sync & Doc Linters**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell` all PASS.
- **Built-in `/browser` (3 Batches: `c501ce7c`, `1ef4668b`, `5e70502d`)**: **PASS (HOST-VERIFIED, 3 BATCHES)** — `0` `console.error`/`pageerror`, `0` HTTP `429`/`>= 500`; unauth `/staff/profile-reviews -> /login`; `16/16` responsive/zoom/theme combinations (`320..1920`, `200%` zoom `640x450`, Light & Dark) + Candidate `320`/`375` header (`56.80 <= 118.80` / `72.80`) with `0` horizontal overflow and `0` overlap; Direction A (`252` `.rj-*`, `0` emoji), FIFO `PENDING`, no-PII-oracle `q` filter, `UT-03` masked preview (`hasEmail: false, hasPhone: false, hasStreetWord: false`), `.rj-dialog` prefill/focus-trap/restore + `PUT /self-declared -> 200`, auto-advance to `role="status"` & `EmptyState`, `/p/{token}` & `hr2` Two-Key Door sync after withdraw (`404`), and `/api/docs` (`99` opblocks / `27` tags, `85/99` + `4/4`).

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan & Các Điểm Đã Xử Lý

- **Nghiệp vụ `HS-06` (`/staff/profile-reviews`)**: Cán bộ (`STAFF`) xử lý hàng chờ `PENDING` cũ nhất lên đầu (`consentAt ASC, userId ASC`), lọc phía máy chủ theo `q` (chỉ trên `fullName`, không tìm trên `email`/`phone`), `classCode`, `courseName`; xem trước đúng dữ liệu nhà tuyển dụng thấy với `email`/`phone`/`address` bị che hoàn toàn (`UT-03`, không có trong DTO) và dự phòng `"Ứng viên #" + userId`; duyệt (`PENDING -> PUBLIC`) hoặc trả lại kèm lý do bắt buộc (`PENDING -> REJECTED`) rồi tự động chuyển sang hồ sơ kế tiếp; sửa phần tự khai (`HEADLINE <= 200`, `SUMMARY <= 2000`, `SELF_SKILL` `[0, 100]` `.setScale(2, HALF_UP)`) có lý do bắt buộc và ghi vết `profile_edits` (chặn trường xác thực bằng `400`, bảo vệ `@Version` qua `saveAndFlush` và khóa `acquireUserLock` cho `SELF_SKILL`).
- **Tách sạch `DT-02` & Hợp nhất `origin/develop` (`ef5729d`)**: Xoá toàn bộ tệp `DT-02` (`a220ecf`) và migration cũ `V35/V36/V41/V42/V43/V44`, giải quyết toàn bộ `38` xung đột `UU`, giữ nguyên vẹn `HS-05`, `DG-02`, `HS-04` trên `develop`, đánh số Flyway mới **`V53__staff_profile_edits_hs06.sql`** (`20` prod) và **`V54__dev_staff_profile_review_seed.sql`** (`36` dev).
- **Direction A (`+0 B` CSS -> `31,673 B` gzip)**: Xoá `profile.css` và `staffProfileReview.css` (`286` dòng `.spr-*` + token giả `--rj-color-status-*`), dùng 100% lớp `.rj-*` dùng chung, `.rj-dialog` portal có bẫy/khôi phục focus, `inFlightRef`, dọn `selectedId`/`preview` khi hàng chờ rỗng và bỏ bộ lọc `appliedQuery` `useMemo` phía client.
- **Lưu ý dữ liệu mẫu (`V54` giữ `V50`)**: Stack dev mới khởi tạo giữ nguyên `candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED` nên mặc định có **`0` hồ sơ `PENDING`**; cần để `candidate1`/`candidate3` bấm `"Gửi duyệt công khai"` trước khi kiểm tra `/staff/profile-reviews` (xem thông tin tài khoản tại [`README.md`](../../README.md#-default-sample-accounts-dev-profile), không ghi mật khẩu văn bản thuần).
- **Kết quả đo thực tế**: Backend **`1,682` tests (`135` classes)** PASS, Spotless `600` files / SpotBugs `0` / SQLFluff `0` / Real LSP `0` diagnostics; OpenAPI **`85` paths / `99` ops + `4/4` `public-jobs`**; Frontend **`947` tests (`76` files; `StaffProfileReviewPage.test.tsx`: `11` tests kèm `4` regression test sửa `3` điểm Gate 2 Challenger: `dialog.userId` + đóng dialog khi `409` với `shouldSuppressFocusRestore`/`shouldFocusFeedbackRef`, clamp `pageNumber` về `data.totalPages` khi trang `>= 2` rỗng sau approve/reject, `if (queueLoading) return` trong filter `onSubmit`)** PASS, CSS **`31,673 B`** gzip (`+0 B`), JS **`90,118 B`** gzip, Contrast **`149/149`**, đo header `:3000` ở `320x900` & `375x900` xác nhận `header.bottom = 57 <= h1.top = 73` (`/candidate/profile`) & `119` (`/candidate`), `scrollWidth === innerWidth` (`0` chồng lấn); Fresh Docker E2E `:00` **`36` suites / `389` cases / `3,016` assertions** trong **`52.70s`** ALL PASS; Sync & Doc linters PASS; Antigravity `/browser` **PASS (HOST-VERIFIED, 3 BATCHES)** (`0` `console.error`/`pageerror`, `0` HTTP `429`/`>= 500`, `16/16` tổ hợp bề rộng + zoom `200%` Light/Dark `0` tràn ngang & `0` chồng lấn, `UT-03` zero PII, Two-Key Door đồng bộ sau rút công khai, `/api/docs` `99` opblocks / `27` tags).
