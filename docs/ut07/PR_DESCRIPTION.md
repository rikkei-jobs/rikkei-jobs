# PR Description — `[UT-07]` T02364F: Offer và Nhận việc

**Proposed PR Title (copy verbatim)**:

```text
[UT-07] T02364F: Offer và nhận việc
```

- **Task Code**: `T02364F` (`UT-07` — `[Ứng tuyển & tuyển dụng · UT-07] Offer và nhận việc`)
- **PR**: `` `[8/11]` `` `PR #34` (`feature/UT-07-offer-onboarding` -> `develop`, merged with `origin/develop` `6874c88`, uncommitted)
- **Verification Status**: Backend M1 **PASS** (`152` classes / `1,856/1,856` tests, Spotless `705`, SpotBugs `0/0`, `-Xlint:all -Werror` `0`, SQLFluff `0`, Real JDT.LS `22/0/0` & SpringBoot.LS `9/0/0`) | Frontend Direction A M2 **PASS** (`82` files / `1,012/1,012` tests x3 `0 act()`, CSS `31,737 B <= 31,744 B`, Entry JS `90,343 B <= 105,000 B`, Contrast `149/149`) | Docker E2E **PASS** (`41/41` suites, `422` cases, `3,617` assertions, `73.01s`) | Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`) & Final Gate 2 (`0 HIGH / 0 MED / 0 LOW`) **PASS** | **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/ut07/README.md`](README.md) | **Verification Evidence**: [`docs/ut07/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/ut07/ROUND_REPORT.md`](ROUND_REPORT.md) | **Browser Observations**: [`docs/ut07/BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md)

---

## Part 1: Vietnamese Summary / Tóm tắt PR (Tiếng Việt)

### 1.1. Tổng quan Nghiệp vụ & Kiến trúc

- **Gửi Offer (`POST /api/v1/applications/{id}/offer`)**:
  - HR của công ty sở hữu tin tuyển dụng gửi Offer khi đơn đang ở trạng thái `INTERVIEW` và vòng phỏng vấn cuối cùng đạt `PASS` (`RecruitmentProcessService#isOfferAllowed`), nếu chưa đủ điều kiện hoặc đã có Offer trả về `409` (`OFFER_NOT_ELIGIBLE` / `OFFER_ALREADY_EXISTS`); khác công ty trả về `404 NOT_FOUND` (`OwnershipGuard`); `responseDeadline` không nằm trong tương lai trả `400 VALIDATION_ERROR`.
  - Chuyển trạng thái đơn `INTERVIEW -> OFFER`, ghi `ApplicationStatusHistory`, và gửi email tiếng Việt bất đồng bộ sau commit (`OfferSentNotificationEvent` -> `OfferNotificationListener`, `TransactionPhase.AFTER_COMMIT`, CTA tới `/candidate/offers`, thoát HTML, không ghi PII vào log).
- **Ứng viên Xem, Nhận hoặc Từ chối Offer (`/api/v1/me/offers*`)**:
  - `GET /api/v1/me/offers` và `GET /api/v1/me/offers/{id}` bảo vệ IDOR qua `OwnershipGuard.requireSelf` (ứng viên khác mở Offer -> `404 NOT_FOUND`), dùng chung `OfferMapper.toOfferResponse(..., OffsetDateTime.now(clock))` với `RecruitmentProcessServiceImpl` để đồng bộ trạng thái `EXPIRED` khi quá hạn mà không mutate DB trong `GET`.
  - `POST /api/v1/me/offers/{id}/accept`: khóa chuẩn `Application -> Offer` chống AB-BA deadlock, chuyển Offer sang `ACCEPTED`, đơn sang `HIRED`, tạo bản ghi `employment_records` (`user_id`, `company_id`, `job_id` dạng scalar `BIGINT` theo Rule 14), giữ nguyên các đơn ứng tuyển khác của ứng viên.
  - `POST /api/v1/me/offers/{id}/decline`: bắt buộc nhập `reason` (`400 VALIDATION_ERROR` nếu rỗng), chuyển Offer sang `DECLINED` (lưu `declineReason` để HR xem trong chi tiết đơn) và đơn sang `REJECTED`.
- **Job Hết hạn Hàng giờ & Xác nhận Đi làm**:
  - `OfferExpirationScheduler` chạy hàng giờ dưới PostgreSQL session advisory lock (`pg_try_advisory_lock`), gọi `OfferExpirationTxService` (`Propagation.REQUIRES_NEW`, khóa `Application -> Offer`) chuyển Offer quá hạn sang `EXPIRED` và đơn sang `REJECTED`.
  - `POST /api/v1/applications/{id}/offer/confirm-onboard` cho phép HR xác nhận ứng viên đã đi làm (`confirmed_at`, idempotent) khi Offer đã `ACCEPTED` và đơn ở `HIRED`.
- **Giao diện Direction A & Ngân sách CSS (`31,737 B <= 31,744 B`)**:
  - Dọn `13` tệp prototype `UT-02` cũ từ `38167dd`, giải quyết toàn bộ `45` xung đột `UU`, giữ nguyên `recruitment.css` của `origin/develop` (`+0 B` CSS), bổ sung `CandidateOffersPage.tsx` (`/candidate/offers`, `32` protected routes), `OfferCountdown.tsx`, `OfferStatusBadge`, `HrOfferSection.tsx`, `CandidateWorkExperienceSection.tsx` (hiển thị `"Kinh nghiệm: <vị trí> tại <công ty>"` tại `/candidate/profile`), và 2 portal modal `SendOfferModal.tsx` / `DeclineOfferModal.tsx` (`createPortal`, `useScrollLock`, focus trap/restore, khôi phục xung đột `409`).

### 1.2. Cách chạy & Dữ liệu mẫu `V64` (Không chứa Mật khẩu)

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- Tra cứu tài khoản & mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không lưu mật khẩu văn bản thuần trong tài liệu).
- Dữ liệu mẫu `V64__dev_offers_and_employment_seed.sql` giữ nguyên `7` đơn `V22` và `6` vòng `V24`:
  - `candidate1` (`candidate1@rikkeijobs.test`): có `Offer #1` (`SENT`, `Backend Engineer (Spring Boot)`) tại `/candidate/offers` và `EmploymentRecord #1` (`Frontend Developer (ReactJS)` tại `CMC Global`) hiển thị trên `/candidate/profile`.
  - `hr2` (`hr2@rikkeijobs.test`, công ty `2`) và `candidate2`/`candidate3` dùng để kiểm thử luồng gửi Offer -> Từ chối -> Gửi lại -> Nhận Offer -> Xác nhận đi làm; `staff1` xem ở chế độ chỉ đọc.

### 1.3. OpenAPI (`104` Paths / `121` Ops + `4/4` Public Jobs)

- `/api/api-docs` (`dev` profile only, tắt trong `prod`) tăng từ `97` paths / `114` ops lên **`104` paths / `121` operations** (cùng `4` paths / `4` ops trên `/api/api-docs/public-jobs`), bổ sung 7 endpoint mới:
  - `POST /api/v1/applications/{id}/offer` (`HR`)
  - `POST /api/v1/applications/{id}/offer/confirm-onboard` (`HR`)
  - `GET /api/v1/me/offers` (`CANDIDATE`)
  - `GET /api/v1/me/offers/{id}` (`CANDIDATE`)
  - `POST /api/v1/me/offers/{id}/accept` (`CANDIDATE`)
  - `POST /api/v1/me/offers/{id}/decline` (`CANDIDATE`)
  - `GET /api/v1/me/employment-records` (`CANDIDATE`)

---

## Part 2: English Summary, Acceptance Checklist & Evidence Placeholders

### 2.1. LMS Acceptance Checklist (`UT-07_T02364F.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| Sending offer without a `PASS` final round -> `409` | **PASS** — `OfferServiceTest#sendOfferFails409WhenNotEligible`, `OfferFlowIntegrationTest#fullAcceptAndOnboardLifecycle` (`409 OFFER_NOT_ELIGIBLE`) |
| Candidate accepts offer -> `HIRED`, new job appears on profile | **PASS** — `OfferServiceTest#acceptOfferTransitionsToHiredWithCanonicalLockOrder`, `OfferFlowIntegrationTest`, `OfferWorkflowUT07.test.tsx` (`"Kinh nghiệm: <position> tại <company>"`) |
| Past response deadline -> `EXPIRED`, candidate cannot accept | **PASS** — `OfferMapper.computeEffectiveStatus`, `OfferExpirationScheduler` + `OfferExpirationTxService`, `OfferFlowIntegrationTest#declineAndExpiryBehavior` (`409 OFFER_EXPIRED`), `OfferCountdown` & disabled actions in `CandidateOffersPage` |
| Decline requires mandatory reason; HR sees reason | **PASS** — `DeclineOfferRequest` `@NotBlank` (`400`), `OfferFlowIntegrationTest`, `OfferWorkflowUT07.test.tsx` (`HrOfferSection` `.rj-alert-danger`) |
| Another candidate opens this offer -> `404` | **PASS** — `OwnershipGuard.requireSelf` in `OfferServiceImpl#getMyOfferDetail`, `acceptMyOffer`, `declineMyOffer`; verified in `OfferFlowIntegrationTest` |
| PR to `develop`: run guide, sample data, OpenAPI updated, UI screenshots / `/browser` | **PASS** — Run guide (`docs/ut07/README.md`), `V64` sample data (zero secrets), OpenAPI `104/121` + `4/4` (`OpenApiCoverageIntegrationTest` & `test_openapi_docs.test.mjs`), Final Gate 1 (`26/26`), Final Gate 2 (`0 HIGH / 0 MED / 0 LOW`), **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** ([`BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md)) |

### 2.2. Verification Summary & Host `/browser` Evidence

- **Backend M1 + Final Gate 1**: **PASS** (`152` `*Test.java` classes, **`1,856/1,856` tests PASS**, Spotless `705` files clean, `-Xlint:all -Werror` `0` warnings, SpotBugs `0/0`, SQLFluff `0` errors on `V63`, Real JDT.LS `22/0/0` & SpringBoot.LS `9/0/0`, OpenAPI `104` paths / `121` ops + `4/4`).
- **Frontend M2 + Final Gate 1**: **PASS** (`82` Vitest files, **`1,012/1,012` tests x3 `0 act()`**, Production CSS `gzip -9 = 31,737 B <= 31,744 B`, Entry JS `gzip -9 = 90,343 B <= 105,000 B`, `compute-contrast.mjs` **`149/149`**).
- **Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1)**: **PASS** (`41/41` suites, `422` test cases, `3,617` assertions, `73.01s`; including `test_offer_onboarding.test.mjs` `9/9` cases / `148` assertions and `test_openapi_docs.test.mjs` `104`/`121` + `4/4`).
- **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2**: **PASS** (`26/26 PASS` on both runners; Cold-Start Reviewer & Empirical Challenger `0 HIGH / 0 MED / 0 LOW`).
- **Docs & Config Sync (`M3-Docs`)**: **PASS** (`sync-agent-config.mjs --check` `175/175`, `validate-agent-config.mjs` `10/10`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2` `0` errors, `cspell` `0` errors).
- **Host `/browser` Verification**: **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`):
  - **Batch 1 (`2c585fe9`)**: Unauthenticated redirect -> `/login`; Direction A (`36` `.rj-*`, `0` `.rj-rec-*`, `0` emoji); `V64` seeded `Offer #1` (`SENT` + live `OfferCountdown`) & `Offer #2` (`ACCEPTED`); `/candidate/profile` `"Kinh nghiệm: Frontend Developer (ReactJS) tại CMC Global"` + `"Chờ xác nhận đi làm"`; `16/16` `/candidate/offers` (`320..1920` + `200%` zoom `640x450`, Light & Dark) + `4/4` `/candidate/profile` `320/375px` (`0` horizontal overflow, `0` overlap).
  - **Batch 2 (`bbd88847`)**: `hr2` `/hr/applications/2` button guard (`disabled` in `SCREENING` and non-`PASS` `INTERVIEW`, enabled on `PASS`); `SendOfferModal` `.rj-dialog` focus trap & `Escape` focus restore; `POST /offer -> 201`; Mailpit Vietnamese email + `/candidate/offers` CTA; `candidate1` `DeclineOfferModal` blank/whitespace blocked -> valid decline `200 DECLINED`; `hr2` sees `REJECTED`, `Đã từ chối`, and `.rj-alert-danger` showing `declineReason`.
  - **Batch 3 (`c2f17580`)**: `hr2` `/hr/applications/1` -> `PASS` -> `offer id = 4` -> `candidate1` `"Nhận Offer"` -> `200` (focused `role="status"`, `Đơn #4` untouched), `/candidate/profile` `"Kinh nghiệm: Fresher Java Developer tại FPT Software"`; `hr2` `"Xác nhận đã đi làm"` -> `200` (`1` page-level success banner + timestamp); `/candidate/profile` updated `"Đã xác nhận đi làm"` + `14/12/2026`; `staff1` `/staff/applications/4` read-only (`0` mutate buttons); regression pages & Swagger UI `/api/docs` (`104` paths / `121` ops + `4/4` `public-jobs`) clean. See [`docs/ut07/BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md).
