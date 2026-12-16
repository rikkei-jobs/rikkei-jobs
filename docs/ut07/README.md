# T02364F — UT-07: Offer và Nhận việc / Job Offers & Onboarding

- **Task / PR**: `T02364F` (`UT-07`, `` `[8/11]` `` `PR #34`)
- **Branch**: `feature/UT-07-offer-onboarding` (merged with `origin/develop` `6874c88`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V63__offers_and_employment_records.sql` (`25` prod), `V64__dev_offers_and_employment_seed.sql` (`46` dev)
- **Status**: Backend M1 **PASS** (`152` classes / `1,856` tests, Spotless `705` / SpotBugs `0/0` / SQLFluff `0` / Real LSP `0` errors) | Frontend Direction A M2 **PASS** (`82` files / `1,012` tests x3 `0 act()`, CSS `31,737 B <= 31,744 B`, Entry JS `90,343 B`, Contrast `149/149`) | E2E M3-E2E **PASS** (`41/41` suites, `422` cases, `3,617` assertions, `73.01s`) | Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`) & Final Gate 2 (`0 HIGH / 0 MED / 0 LOW`) **PASS** | **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Recruitment Module Architecture, Lifecycle & Rule 14 Boundaries

`UT-07` (`T02364F`) extends module `recruitment` (`MOD-06`) beyond `UT-01`/`UT-02` to deliver the complete offer and onboarding lifecycle:

1. **HR Sends Offer (`POST /api/v1/applications/{id}/offer`)**:
   - Acquires `PESSIMISTIC_WRITE` on `Application` (`findByIdForUpdate` -> `404` if missing), resolves job metadata via `JobVerificationClient#getJobSummary` (`JobQueryService`, Rule 14), and enforces `OwnershipGuard.requireCompanyAccess` (`404` byte-identical on cross-company HR probes).
   - Rejects duplicate offers (`409 OFFER_ALREADY_EXISTS`), enforces `RecruitmentProcessService#isOfferAllowed(applicationId)` (`status == INTERVIEW`, `>= 1` round, zero `PENDING` rounds, latest round == `PASS`; else `409 OFFER_NOT_ELIGIBLE`), and validates `responseDeadline > now(clock)` (`400 VALIDATION_ERROR`).
   - Persists `Offer(SENT)` via `saveAndFlush`, transitions `Application` `INTERVIEW -> OFFER` with explicit `app.setUpdatedAt(now)`, writes `ApplicationStatusHistory`, and publishes `OfferSentNotificationEvent`.
   - `OfferNotificationListener` runs at `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)` on `@Async("notificationTaskExecutor")`, sanitizing headers (`HrNotificationListener.sanitizeHeader`), HTML-escaping dynamic fields (`HtmlUtils.htmlEscape`), formatting deadline in `Asia/Ho_Chi_Minh` (`dd/MM/yyyy HH:mm`), linking CTA to `<app.frontend-url>/candidate/offers`, and emitting a single PII-free log line.
2. **Candidate Views, Accepts or Declines Offer (`/api/v1/me/offers*`)**:
   - `GET /api/v1/me/offers` and `GET /api/v1/me/offers/{id}` run in `@Transactional(readOnly = true)` with O(1) batch job hydration (`JobVerificationClient#getJobSummaries`) and `OwnershipGuard.requireSelf` (`404` on other candidates' offers).
   - Both `OfferServiceImpl` and `RecruitmentProcessServiceImpl#buildDetailResponse` share `OfferMapper.toOfferResponse(..., OffsetDateTime.now(clock))`, computing read-time `effectiveStatus = EXPIRED` when `status == SENT && !responseDeadline.isAfter(now)` without mutating DB on `GET`.
   - `POST /api/v1/me/offers/{id}/accept` and `/decline` enforce canonical **AB-BA lock order (`Application` then `Offer`)** via `findByIdForUpdate` to eliminate deadlocks with HR and scheduler transactions. If overdue (`!responseDeadline.isAfter(now)`), the service persists `Offer(EXPIRED)` + `Application(REJECTED)` + history under `noRollbackFor = ConflictException.class` and throws `409 OFFER_EXPIRED`.
   - **Accept**: updates `Offer` -> `ACCEPTED`, `Application` -> `HIRED`, writes `ApplicationStatusHistory`, and idempotently inserts `EmploymentRecord(userId, companyId, jobId, applicationId, position, startDate)` while leaving the candidate's other applications untouched.
   - **Decline**: requires non-blank `reason` (`<= 1000`, `400 VALIDATION_ERROR`), sets `Offer` -> `DECLINED` (`declineReason`), transitions `Application` -> `REJECTED`, and records history so HR sees `declineReason` on `ApplicationProcessDetailResponse.offer`.
3. **Hourly Expiration Scheduler (`OfferExpirationScheduler` & `OfferExpirationTxService`)**:
   - Scheduled via `@Scheduled(cron = "${app.recruitment.offer-expiration-cron:0 0 * * * *}", zone = "${app.recruitment.offer-expiration-zone:UTC}")` (properties registered in `additional-spring-configuration-metadata.json`), guarded by PostgreSQL session advisory lock (`pg_try_advisory_lock`, key `4829103847192045123L`) so clustered instances never collide.
   - Queries `findOverdueOfferIds(SENT, now)` and delegates each `(offerId, applicationId)` to separate Spring bean `OfferExpirationTxService` (`Propagation.REQUIRES_NEW`, `Application -> Offer` lock order), avoiding Spring proxy self-invocation and isolating per-offer failures.
4. **HR Confirm Onboard (`POST /api/v1/applications/{id}/offer/confirm-onboard`)**:
   - Enforces `OwnershipGuard.requireCompanyAccess`, requires `offer.status == ACCEPTED && app.status == HIRED` (`409 OFFER_NOT_FOUND` / `ONBOARD_NOT_ELIGIBLE`), and idempotently sets `employment_records.confirmed_at = now(clock)` on first call.
5. **Modular Monolith Tables (`V63__offers_and_employment_records.sql`)**:
   - `offers` and `employment_records` are owned exclusively by `recruitment`, declare intra-module FKs to `applications(id)` only (`fk_offers_application` `ON DELETE CASCADE`, `fk_employment_records_application` `ON DELETE SET NULL`), use plain scalar `BIGINT` IDs (`user_id`, `company_id`, `job_id`) with zero cross-module FKs (Rule 14), `@Version` optimistic locking, and `@SequenceGenerator(allocationSize = 1)` matching `offers_id_seq` and `employment_records_id_seq`.

### 1.2. Run Locally & `V64` Sample Data (Zero Passwords in Docs)

Start a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (never store plaintext passwords or secrets in docs):

- `V64__dev_offers_and_employment_seed.sql` preserves all `7` `V22` `applications` and `6` `V24` `interview_rounds` untouched, attaching seed rows to existing `candidate1` applications `4` (`OFFER`) and `5` (`HIRED`):
  1. `offers (id = 1)`: `application_id = 4` (`job_id = 3`), `Backend Engineer (Spring Boot)`, `22.000.000 VND / tháng`, `status = 'SENT'`, `response_deadline = NOW() + INTERVAL '5 days'`.
  2. `offers (id = 2)`: `application_id = 5` (`job_id = 4`), `Frontend Developer (ReactJS)`, `18.000.000 VND / tháng`, `status = 'ACCEPTED'`, paired with `employment_records (id = 1)` (`user_id = 1`, `company_id = 4`, `job_id = 4`, `confirmed_at = NULL`).
- **Demo Accounts**:
  - `candidate1` (`candidate1@rikkeijobs.test`): open `/candidate/offers` to see seeded `SENT` offer with live `OfferCountdown` (`role="timer"`) and `/candidate/profile` to see `"Kinh nghiệm: Frontend Developer (ReactJS) tại CMC Global"`.
  - `hr2` (`hr2@rikkeijobs.test`, `company_id = 2`): manage Company 2 applications in `/hr/recruitment`, send new offers on `INTERVIEW` applications with final `PASS` round, view `declineReason`, and click `"Xác nhận đã đi làm"` after candidate acceptance.
  - `staff1` (`staff1@rikkeijobs.test`): inspect read-only offer status and onboarding confirmation in `/staff/applications/:id` without HR mutation buttons.

### 1.3. OpenAPI Contract (`104` Paths / `121` Operations + `4/4` Public Jobs)

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`104` paths / `121` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs`, adding `7` UT-07 endpoints (`RoutePolicyRegistry` Section `9b`, literal `/me/*` registered before `/{id}`):

| Method & Endpoint | Role | Success | Key Error Codes |
|---|---|---|---|
| `POST /api/v1/applications/{id}/offer` | `HR` (owning company) | `201` (`OfferResponse`) | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 OFFER_NOT_ELIGIBLE` / `OFFER_ALREADY_EXISTS` |
| `POST /api/v1/applications/{id}/offer/confirm-onboard` | `HR` (owning company) | `200` (`OfferResponse`) | `400`, `401`, `403`, `404`, `409 OFFER_NOT_FOUND` / `ONBOARD_NOT_ELIGIBLE` |
| `GET /api/v1/me/offers` | `CANDIDATE` | `200` (`List<OfferResponse>`) | `401`, `403` |
| `GET /api/v1/me/offers/{id}` | `CANDIDATE` (owner only) | `200` (`OfferResponse`) | `400`, `401`, `403`, `404` |
| `POST /api/v1/me/offers/{id}/accept` | `CANDIDATE` (owner only) | `200` (`OfferResponse`) | `400`, `401`, `403`, `404`, `409 OFFER_EXPIRED` / `OFFER_ALREADY_RESPONDED` / `INVALID_APPLICATION_STATUS` |
| `POST /api/v1/me/offers/{id}/decline` | `CANDIDATE` (owner only) | `200` (`OfferResponse`) | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 OFFER_EXPIRED` / `OFFER_ALREADY_RESPONDED` / `INVALID_APPLICATION_STATUS` |
| `GET /api/v1/me/employment-records` | `CANDIDATE` | `200` (`List<EmploymentRecordResponse>`) | `401`, `403` |

### 1.4. Frontend Direction A & CSS Budget (`31,737 B <= 31,744 B`)

- **Zero Added CSS (`+0 B`)**: `frontend/src/features/recruitment/styles/recruitment.css` remains identical to `origin/develop`. All UT-07 UI components reuse shared Direction A `.rj-*` / `.rec-*` primitives (`RoleHomeLayout`, `PageHeader`, `SectionTitle`, `.rj-docked-panel`, `.rj-surface-card*`, `.rj-spec-dl`, `.rj-badge-*`, `.rj-alert-*`, `createPortal(..., document.body)` + `.rj-dialog*` + `useScrollLock` + `dialogFocusUtils`), keeping Production CSS `gzip -9` at **`31,737 B`** (`<= 31,744 B` budget) and `compute-contrast.mjs` at **`149/149`**.
- **Implemented Pages & Components**:
  - `CandidateOffersPage.tsx` (`/candidate/offers`, `32` protected routes total in `routePolicies.ts`, `"Offer"` item in `ROLE_MENU_CONFIG.CANDIDATE`), `OfferCountdown.tsx`, `OfferStatusBadge` (`ApplicationStatusBadge.tsx`), and portaled `DeclineOfferModal.tsx` (`400`/`409` recovery).
  - `HrOfferSection.tsx` & portaled `SendOfferModal.tsx` integrated into `ApplicationDetailPage.tsx` (with `reconcileModalsWithFreshDetail`, `409` refresh recovery, `declineReason` alert, and `STAFF` read-only mode).
  - `CandidateWorkExperienceSection.tsx` integrated into `CandidateProfilePage.tsx` (`/candidate/profile`), rendering `"Kinh nghiệm: <position> tại <companyName>"`, `formatDisplayDate`, and onboarding badge, plus `"Offer của tôi"` link in `MyApplicationsPage.tsx`.

### 1.5. Verification Summary

- **Backend (`M1` + Final Gate 1)**: **PASS** — **`152` `*Test.java` classes, `1,856/1,856` Maven tests PASS**, Spotless `705` files clean, SpotBugs `0/0`, `-Xlint:all -Werror` `0` warnings, SQLFluff `0` errors on `V63`, Real JDT.LS (`22`, `0/0`) & SpringBoot.LS (`9`, `0/0`).
- **Frontend (`M2` + Final Gate 1)**: **PASS** — ESLint/TS/Prettier `0` errors, **`82` Vitest files, `1,012/1,012` tests x3 (`3/3` PASS, `0 act()` warnings)**, CSS **`31,737 B <= 31,744 B`** (`+0 B`), Entry JS **`90,343 B <= 105,000 B`**, Contrast **`149/149`**.
- **Doc & Config Sync (`M3-Docs` + Final Gate 1)**: **PASS** — `.\check.ps1` **`26/26 PASS`**, `./check.sh` **`26/26 PASS`**, and Final Gate 2 Reviewer + Challenger **`0 HIGH / 0 MED / 0 LOW`** (see [VERIFICATION.md](VERIFICATION.md)).
- **Docker E2E (`M3-E2E` + Final Gate 1)**: **PASS** — **`41/41` suites, `422` test cases, `3,617` assertions (`73.01s`)** (including `e2e/tier1-features/test_offer_onboarding.test.mjs` `9/9` cases / `148` assertions and `test_openapi_docs.test.mjs` `104` paths / `121` ops + `4/4`).
- **Host `/browser`**: **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500` — full walkthrough in [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md)).

---

## Part 2: Tiếng Việt

### 2.1. Kiến trúc Module `recruitment`, Bảng `offers`/`employment_records` & Quy tắc Nghiệp vụ

`UT-07` (`T02364F`) hoàn thiện vòng đời Offer và nhận việc trên module `recruitment` (`MOD-06`) với ranh giới Modular Monolith chặt chẽ:

1. **Cơ sở dữ liệu (`V63__offers_and_employment_records.sql` — migration prod thứ `25`)**:
   - Bảng **`offers`**: lưu `application_id` (`UNIQUE`, khóa ngoại nội bộ `fk_offers_application` tới `applications(id) ON DELETE CASCADE`), `position`, `salary`, `start_date`, `work_location`, `note`, `response_deadline` (`TIMESTAMPTZ`), `status` (`SENT | ACCEPTED | DECLINED | EXPIRED`), `responded_at`, `decline_reason`, `version` (`@Version`), cùng chỉ mục `idx_offers_status_response_deadline (status, response_deadline)`.
   - Bảng **`employment_records`**: lưu các ID vô hướng `user_id`, `company_id`, `job_id` (tuyệt đối không tạo khóa ngoại vật lý chéo module theo Rule 14), `application_id` (`UNIQUE`, khóa ngoại nội bộ `fk_employment_records_application` tới `applications(id) ON DELETE SET NULL`), `position`, `start_date`, `confirmed_at`, `version`, và chỉ mục `idx_employment_records_user_id_start_date (user_id, start_date DESC, created_at DESC)`.
2. **Luồng HR gửi Offer (`POST /api/v1/applications/{id}/offer`)**:
   - Xin khóa `PESSIMISTIC_WRITE` trên `Application` (`findByIdForUpdate`), tra thông tin JD qua `JobVerificationClient#getJobSummary` (`JobQueryService`, Rule 14) và kiểm tra quyền công ty qua `OwnershipGuard.requireCompanyAccess` (`404` đồng nhất nếu lệch công ty).
   - Chặn gửi trùng (`409 OFFER_ALREADY_EXISTS`), kiểm tra `RecruitmentProcessService#isOfferAllowed(applicationId)` (bắt buộc đơn đang `INTERVIEW`, có `>= 1` vòng, không còn vòng `PENDING` và vòng cuối `PASS`; sai trả `409 OFFER_NOT_ELIGIBLE`), kiểm tra `responseDeadline` phải ở tương lai theo `Clock` (`400 VALIDATION_ERROR`).
   - Lưu `Offer(SENT)` bằng `saveAndFlush`, chuyển đơn `INTERVIEW -> OFFER` (cập nhật `app.setUpdatedAt(now)`), ghi `ApplicationStatusHistory` và phát `OfferSentNotificationEvent`. `OfferNotificationListener` chạy ở `TransactionPhase.AFTER_COMMIT` trên `notificationTaskExecutor` để gửi email tiếng Việt có thoát HTML, gắn nút dẫn tới `<app.frontend-url>/candidate/offers` và ghi 1 dòng log không chứa PII.
3. **Luồng Ứng viên xem / Nhận / Từ chối & Chống AB-BA Deadlock (`/api/v1/me/offers*`)**:
   - `GET /api/v1/me/offers` và `GET /api/v1/me/offers/{id}` chạy `@Transactional(readOnly = true)`, nạp lô thông tin JD (tránh N+1) và bảo vệ IDOR qua `OwnershipGuard.requireSelf` (`404` khi mở Offer của ứng viên khác). Cả `OfferServiceImpl` lẫn `RecruitmentProcessServiceImpl` đều dùng chung `OfferMapper.toOfferResponse(..., OffsetDateTime.now(clock))` để đồng nhất trạng thái `EXPIRED` khi quá `responseDeadline` trước cả lúc job định kỳ chạy.
   - `acceptMyOffer` và `declineMyOffer` tuân thủ thứ tự khóa chuẩn **luôn khóa `Application` trước, `Offer` sau** (`findByIdForUpdate`) để triệt tiêu AB-BA deadlock với `sendOffer`, `confirmOnboard` và `OfferExpirationTxService`. Nếu đã quá hạn, hệ thống lưu `Offer(EXPIRED)` + `Application(REJECTED)` (nhờ `noRollbackFor = ConflictException.class`) và trả `409 OFFER_EXPIRED`.
   - **Nhận Offer**: `Offer -> ACCEPTED`, `Application -> HIRED`, tạo idempotent `EmploymentRecord`; các đơn ứng tuyển khác của ứng viên giữ nguyên trạng thái.
   - **Từ chối Offer**: bắt buộc `reason` không rỗng (`<= 1000`, thiếu trả `400 VALIDATION_ERROR`), `Offer -> DECLINED` kèm `declineReason`, `Application -> REJECTED`, giúp HR nhìn thấy rõ lý do từ chối trong chi tiết hồ sơ.
4. **Job Hết hạn Hàng giờ & Xác nhận Đi làm**:
   - `OfferExpirationScheduler` dùng `@Scheduled` (`app.recruitment.offer-expiration-cron`, `app.recruitment.offer-expiration-zone` đã khai báo trong `additional-spring-configuration-metadata.json`) kèm PostgreSQL session advisory lock (`pg_try_advisory_lock`), gọi sang bean riêng `OfferExpirationTxService` (`Propagation.REQUIRES_NEW`) xử lý từng Offer theo khóa `Application -> Offer`.
   - `POST /api/v1/applications/{id}/offer/confirm-onboard` xác nhận ứng viên đã đi làm (`offer.status == ACCEPTED && app.status == HIRED`, nếu không trả `409 ONBOARD_NOT_ELIGIBLE`), ghi `confirmed_at` một cách idempotent.

### 2.2. Hướng dẫn Chạy & Dữ liệu Mẫu `V64` (Không chứa Mật khẩu)

Khởi động stack Docker Compose bằng `.env.example` theo lệnh tại mục 1.2. Thông tin mật khẩu mẫu (`DEV_SEED_PASSWORD`) tra cứu tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu vào tài liệu).

- `V64__dev_offers_and_employment_seed.sql` (migration dev thứ `46`) giữ nguyên `7` đơn `V22` và `6` vòng `V24`, chỉ gắn thêm:
  - `offers (id = 1)` gắn `application_id = 4` (`OFFER`, `candidate1`): `Backend Engineer (Spring Boot)`, `22.000.000 VND / tháng`, `SENT`, hạn trả lời `NOW() + 5 days`.
  - `offers (id = 2)` gắn `application_id = 5` (`HIRED`, `candidate1`): `Frontend Developer (ReactJS)`, `18.000.000 VND / tháng`, `ACCEPTED`, kèm `employment_records (id = 1)` (`confirmed_at = NULL`).
- Tài khoản kiểm thử chính: `candidate1` (`/candidate/offers` và mục `"Kinh nghiệm: Frontend Developer (ReactJS) tại CMC Global"` trên `/candidate/profile`), `hr2` (`/hr/recruitment` và chi tiết đơn của công ty 2), `staff1` (`/staff/applications/:id` chế độ chỉ đọc).

### 2.3. Giao diện Direction A (`31,737 B` CSS), OpenAPI & Trạng thái Kiểm chứng

- **OpenAPI (`dev` only)**: **`104` paths / `121` operations** trên `/api/api-docs` + **`4` paths / `4` operations** trên `/api/api-docs/public-jobs` (`+7` endpoint mới tại `OfferController` và `CandidateOfferController`).
- **Direction A UI**: `recruitment.css` giữ nguyên từ `origin/develop` (`+0 B` CSS), Production CSS `gzip -9 = 31,737 B <= 31,744 B`, `compute-contrast.mjs` `149/149`, modal `SendOfferModal` và `DeclineOfferModal` dựng bằng `createPortal(..., document.body)` + `.rj-dialog` + `useScrollLock` + focus trap/restore + xử lý xung đột `409`, bổ sung route `/candidate/offers` (`32` protected routes) và mục `Offer` trên `ROLE_MENU_CONFIG.CANDIDATE`.
- **Tóm tắt kiểm chứng**: Backend M1 **PASS** (`152` lớp / `1,856/1,856` tests, Spotless `705`, SpotBugs `0/0`, SQLFluff `0`, Real JDT.LS `22/0/0` & SpringBoot.LS `9/0/0`), Frontend M2 **PASS** (`82` tệp / `1,012/1,012` tests x3 `0 act()`, CSS `31,737 B`, Entry JS `90,343 B`, Contrast `149/149`), Docker E2E **PASS** (`41/41` suites, `422` cases, `3,617` assertions, `73.01s`; gồm `test_offer_onboarding.test.mjs` `9/9` cases / `148` asserts), Final Gate 1 (`.\check.ps1` `26/26 PASS`, `./check.sh` `26/26 PASS`), Final Gate 2 (`Reviewer` & `Challenger`: `0 HIGH / 0 MED / 0 LOW`), và Antigravity built-in `/browser` **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; chi tiết tại [VERIFICATION.md](VERIFICATION.md) và [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md)).
