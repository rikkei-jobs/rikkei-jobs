# T022EFA — HS-06: Giao diện cán bộ duyệt hồ sơ / Staff Profile Review Queue, Masked Preview & Self-Declared Edits

- **Task / PR**: `T022EFA` (`HS-06`, PR `#41`)
- **Branch**: `feature/T022EFA-staff-profile-review` (rebased/merged cleanly onto `origin/develop` `ef5729d`, cleanly separated from `DT-02`)
- **Target Branch**: `develop`
- **Migrations**: `V53__staff_profile_edits_hs06.sql` (prod), `V54__dev_staff_profile_review_seed.sql` (dev)

---

## Part 1: English

### 1.1. Behaviour & Data Boundaries

`STAFF` opens **Duyệt hồ sơ** (`/staff/profile-reviews`) and works the `PENDING` queue oldest-first (`consentAt ASC, userId ASC`):

- **Queue (`GET /api/v1/staff/profile-reviews`)**: Accepts only `status=PENDING` (case-insensitive; any other status returns `400 VALIDATION_ERROR`). Each row shows `userId`, `fullName` (falling back safely to `"Ứng viên #" + userId` when blank without reading `email`), `classCode`, `courseName`, `submittedAt`, and `rejectedTimes` (counted from `profile_reviews` `REJECT` rows). Filtering by `q` (matches `fullName` only with escaped `!`/`%`/`_`, never searching `email`/`phone` to prevent a PII oracle), `classCode`, and `courseName` runs server-side via `JpaSpecificationExecutor<CandidateProfile>`. Pagination is 1-based (`default = 20`, `max = 100`).
- **Recruiter-Identical Masked Preview (`GET /api/v1/staff/profiles/{userId}/preview`)**: Shows exactly what recruiters see upon approval — `headline`, `summary`, `dob`, `gender`, `program`, `classCode`, `courseName`, `skills` (`verifiedScore` vs `selfScore` via `SkillProfileService#toItem`), `educations`, `certificates`, and `edits` audit trail — while **always masking contacts (`email`, `phone`, `address` do not exist in the DTO)** (`UT-03` contact-hiding rule). Unknown `userId` returns `404 NOT_FOUND`.
- **Approve / Reject (`POST /approve`, `POST /reject`)**: `Duyệt hồ sơ` transitions `PENDING -> PUBLIC` (`409 INVALID_VISIBILITY_TRANSITION` otherwise); `Trả lại hồ sơ` requires a trimmed non-blank reason (`<= 500` chars) and transitions `PENDING -> REJECTED`. After either decision, the UI reloads the queue, advances automatically to the next candidate, and focuses the status banner.
- **Self-Declared Edits (`PUT /api/v1/staff/profiles/{userId}/self-declared`)**: Lets `STAFF` correct only `HEADLINE` (`<= 200` chars), `SUMMARY` (`<= 2000` chars), or `SELF_SKILL` (`[0, 100]`, scaled with `RoundingMode.HALF_UP` to `2` decimals), always with a mandatory non-blank `reason` (`<= 500` chars). Verified fields (`VERIFIED_SCORE`, `verifiedScore`, `EMAIL`, `CLASS_CODE`, `PROGRAM`) return `400 VALIDATION_ERROR`. Every edit records one row in `profile_edits(user_id, field, old_value, new_value, reason, staff_id, created_at)` inside `@Transactional(rollbackFor = Exception.class)` using injectable `Clock`: `HEADLINE`/`SUMMARY` flush `@Version` via `saveAndFlush` (`409 CONFLICT` rolls back `profile_edits`), while `SELF_SKILL` acquires `CandidateSkillLockService#acquireUserLock` and replaces only the `EvidenceSource.SELF` row before invoking `SkillRecomputeService#recomputeSkills` (verified scores and verified evidences remain untouched).

### 1.2. Database Migrations (`V53`, `V54`) & Seed Preservation

`origin/develop` (`ef5729d`) already occupies `V1..V52` (`HS-05` `V49`/`V50`, `HS-04` `V51`/`V52`) with `flyway.out-of-order = false`. Legacy `V35/V36` (old `HS-05`), `V41/V42` (`DT-02`), and `V43/V44` (old `HS-06`) were removed and HS-06 migrations were numbered sequentially above `V52`:

- **`V53__staff_profile_edits_hs06.sql` (prod DDL, `20` prod migrations total)**: Creates `profile_edits` (with scalar `user_id` and `staff_id`, zero cross-module FKs, `chk_profile_edits_field`, `chk_profile_edits_reason`), `idx_profile_edits_user_id_created_at`, `idx_candidate_profiles_class_code`, and `idx_candidate_profiles_course_name`.
- **`V54__dev_staff_profile_review_seed.sql` (dev DML, `36` dev migrations total)**: Preserves all `9` dev users and `V50` visibility states (`candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`), seeding 1 historical `profile_edits` row for `candidate2` (`staff_id = 7`, matching `V32` summary) with `WHERE NOT EXISTS` and `setval`.
- **Important Dev Queue Note**: Because `V54` intentionally preserves `V50` states so visibility, CV, and evaluation suites remain deterministic, a freshly booted dev stack starts with **`0` `PENDING` profiles**. Before opening `/staff/profile-reviews` for manual or `/browser` walkthroughs, submit `candidate1` and/or `candidate3` via **Công khai hồ sơ** (`/candidate/profile` -> `"Gửi duyệt công khai"`) or `POST /api/v1/profiles/me/publish` with `{"consent": true}`.

### 1.3. Run Locally & Sample Accounts

Follow [local development](../02-local-development-troubleshooting.md) or start a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for dev seed credentials (`DEV_SEED_PASSWORD`; never store plaintext passwords in docs):

1. Log in as `candidate1@rikkeijobs.test` (`PRIVATE` in `V50`) and/or `candidate3@rikkeijobs.test` (`REJECTED` in `V50`) and submit **Gửi duyệt công khai** so the `PENDING` queue has items.
2. Log in as `staff1@rikkeijobs.test` (`STAFF`) and open **Duyệt hồ sơ** (`/staff/profile-reviews`).
3. Verify `hr2@rikkeijobs.test` (`HR`), `candidate2@rikkeijobs.test` (`CANDIDATE`), `mentor1@rikkeijobs.test` (`MENTOR`), and `admin1@rikkeijobs.test` (`ADMIN`) receive `403 FORBIDDEN` on `/api/v1/staff/**`.

### 1.4. API Contract (`85` Paths / `99` Operations + `4/4` Public Jobs)

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/staff/profile-reviews?status=PENDING&q=&classCode=&courseName=&page=1&size=20&sort=submittedAt,asc` | `STAFF` | `PENDING` queue, oldest first, server-side `q`/`classCode`/`courseName` filters |
| `GET /api/v1/staff/profiles/{userId}/preview` | `STAFF` | Recruiter-identical preview; contacts omitted (`UT-03` masking) |
| `POST /api/v1/staff/profiles/{userId}/approve` | `STAFF` | `PENDING -> PUBLIC`, else `409` |
| `POST /api/v1/staff/profiles/{userId}/reject` | `STAFF` | `{reason}` required (`<= 500`); `PENDING -> REJECTED` |
| `PUT /api/v1/staff/profiles/{userId}/self-declared` | `STAFF` | `{field, value, reason, skillId?}` (`HEADLINE`/`SUMMARY`/`SELF_SKILL`) -> preview |

All five endpoints carry `@PreAuthorize("hasRole('STAFF')")` and explicit `RoutePolicyRegistry` rules (`HR`/`CANDIDATE`/`MENTOR`/`ADMIN` -> `403 FORBIDDEN`, `hr1` `mustChangePassword` -> `403 MUST_CHANGE_PASSWORD`, anonymous -> `401 UNAUTHORIZED`). OpenAPI (`dev` profile) exposes **`85` paths / `99` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs`.

### 1.5. Frontend Experience & Screenshots

`StaffProfileReviewPage` (`/staff/profile-reviews`) adheres strictly to **Direction A**: `profile.css` and `staffProfileReview.css` (`286` lines of `.spr-*` + fake `--rj-color-status-*` tokens) were deleted, reusing 100% existing `.rj-*` shared primitives (`+0 B` CSS -> **`31,673 B`** gzip `<= 31,744 B`; Entry JS **`90,118 B`** gzip `<= 105 kB`), portaled `.rj-dialog` modals (`useScrollLock`, `handleDialogTabTrap`, `Escape`/backdrop close, trigger focus restoration), synchronous `inFlightRef` guard, stale `selectedId` & empty-preview cleanup, server-side filtering without client-side `useMemo` re-filtering, and `registerRoutePreloader` preserved in `App.tsx`.

Initial implementation screenshots on disk (`docs/images/`):

![Staff queue and recruiter preview](../images/hs-06-staff-queue.png)

![Reject dialog with mandatory reason](../images/hs-06-staff-reject-dialog.png)

### 1.6. Verification Summary

- **Backend**: **`135` Surefire test classes (`138` test source files), `1,682` tests PASS** (`mvnw clean test`, Spotless `600` files clean, SpotBugs `0`, SQLFluff `0`, Real JDT.LS + SpringBoot.LS `0` errors / `0` warnings).
- **Frontend**: **`76` test files, `947` tests PASS** (Vitest x3 `0 act()`), Prettier `15/15`, ESLint/TypeScript `0`, CSS `31,673 B` gzip (`<= 31,744 B`, `+0 B`), JS `90,118 B` gzip (`<= 105 kB`), Contrast `149/149` PASS.
- **E2E (Fresh Docker `:00`)**: **`36` suites, `389` test cases, `3,016` assertions, `17,963` lines** in **`52.70s`** (`< 55s`) ALL PASS (`test_staff_profile_review.test.mjs`: `5` cases, `113` asserts).
- **Built-in `/browser`**: **PASS (HOST-VERIFIED, 3 BATCHES)** (`0` `console.error`/`pageerror`, `0` HTTP `429`/`>= 500`, `16/16` width+zoom+theme combinations clean with `0` horizontal overflow and `0` overlap, `UT-03` zero contact leakage, and `/api/docs` `99` opblocks / `27` tags).
- See [verification evidence](VERIFICATION.md) and [round report (VI)](ROUND_REPORT.md).

---

## Part 2: Vietnamese Section / Bản dịch Tiếng Việt

### 2.1. Hành vi & Bảo vệ Dữ liệu

`STAFF` mở **Duyệt hồ sơ** (`/staff/profile-reviews`) để xử lý hàng chờ `PENDING` theo thứ tự gửi sớm nhất lên đầu (`consentAt ASC, userId ASC`):

- **Hàng chờ (`GET /api/v1/staff/profile-reviews`)**: Chỉ chấp nhận `status=PENDING` (khác giá trị này trả `400 VALIDATION_ERROR`). Mỗi dòng hiển thị `userId`, `fullName` (dự phòng an toàn `"Ứng viên #" + userId` khi rỗng mà không đọc `email`), `classCode`, `courseName`, `submittedAt` và `rejectedTimes`. Bộ lọc `q` (chỉ tìm theo `fullName` có thoát `!`/`%`/`_`, tuyệt đối không tìm trên `email`/`phone` để tránh oracle PII), `classCode` và `courseName` chạy hoàn toàn phía máy chủ qua `JpaSpecificationExecutor<CandidateProfile>`. Phân trang bắt đầu từ `1` (`default = 20`, `max = 100`).
- **Xem trước che liên hệ (`GET /api/v1/staff/profiles/{userId}/preview`)**: Hiển thị đúng phần nhà tuyển dụng được phép xem — `headline`, `summary`, `dob`, `gender`, `program`, `classCode`, `courseName`, `skills` (phân biệt `verifiedScore` và `selfScore` qua `SkillProfileService#toItem`), `educations`, `certificates` và lịch sử `edits` — **loại bỏ hoàn toàn `email`, `phone`, `address` khỏi DTO** (quy tắc `UT-03`). Thiếu hồ sơ trả `404 NOT_FOUND`.
- **Duyệt / Trả lại (`POST /approve`, `POST /reject`)**: Duyệt chuyển `PENDING -> PUBLIC` (trạng thái khác trả `409`); Trả lại bắt buộc lý do không rỗng (`<= 500` ký tự) và chuyển `PENDING -> REJECTED`. Sau khi quyết định, giao diện tải lại hàng chờ, tự động chuyển sang ứng viên kế tiếp và đưa focus vào banner thông báo.
- **Sửa phần tự khai (`PUT /api/v1/staff/profiles/{userId}/self-declared`)**: Chỉ cho phép sửa `HEADLINE` (`<= 200`), `SUMMARY` (`<= 2000`) hoặc `SELF_SKILL` (`[0, 100]` ép `RoundingMode.HALF_UP` `2` chữ số thập phân) kèm lý do bắt buộc (`<= 500`). Mọi nỗ lực sửa trường xác thực (`VERIFIED_SCORE`, `verifiedScore`, `EMAIL`, `CLASS_CODE`, `PROGRAM`) trả `400 VALIDATION_ERROR`. Mỗi lần sửa ghi 1 dòng vào `profile_edits` trong `@Transactional(rollbackFor = Exception.class)` dùng `Clock` tiêm được: `HEADLINE`/`SUMMARY` gọi `saveAndFlush` bảo vệ `@Version` (`409 CONFLICT` rollback `profile_edits`), còn `SELF_SKILL` xin khóa `CandidateSkillLockService#acquireUserLock` và chỉ thay dòng `EvidenceSource.SELF` trước khi gọi `SkillRecomputeService#recomputeSkills` (bảo toàn `verifiedScore` và chứng cứ đã xác thực).

### 2.2. Migration (`V53`, `V54`), Dữ liệu Mẫu & Cách chạy

- Trên `origin/develop` (`ef5729d`), Flyway đã chiếm tới `V52` (`HS-05` `V49/V50`, `HS-04` `V51/V52`), nên PR `#41` xoá `V35/V36/V41/V42/V43/V44` và đánh số mới **`V53__staff_profile_edits_hs06.sql`** (**`20` prod**) + **`V54__dev_staff_profile_review_seed.sql`** (**`36` dev**).
- **`V54` giữ nguyên `9` users và trạng thái `V50`** (`candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`), chỉ seed 1 bản ghi `profile_edits` mẫu cho `candidate2`. Do đó, **stack dev mới khởi tạo có `0` hồ sơ `PENDING`** cho tới khi ứng viên (ví dụ `candidate1` hoặc `candidate3`) bấm `"Gửi duyệt công khai"` trên `/candidate/profile` trước khi kiểm tra `/staff/profile-reviews`.
- Khởi chạy stack sạch theo [hướng dẫn local](../02-local-development-troubleshooting.md), tra cứu thông tin đăng nhập dev tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không lưu mật khẩu văn bản thuần trong tài liệu).
- Xem chi tiết kiểm chứng tại [VERIFICATION.md](VERIFICATION.md) và [ROUND_REPORT.md](ROUND_REPORT.md).
