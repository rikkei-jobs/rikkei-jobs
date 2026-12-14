# PR Description — `[UT-06]` T0236BB: Lịch phỏng vấn và Đánh giá vòng

**Proposed PR Title (copy verbatim)**:

```text
[UT-06] T0236BB: Lịch phỏng vấn và đánh giá vòng
```

- **Task Code**: `T0236BB` (`UT-06` — `[Ứng tuyển & tuyển dụng · UT-06] Lịch phỏng vấn: lời mời, nhắc lịch, phòng họp Rikkei Meet`)
- **PR**: `` `[9/11]` `` `PR #35` (`feature/UT-06-interview-schedule` -> `develop`, merged with `origin/develop` `a58c2d9`, uncommitted)
- **Verification Status**: Backend M1 **PASS** (`155` classes / `1,886/1,886` tests, Spotless `733`, SpotBugs `0/0`, `-Xlint:all -Werror` `0`, SQLFluff `0`, Real JDT.LS `125/0/0` & SpringBoot.LS `128/0/0`) | Frontend Direction A M2 **PASS** (`83` files / `1,023/1,023` tests x3 `0 act()`, CSS `31,743 B <= 31,744 B`, Entry JS `90,561 B <= 105,000 B`, Contrast `149/149`) | Docker E2E **PASS** (`42/42` suites, `430` cases, `3,793` assertions, `95.36s`) | Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`) & Final Gate 2 (`0 HIGH / 0 MED / 0 LOW`) **PASS** | **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/ut06/README.md`](README.md) | **Verification Evidence**: [`docs/ut06/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/ut06/ROUND_REPORT.md`](ROUND_REPORT.md) | **Browser Observations**: [`docs/ut06/BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md)

---

## Part 1: Vietnamese Summary / Tóm tắt PR (Tiếng Việt)

### 1.1. Tổng quan Nghiệp vụ, Kiến trúc & Khắc phục Review `huynhhoang04`

- **Cơ sở dữ liệu (`V65` prod / `V66` dev)**:
  - Xóa 2 migration đụng số cũ (`V19`/`V20`), đánh số lại sạch sẽ thành `V65__interview_slots_and_schedules.sql` (`26` prod) và `V66__dev_interview_schedules_seed.sql` (`48` dev) với bảng `interview_slots` và `interview_schedules` thuộc quyền sở hữu độc quyền của module `recruitment` (khóa ngoại nội bộ tới `interview_rounds`/`interview_slots`, `@Version`, chỉ mục duy nhất bán phần `uq_interview_slots_one_picked` và `uq_interview_schedules_one_scheduled`).
- **Đề xuất khung giờ & Đổi lịch (`POST /api/v1/rounds/{roundId}/slots` & `/reschedule`)**:
  - Kiểm tra `1..5` khung giờ trong tương lai, không giao nhau, mỗi khung `>= 30` phút (`400 VALIDATION_ERROR`); bảo vệ IDOR công ty qua `JobVerificationClient#getJobSummary` + `OwnershipGuard.requireCompanyAccess` (`404 NOT_FOUND`); chặn đơn kết thúc/sai trạng thái và chặn vòng đã đánh giá (`409 ROUND_ALREADY_EVALUATED`); tuân thủ thứ tự khóa chuẩn **`Application -> InterviewRound -> InterviewSlot -> InterviewSchedule`** chống AB-BA deadlock.
  - `rescheduleRound` hủy lịch `SCHEDULED` cũ và các khung `OPEN`/`PICKED`, mở bộ khung mới và chỉ gửi thông báo hủy qua `InterviewRescheduledNotificationEvent` (`AFTER_COMMIT`) khi trước đó có lịch đã chốt.
- **Ứng viên chọn khung giờ chuẩn Rule 13 §5 (`POST /api/v1/me/interviews/{roundId}/pick`)**:
  - `InterviewScheduleServiceImpl#pickSlot` chạy trong `Propagation.NOT_SUPPORTED`, tách hoàn toàn lời gọi `ExternalApiClient#createMeetRoom` (`POST /meet/rooms` với `X-Service-Key`) ra **ngoài** `@Transactional` giữa `InterviewScheduleTxService#preparePickSlot` (`readOnly = true`) và `commitPickedSlot` (`@Transactional(rollbackFor = Exception.class)`). Lớp ngoài `NOT_SUPPORTED` dịch `DataIntegrityViolationException` / `ObjectOptimisticLockingFailureException` thành `409 SLOT_NOT_AVAILABLE` (tránh `UnexpectedRollbackException` `500`).
- **`.ics` 2 người tham dự, chống CWE-93 & Nhắc lịch 24h/1h**:
  - `IcsCalendarBuilder` xuất file `.ics` `METHOD:REQUEST` kèm **đủ 2 `ATTENDEE`** (ứng viên và `round.interviewerEmail`), lọc CRLF/ký tự điều khiển/`: ; "` chống CWE-93 và thoát ký tự RFC 5545; `InterviewNotificationListener` gửi email `AFTER_COMMIT` theo múi giờ `Asia/Ho_Chi_Minh` (`(GMT+7)`), thoát HTML, không ghi PII vào log.
  - `InterviewReminderScheduler` chạy mỗi 15 phút (`app.recruitment.interview-reminder-cron` / `zone` trong `additional-spring-configuration-metadata.json`) dưới khóa `pg_try_advisory_lock`, dùng JPQL nội bộ + nạp lô `O(1)` chống N+1 và `InterviewReminderTxService#claimReminder` (`REQUIRES_NEW`) bảo đảm mỗi mốc 24h/1h gửi đúng 1 lần.
- **Giao diện Direction A & Ngân sách CSS (`31,743 B <= 31,744 B`)**:
  - Xóa bỏ toàn bộ `.rj-rec-*` và diff `identity.css` từ nhánh cũ; xây dựng `ProposeSlotsModal` (portal, focus trap/restore, khôi phục xung đột `409`), `CandidateInterviewsPage` (`/candidate/interviews`), `HrInterviewCalendarPage` (`/hr/interviews` lưới tuần 7 ngày `Asia/Ho_Chi_Minh`), tích hợp `InterviewRoundsSection` và `ApplicationDetailPage` (`34` protected routes), giữ Production CSS `gzip -9 = 31,743 B <= 31,744 B`.

### 1.2. Cách chạy & Dữ liệu mẫu `V66` (Không chứa Mật khẩu)

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- Tra cứu tài khoản & mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không lưu mật khẩu văn bản thuần trong tài liệu).
- Dữ liệu mẫu `V66__dev_interview_schedules_seed.sql` giữ nguyên `7` đơn `V22` và `6` vòng `V24`:
  - `candidate1` (`candidate1@rikkeijobs.test`): có `3` khung `OPEN` cho `round_id = 2` (đơn `#3`) hiển thị ngay tại `/candidate/interviews`, và `1` lịch lịch sử `DONE` (`round_id = 1`, `https://meet.rikkei.edu.vn/room-seed0001`).
  - `hr2` (`hr2@rikkeijobs.test`, công ty `2`) dùng để kiểm thử luồng đề xuất lịch -> ứng viên chọn -> xem lưới tuần `/hr/interviews` -> đổi lịch trên đơn của công ty `2`.

### 1.3. OpenAPI (`109` Paths / `126` Ops + `4/4` Public Jobs)

- `/api/api-docs` (`dev` profile only, tắt trong `prod`) tăng từ `104` paths / `121` ops lên **`109` paths / `126` operations** (cùng `4` paths / `4` ops trên `/api/api-docs/public-jobs`), bổ sung 5 endpoint mới trong `InterviewScheduleController`:
  - `POST /api/v1/rounds/{roundId}/slots` (`HR`)
  - `POST /api/v1/rounds/{roundId}/reschedule` (`HR`)
  - `GET /api/v1/companies/me/interviews` (`HR`, đặt trước `/api/v1/companies/{id}`)
  - `GET /api/v1/me/interviews` (`CANDIDATE`)
  - `POST /api/v1/me/interviews/{roundId}/pick` (`CANDIDATE`)

---

## Part 2: English Summary, Acceptance Checklist & Evidence

### 2.1. LMS Acceptance Checklist (`UT-06_T0236BB.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| Proposing slots in the past or shorter than 30 minutes -> `400` | **PASS** — `InterviewScheduleServiceTest`, `InterviewScheduleIntegrationTest`, `InterviewScheduleUT06.test.tsx`, `test_interview_schedule.test.mjs`, Host `/browser` Batch 2 (`e28f153b`) |
| Candidate picks a slot -> `meet_url` created, other slots cancelled, both parties receive email + `.ics` | **PASS** — `InterviewScheduleServiceImpl#pickSlot` (`NOT_SUPPORTED` + `ExternalApiClient#createMeetRoom` outside TX), `IcsCalendarBuilder` (2 attendees + CWE-93), `InterviewNotificationListener` (`AFTER_COMMIT`), `test_interview_schedule.test.mjs`, Host `/browser` Batch 1 & 2 (`f4bc25c1`, `e28f153b`: Mailpit `interview-invite.ics` `803 B`) |
| Picking a cancelled slot (or concurrent race) -> `409` | **PASS** — `InterviewScheduleTxService`, outer `NOT_SUPPORTED` catch translating `DataIntegrityViolationException` / `ObjectOptimisticLockingFailureException` -> `409 SLOT_NOT_AVAILABLE`, `InterviewScheduleIntegrationTest`, `test_interview_schedule.test.mjs` (`TC-T1-UT06-05`, `TC-T1-UT06-06`) |
| Schedule 1h away -> receives exactly 1 reminder email; re-running job does not send duplicates | **PASS** — `InterviewReminderScheduler` (`pg_try_advisory_lock`) + `InterviewReminderTxService#claimReminder` (`REQUIRES_NEW`) + `InterviewScheduleIntegrationTest` + `test_interview_schedule.test.mjs` |
| HR weekly calendar displays interviews accurately | **PASS** — `GET /api/v1/companies/me/interviews`, `HrInterviewCalendarPage.tsx` (`Asia/Ho_Chi_Minh` grid via `.rj-metrics-strip rec-week-grid`), `InterviewScheduleUT06.test.tsx`, `test_interview_schedule.test.mjs`, Host `/browser` Batch 2 (`e28f153b`: `16/16` matrix) |
| PR to `develop`: run guide, sample data, updated OpenAPI, UI screenshots / `/browser` | **PASS** — Run guide (`docs/ut06/README.md`), `V66` sample data (zero passwords), OpenAPI `109/126` + `4/4` (`OpenApiCoverageIntegrationTest`, `test_openapi_docs.test.mjs`), Final Gate 1 (`26/26`), Final Gate 2 (`0 HIGH / 0 MED / 0 LOW`), **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** ([`BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md)) |

### 2.2. Verification Summary & Host `/browser` Evidence

- **Backend M1 + Final Gate 1**: **PASS** (`155` `*Test.java` classes, **`1,886/1,886` tests PASS**, `25:52 min`, Spotless `733` files clean, `-Xlint:all -Werror` `0` warnings, SpotBugs `0/0`, SQLFluff `0` errors on `V65`, Real JDT.LS `125/0/0` & SpringBoot.LS `128/0/0`, `IDE_ARTIFACTS_REMAINING=0`, OpenAPI `109` paths / `126` ops + `4/4`, `YamlConfigurationMetadataTest` `10` properties).
- **Frontend M2 + Final Gate 1**: **PASS** (`83/83` Vitest files, **`1,023/1,023` tests x3 `0 act()`** in `68.37s`/`64.39s`/`67.10s`, Production CSS `gzip -9 = 31,743 B <= 31,744 B` / `31,606 B` GNU gzip, Entry JS `gzip -9 = 90,561 B <= 105,000 B` / `90,404 B` GNU gzip, `compute-contrast.mjs` **`149/149`**).
- **Mock & Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1)**: **PASS** (Mock `8/8`; **`42/42` suites, `430` test cases, `3,793` assertions, `95.36s`**; including `test_interview_schedule.test.mjs` `8/8` cases / `165` assertions and `test_openapi_docs.test.mjs` `6/6` cases / `200` assertions).
- **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2**: **PASS** (`.\check.ps1` `26/26 PASS` `16m55s`, `./check.sh` `26/26 PASS` `29m38s`; Cold-Start Reviewer & Empirical Challenger `0 HIGH / 0 MED / 0 LOW`).
- **Docs & Config Sync (`M3-Docs`)**: **PASS** (`sync-agent-config.mjs --check` `175/175`, `validate-agent-config.mjs` `10/10`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2` `0` errors, `cspell` `0` errors, `git diff --check` `0`).
- **Host `/browser` Verification**: **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`):
  - **Batch 1 (`f4bc25c1`)**: Unauthenticated redirect -> `/login`; Direction A (`142` `.rj-*`, `0` `.rj-rec-*`, `0` emoji); `V66` `round_id = 2` pick slot -> `200` (`meetUrl`), 2 sibling slots `Đã hủy`, `"Vào phòng họp"`; Mailpit `2` emails (`candidate1@rikkeijobs.test`, `mentor1@rikkeijobs.test`) with `interview-invite.ics` (`803 B`, `text/calendar`); `16/16` `/candidate/interviews` (`0` overflow, `0` overlap).
  - **Batch 2 (`e28f153b`)**: `hr2` `/hr/applications/2` -> `INTERVIEW` -> `roundId = 7`; `ProposeSlotsModal` `.rj-dialog` focus trap & `Escape`, `< 30m` & past blocked, propose 2 slots -> `201`; `candidate1` pick -> `200` (`meetUrl1`); `hr2` `/hr/interviews` weekly grid + detail `.rj-dialog` + `16/16` matrix (`1024x768`, `1280x800`, `320..1920`, `200%` zoom, Light/Dark: `0` overflow, `0` `.rec-week-item`/`.rec-status-badge` overflow, `0` overlap); `hr2` `"Đổi lịch"` -> `201` + Mailpit `2` emails + `candidate1` pick new slot -> `200` (`meetUrl2 != meetUrl1`).
  - **Batch 3 (`e1113e92`)**: `hr2` `/hr/applications/1` at `768x900` (`position: static`, `0` nav overlap); regression checks on `candidate1` (`/candidate/profile`, `/candidate/skills`, `/candidate/offers`, `/candidate/cvs`, `/candidate/learning`) & `staff1` (`/staff/applications/4`); Swagger UI `/api/docs` (`109` paths / `126` ops + `4/4` `public-jobs`). See [`docs/ut06/BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md).
