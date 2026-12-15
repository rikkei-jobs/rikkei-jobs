# T022E95 — HS-05: Consent-Based Profile Publication & Staff Review / Công khai Hồ sơ có Đồng ý & Cán bộ Duyệt

- **Task / PR**: `T022E95` (`HS-05`, PR `#32`)
- **Branch**: `feature/t022e95-profile-visibility` (merged with `develop` `965efed`)
- **Target Branch**: `develop`
- **Migrations**: `V49__profile_visibility_hs05.sql` (prod), `V50__dev_profile_visibility_seed.sql` (dev)

---

## Part 1: English

### 1.1. Behaviour & Two-Key Door State Machine

Recruiter visibility is a **Two-Key Door**. `candidate_profiles.is_public` records the candidate's explicit consent from HS-05, and `candidate_profiles.visibility` records the staff review gate:

```text
PRIVATE --submit(consent: true)--> PENDING --approve--> PUBLIC
                                      |--reject(reason)--> REJECTED --submit(consent: true)--> PENDING
                                      |--withdraw--------> PRIVATE
PUBLIC  --withdraw------------------> PRIVATE
```

A recruiter sees a candidate profile only when **both** conditions hold (`is_public = true AND visibility = 'PUBLIC'`), enforced centrally by:

- `CandidateProfile#isVisibleToRecruiters()`
- `CandidateProfileRepository#existsByUserIdAndPublicProfileTrueAndVisibility(userId, ProfileVisibility.PUBLIC)`
- `ProfileVisibilityService#isVisibleToRecruiters(Long userId)`
- Cross-module contract `CandidatePublicService#isProfilePublic(Long candidateUserId)` (reused by `internship` and `candidate` HR read paths, and ready for `DN-03`, `DN-06`, `UT-03`, and `HS-06`).

Key invariants:

- **Consent opt-in and immediate withdrawal**: `POST /api/v1/profiles/me/publish` with `{consent: true}` sets `visibility = 'PENDING'`, `is_public = true`, and `consent_at = OffsetDateTime.now(clock)`. `POST /api/v1/profiles/me/withdraw` immediately sets `visibility = 'PRIVATE'`, `is_public = false`, and `consent_withdrawn_at = OffsetDateTime.now(clock)`, so HR receives `404 NOT_FOUND` on the very next request across `/profiles/{userId}/skills`, `/evaluations`, `/portfolio`, `/internships`, and `/files/{id}` (without exposing `email` or `phone`; legitimate `UT-01`/`UT-02` `cv-snapshot` endpoints remain governed by `OwnershipGuard.requireCompanyAccess`).
- **HS-02 edit isolation**: `PUT /api/v1/profiles/me` cannot grant or revoke publication consent; passing `publicProfile = true` fails loudly with `400 VALIDATION_ERROR`.
- **Audit trail & optimistic locking**: Every accepted transition writes one `profile_reviews` row (`SUBMIT`, `APPROVE`, `REJECT`, `WITHDRAW`) with scalar `user_id`, `actor_id`, mandatory trimmed `reason` (for `REJECT`, `<= 500` chars), and `created_at` (zero physical FKs to `users`, Rule 14). `@Version` on `CandidateProfile` paired with `saveAndFlush` inside `@Transactional(rollbackFor = Exception.class)` fails fast on concurrent writes (`409 CONFLICT`) and rolls back `profile_reviews` inserts.
- **Invalid transitions & validation**: Invalid state transitions return `409 INVALID_VISIBILITY_TRANSITION`. Missing/false consent, blank/over-length rejection reasons, `status != PENDING`, or invalid `page`/`size`/`sort` parameters return `400 VALIDATION_ERROR`.
- **Legacy migration safety**: `V49` moves any pre-existing `is_public = true` rows to `visibility = 'PRIVATE', is_public = FALSE` so legacy checkboxes never bypass staff approval.

### 1.2. Database Migrations (`V49`, `V50`) & `develop` Compatibility (`V1..V50`)

After merging `develop` (`965efed`, which already applies `V1..V34` plus `DG-02` `V47`/`V48`), `HS-05` renumbered its migrations (`V35/V36 -> V49/V50`) because empirical upgrade testing against `origin/develop` (`outOfOrder=false`) triggered `FlywayValidateException` on lower-numbered versions after `V47`/`V48`:

- **`V49__profile_visibility_hs05.sql`** (`backend/src/main/resources/db/migration/`):
  - Adds `visibility`, `consent_at`, `consent_withdrawn_at`, and `version` (`DEFAULT 0`) to `candidate_profiles`.
  - Creates `idx_candidate_profiles_visibility (visibility, consent_at, user_id)` and **`idx_candidate_profiles_visibility_updated_at (visibility, updated_at)`** (required by `HS-06`).
  - Creates `profile_reviews` plus `idx_profile_reviews_user_id_created_at` and `idx_profile_reviews_latest_rejection`.
- **`V50__dev_profile_visibility_seed.sql`** (`backend/src/main/resources/db/migration-dev/`):
  - Dev-only seed (referencing `V32__dev_candidate_profile_seed.sql`): sets `candidate2` (`user_id = 2`) to `PUBLIC`, `candidate3` (`user_id = 3`) to `REJECTED` with a rejection reason, leaves `candidate1` (`user_id = 1`) as `PRIVATE`, and uses a **per-row idempotent guard** (`WHERE NOT EXISTS (...)` keyed on `(user_id, action, actor_id)`) for `profile_reviews` seed rows.
- **Verified sequential upgrade & counts**: `ProfileVisibilityIntegrationTest.upgradeFromDevelopBaselineAppliesV49AndV50InOrder` proves clean upgrades from `origin/develop` on both `prod` (`17 -> 18`, adding `49`) and `dev` (`30 -> 32`, adding `49`, `50`) with `outOfOrder=false`. **Merge note for `HS-06` (PR `#41`)**: after PR `#32` merges, `HS-06` will need to renumber its migrations above `V50`.

### 1.3. Frontend Experience (`CandidateProfilePage` & `ProfileVisibilitySection`)

- **Synchronized 4-state badges in `CandidateProfilePage`**: `ProfileVisibilitySection` notifies `CandidateProfilePage` via `onVisibilityChange?: (state: ProfileVisibilityState | null) => void`. The summary card and left contact summary render exact 4-state labels (`PUBLIC` -> `"Công khai"` / `"Đang công khai"`, `PENDING` -> `"Chờ duyệt"` / `"Chưa công khai (chờ duyệt)"`, `REJECTED` -> `"Bị trả lại"` / `"Chưa công khai (bị trả lại)"`, `PRIVATE` -> `"Riêng tư"` / `"Đang riêng tư"`), and show a neutral `"Đang kiểm tra..."` state when `visibilityState === null && profile.publicProfile === true` instead of falsely displaying `"Công khai"`.
- **Direction A primitives, concurrency guard & accessibility**: `ProfileVisibilitySection` uses `.rj-surface-card`, `<SectionTitle />`, `<ListSkeleton />`, `<ErrorState />`, `.rj-badge*`, `.rj-alert*`, `.hs-checkbox-row` (`>= 44px` touch target), `aria-describedby` consent hint, intentional focus restoration (`statusBannerRef.current?.focus()` with `tabIndex={-1}`) when publish/withdraw unmounts the action button, synchronous `inFlightRef` guard preventing duplicate rapid double-clicks on Publish, Withdraw, and history pagination before React commits `disabled={busy}`, `AbortController` + request sequence guard (`requestSeqRef`), inline pagination error preservation, and empty-page recovery (`"Về trang 1"`).

### 1.4. Run Locally & Sample Accounts

Follow [local development troubleshooting](../02-local-development-troubleshooting.md) or start a clean Docker Compose stack with `--env-file .env.example` (required when re-running E2E suites because `test_profile_visibility.test.mjs` appends `profile_reviews` audit rows for `candidate1`):

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- Web UI: `http://127.0.0.1:3000`
- Backend API: `http://127.0.0.1:8080`
- OpenAPI (`dev` profile only): `http://127.0.0.1:8080/api/docs` and `http://127.0.0.1:8080/api/api-docs` (`77` paths / `88` operations, plus `3` paths / `3` operations at `/api/api-docs/public-jobs`).
- Sample accounts: see [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD` in dev profile; never store plaintext passwords in docs).
  - `candidate1@rikkeijobs.test` (`PRIVATE` initial seed)
  - `candidate2@rikkeijobs.test` (`PUBLIC` initial seed)
  - `candidate3@rikkeijobs.test` (`REJECTED` initial seed with `lastRejectionReason`)
  - `staff1@rikkeijobs.test` (`STAFF` reviewer, `user_id = 7`)

### 1.5. API Contract (7 Operations)

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/profiles/me/visibility` | `CANDIDATE` | Current visibility state and latest rejection reason (when `REJECTED`) |
| `POST /api/v1/profiles/me/publish` | `CANDIDATE` | `{consent: true}` -> `PENDING`; missing/false consent -> `400` |
| `POST /api/v1/profiles/me/withdraw` | `CANDIDATE` | `PENDING`/`PUBLIC` -> `PRIVATE` immediately; else `409` |
| `GET /api/v1/profiles/me/review-history` | `CANDIDATE` | Paginated audit trail (`page=1..`, `size=1..100`, `sort=createdAt,desc\|asc`) |
| `GET /api/v1/staff/profile-reviews?status=PENDING` | `STAFF` | Bounded pending queue (`sort=submittedAt,asc\|desc`, `consent_at` + `user_id` tie-breaker) |
| `POST /api/v1/staff/profiles/{userId}/approve` | `STAFF` | `PENDING` -> `PUBLIC`, invalid `userId` -> `400`, missing -> `404`, non-pending -> `409` |
| `POST /api/v1/staff/profiles/{userId}/reject` | `STAFF` | `{reason}` mandatory (trimmed, `1..500`); `PENDING` -> `REJECTED`, else `400`/`404`/`409` |

### 1.6. Screenshots (Initial Implementation, `candidate1`)

![Private: consent unchecked, publish disabled, history below](../images/hs-05-visibility-private.png)

![Pending: waiting for staff, withdraw available](../images/hs-05-visibility-pending.png)

![Rejected: the reason is shown in the warning block and in the history](../images/hs-05-visibility-rejected.png)

![Public: visible to recruiters, withdraw available](../images/hs-05-visibility-public.png)

### 1.7. Verification & E2E Coverage

- Backend unit & Testcontainers suite (`1,633` tests across `128` classes: `ProfileVisibilityServiceTest` `30/30`, `ProfileVisibilityIntegrationTest` `11/11` including `upgradeFromDevelopBaselineAppliesV49AndV50InOrder`, `OpenApiCoverageIntegrationTest`, `DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `AiGovernanceIntegrationTest`, etc.).
- Frontend Vitest suite (`918/918` across `73` files `x3`, `0` `act()` warnings, including `inFlightRef` double-click regression tests in `ProfileVisibilitySection.test.tsx` and `CandidateProfilePage.test.tsx` race fix) & `compute-contrast.mjs` (`149/149`).
- Opaque-box Tier-1 E2E suite `e2e/tier1-features/test_profile_visibility.test.mjs` (`TC-T1-HS05-01..04`) using `loginUser` across `:8080` and `:3000`, verifying `V50` seed states, `400`/`409`/`401`/`403`/`404` boundaries, `PUT /profiles/me` bypass rejection, zero PII leakage, `cv-snapshot` preservation, and preserving `V50` seed states (`candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`).
- See [verification evidence](VERIFICATION.md) for raw execution commands and verified outputs.

---

## Part 2: Vietnamese Section / Bản dịch Tiếng Việt

### 2.1. Hành vi & Máy trạng thái Hai Chìa Khóa (Two-Key Door)

Quyền xem hồ sơ của nhà tuyển dụng tuân theo cơ chế **Hai Chìa Khóa**. Cột `candidate_profiles.is_public` ghi nhận ý định đồng ý công khai của ứng viên qua HS-05, còn `candidate_profiles.visibility` là cổng duyệt của cán bộ:

```text
PRIVATE --gửi duyệt (consent: true)--> PENDING --duyệt--> PUBLIC
                                          |--từ chối (reason)--> REJECTED --gửi lại (consent: true)--> PENDING
                                          |--rút----------------> PRIVATE
PUBLIC  --rút--------------------------> PRIVATE
```

Nhà tuyển dụng chỉ thấy hồ sơ khi **cả hai** điều kiện thỏa mãn (`is_public = true AND visibility = 'PUBLIC'`), được kiểm soát tập trung qua:

- `CandidateProfile#isVisibleToRecruiters()`
- `CandidateProfileRepository#existsByUserIdAndPublicProfileTrueAndVisibility(userId, ProfileVisibility.PUBLIC)`
- `ProfileVisibilityService#isVisibleToRecruiters(Long userId)`
- Hợp đồng liên module `CandidatePublicService#isProfilePublic(Long candidateUserId)` (được dùng bởi `internship`, các luồng HR trong `candidate`, và sẵn sàng cho `DN-03`, `DN-06`, `UT-03`, `HS-06`).

Các bất biến chính:

- **Đồng ý công khai và rút hiệu lực ngay**: `POST /api/v1/profiles/me/publish` với `{consent: true}` đặt `visibility = 'PENDING'`, `is_public = true` và `consent_at = OffsetDateTime.now(clock)`. `POST /api/v1/profiles/me/withdraw` đặt ngay `visibility = 'PRIVATE'`, `is_public = false` và `consent_withdrawn_at = OffsetDateTime.now(clock)`, khiến HR nhận `404 NOT_FOUND` ngay ở request kế tiếp trên `/profiles/{userId}/skills`, `/evaluations`, `/portfolio`, `/internships` và `/files/{id}` (không lộ `email`/`phone`; các endpoint `cv-snapshot` của `UT-01`/`UT-02` vẫn kiểm soát theo `OwnershipGuard.requireCompanyAccess`).
- **Cô lập chỉnh sửa HS-02**: `PUT /api/v1/profiles/me` không thể cấp hoặc thu hồi đồng ý công khai; truyền `publicProfile = true` trả lỗi `400 VALIDATION_ERROR`.
- **Lịch sử kiểm toán & khóa lạc quan**: Mỗi lần chuyển hợp lệ ghi 1 dòng `profile_reviews` (`SUBMIT`, `APPROVE`, `REJECT`, `WITHDRAW`) với ID vô hướng `user_id`, `actor_id`, `reason` cắt khoảng trắng (bắt buộc khi `REJECT`, `<= 500` ký tự) và `created_at` (không khóa ngoại vật lý tới `users`, Rule 14). `@Version` trên `CandidateProfile` cùng `saveAndFlush` trong `@Transactional(rollbackFor = Exception.class)` phát hiện xung đột ghi đồng thời sớm (`409 CONFLICT`) và rollback bản ghi `profile_reviews`.
- **Di trú dữ liệu cũ an toàn**: `V49` đưa mọi hồ sơ cũ từng có `is_public = true` về `visibility = 'PRIVATE', is_public = FALSE` để cờ cũ không vượt qua bước duyệt của cán bộ.

### 2.2. Migration (`V49`, `V50`) & Tương thích với `develop` (`V1..V50`)

Sau khi merge `develop` (`965efed` đã có `V1..V34` và `DG-02` `V47`/`V48`), quá trình kiểm chứng thực nghiệm từ `origin/develop` với `outOfOrder=false` phát sinh `FlywayValidateException` nếu giữ phiên bản thấp hơn `V47`/`V48`. Do đó `HS-05` đã đổi số `V35/V36 -> V49/V50`:

- **`V49__profile_visibility_hs05.sql`**: Thêm `visibility`, `consent_at`, `consent_withdrawn_at`, `version` vào `candidate_profiles`; tạo `idx_candidate_profiles_visibility` và **`idx_candidate_profiles_visibility_updated_at (visibility, updated_at)`** cho `HS-06`; tạo bảng `profile_reviews` cùng 2 chỉ mục lịch sử/từ chối gần nhất.
- **`V50__dev_profile_visibility_seed.sql`**: Seed môi trường `dev` (tham chiếu `V32__dev_candidate_profile_seed.sql`), đặt `candidate2` ở `PUBLIC`, `candidate3` ở `REJECTED` kèm lý do, `candidate1` ở `PRIVATE`, sử dụng **guard idempotent từng dòng** (`WHERE NOT EXISTS (...)` theo `(user_id, action, actor_id)`).
- **Chứng minh nâng cấp sạch & lưu ý `HS-06`**: `ProfileVisibilityIntegrationTest.upgradeFromDevelopBaselineAppliesV49AndV50InOrder` chứng minh nâng cấp tuần tự (`outOfOrder=false`) từ `origin/develop` thành công ở cả `prod` (`17 -> 18`, thêm `49`) và `dev` (`30 -> 32`, thêm `49`, `50`). Lưu ý cho PR kế tiếp `HS-06` (PR `#41`): cần đánh số migration lên trên `V50` sau khi `#32` merge.

### 2.3. Giao diện Ứng viên (`CandidateProfilePage` & `ProfileVisibilitySection`)

- **Đồng bộ 4 trạng thái trên `CandidateProfilePage`**: `ProfileVisibilitySection` truyền callback `onVisibilityChange` để thẻ tóm tắt và khối tóm tắt liên hệ hiển thị nhất quán cả 4 trạng thái (`PUBLIC` -> `"Công khai"` / `"Đang công khai"`, `PENDING` -> `"Chờ duyệt"` / `"Chưa công khai (chờ duyệt)"`, `REJECTED` -> `"Bị trả lại"` / `"Chưa công khai (bị trả lại)"`, `PRIVATE` -> `"Riêng tư"` / `"Đang riêng tư"`), đồng thời hiển thị trạng thái trung tính `"Đang kiểm tra..."` khi `visibilityState === null && profile.publicProfile === true`.
- **Chuẩn Direction A, chống double-click & khả năng truy cập**: Dùng `.rj-surface-card`, `<SectionTitle />`, `<ListSkeleton />`, `<ErrorState />`, `.rj-badge*`, `.rj-alert*`, `.hs-checkbox-row` (`>= 44px`), `aria-describedby`, khôi phục focus có chủ đích về thanh trạng thái (`tabIndex={-1}`) sau thao tác gửi duyệt/rút, khóa đồng bộ `inFlightRef` chặn double-click trước khi React commit `disabled={busy}` (trên Publish, Withdraw và chuyển trang lịch sử), `AbortController` + bộ đếm tuần tự chống race condition, giữ nguyên ngữ cảnh sẵn sàng khi phân trang lỗi và nút `"Về trang 1"` nếu trang trống.

### 2.4. Hướng dẫn chạy, Dữ liệu mẫu & Kiểm chứng

- Xem [hướng dẫn local](../02-local-development-troubleshooting.md) và danh sách tài khoản dev tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không lưu mật khẩu văn bản thuần trong tài liệu).
- OpenAPI (`/api/docs` ở profile `dev`): `77` paths / `88` operations trên `/api/api-docs` cùng `3` paths / `3` operations trên `/api/api-docs/public-jobs`.
- Xem chi tiết bằng chứng chạy test thực tế (Backend `1633/1633` M1, Frontend `918/918 x3` M2, E2E `test_profile_visibility.test.mjs` M3) tại [báo cáo kiểm chứng](VERIFICATION.md).
