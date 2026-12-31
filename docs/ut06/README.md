# T0236BB — UT-06: Lịch phỏng vấn và Đánh giá vòng / Interview Scheduling & Rikkei Meet

- **Task / PR**: `T0236BB` (`UT-06`, `` `[9/11]` `` `PR #35`)
- **Branch**: `feature/UT-06-interview-schedule` (merged with `origin/develop` `a58c2d9`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V65__interview_slots_and_schedules.sql` (`26` prod), `V66__dev_interview_schedules_seed.sql` (`48` dev)
- **Status**: Backend M1 **PASS** (`155` classes / `1,886/1,886` tests, Spotless `733` / SpotBugs `0/0` / SQLFluff `0` / Real JDT.LS `125/0/0` & SpringBoot.LS `128/0/0`) | Frontend Direction A M2 **PASS** (`83` files / `1,023/1,023` tests x3 `0 act()`, CSS `31,743 B <= 31,744 B`, Entry JS `90,561 B`, Contrast `149/149`) | E2E M3-E2E **PASS** (`42/42` suites, `430` cases, `3,793` assertions, `95.36s`) | Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`) & Final Gate 2 (`0 HIGH / 0 MED / 0 LOW`) **PASS** | **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Recruitment Module Architecture (`UT-06`), Rule 13 §5 & Rule 14 Boundaries

`UT-06` (`T0236BB`) extends module `recruitment` (`MOD-06`) beyond `UT-01`/`UT-02`/`UT-07` to deliver end-to-end interview slot proposals, candidate slot selection with Rikkei Meet room creation, `.ics` calendar invitations, HR rescheduling, weekly calendar views, and automated 24h/1h reminders:

1. **Modular Monolith Tables (`V65__interview_slots_and_schedules.sql`)**:
   - **`interview_slots`**: `id BIGSERIAL PK`, `round_id BIGINT NOT NULL` (intra-module FK `fk_interview_slots_round` to `interview_rounds(id) ON DELETE CASCADE`), `start_at TIMESTAMPTZ NOT NULL`, `end_at TIMESTAMPTZ NOT NULL`, `status VARCHAR(20) NOT NULL DEFAULT 'OPEN'` (`OPEN | PICKED | CANCELLED`), `version BIGINT NOT NULL DEFAULT 0` (`@Version`), `created_at`, `updated_at`, `chk_interview_slots_range (end_at > start_at)`, index `idx_interview_slots_round_id_start_at`, and partial unique index `uq_interview_slots_one_picked ON interview_slots (round_id) WHERE status = 'PICKED'`.
   - **`interview_schedules`**: `id BIGSERIAL PK`, `round_id BIGINT NOT NULL` (`fk_interview_schedules_round`), `slot_id BIGINT NOT NULL` (`fk_interview_schedules_slot`), `meet_url VARCHAR(500) NOT NULL`, `reminded_24h_at TIMESTAMPTZ`, `reminded_1h_at TIMESTAMPTZ`, `status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED'` (`SCHEDULED | DONE | CANCELLED`), `version BIGINT NOT NULL DEFAULT 0` (`@Version`), `created_at`, `updated_at`, indexes `idx_interview_schedules_round_id`, `idx_interview_schedules_status_created`, `idx_interview_schedules_slot_id`, and partial unique index `uq_interview_schedules_one_scheduled ON interview_schedules (round_id) WHERE status = 'SCHEDULED'`.
   - Zero cross-module foreign keys or cross-module SQL joins (Rule 14); Spring Data repositories (`InterviewSlotRepository`, `InterviewScheduleRepository`) carry zero `@Repository` annotations and entities declare `@SequenceGenerator(allocationSize = 1)`.
2. **HR Slot Proposal & Reschedule (`POST /api/v1/rounds/{roundId}/slots` & `/reschedule`)**:
   - Validates `1..5` non-overlapping future slots with duration `>= 30` minutes (`400 VALIDATION_ERROR` on empty/excess/past/`< 30m`/overlapping intervals).
   - Resolves `applicationId` via `InterviewRoundRepository#findApplicationIdById`, acquires canonical **AB-BA lock order (`Application -> InterviewRound -> InterviewSlot -> InterviewSchedule`)**, verifies company ownership via `JobVerificationClient#getJobSummary` + `OwnershipGuard.requireCompanyAccess` (`404 NOT_FOUND`), rejects terminal/non-`SCREENING|INTERVIEW` applications (`409 APPLICATION_TERMINAL` / `INVALID_APPLICATION_STATE`), and rejects already-evaluated rounds (`round.result != PENDING` -> `409 ROUND_ALREADY_EVALUATED`).
   - `proposeSlots` rejects if an active `SCHEDULED` schedule already exists (`409 SCHEDULE_ALREADY_EXISTS`) and cancels prior `OPEN` slots; `rescheduleRound` cancels any active `SCHEDULED` schedule + `OPEN`/`PICKED` slots, clears `round.scheduledAt`, creates the new `OPEN` slots, and publishes `InterviewRescheduledNotificationEvent` only when an active `SCHEDULED` meeting existed.
   - `RecruitmentProcessServiceImpl` uses a **single constructor** injecting `InterviewSlotRepository` & `InterviewScheduleRepository`, batch-hydrates `slots`/`schedules` in `buildDetailResponse` (`toEnrichedRoundResponses`), and transitions active `SCHEDULED` schedules to `DONE` when `updateInterviewRound` records a non-`PENDING` result.
3. **Rule 13 §5 Candidate Slot Picking (`POST /api/v1/me/interviews/{roundId}/pick`)**:
   - `InterviewScheduleServiceImpl#pickSlot` runs with `@Transactional(propagation = Propagation.NOT_SUPPORTED)` so HikariCP connections are NEVER held across external HTTP calls:
     1. **Step 1 (`InterviewScheduleTxService#preparePickSlot`, `@Transactional(readOnly = true)`)**: validates positive IDs (`404`), `OwnershipGuard.requireSelf`, eligibility (`SCREENING|INTERVIEW`, `PENDING` round, no active `SCHEDULED`), `OPEN` slot status (`409 SLOT_NOT_AVAILABLE`), future `startAt` (`409 SLOT_EXPIRED`), and loads `JobSummaryDto`, then releases the DB connection.
     2. **Step 2 (External HTTP outside TX)**: calls `ExternalApiClient#createMeetRoom(meetTitle, startAt, endAt)` (`X-Service-Key` -> mock `POST /meet/rooms`, returning `503 EXTERNAL_UNAVAILABLE` on failure with zero partial DB state).
     3. **Step 3 (`InterviewScheduleTxService#commitPickedSlot`, `@Transactional(rollbackFor = Exception.class)`)**: re-acquires canonical `Application -> InterviewRound -> InterviewSlot -> InterviewSchedule` locks, re-validates eligibility/status/future timestamp, marks picked slot `PICKED`, cancels sibling `OPEN` slots -> `CANCELLED`, updates `round.scheduledAt`, persists `InterviewSchedule(SCHEDULED)` via `saveAndFlush`, and publishes `InterviewConfirmedNotificationEvent`.
     4. **Step 4 (Outer `NOT_SUPPORTED` 409 Translation)**: `InterviewScheduleServiceImpl#pickSlot` catches `DataIntegrityViolationException | ObjectOptimisticLockingFailureException` **outside** `@Transactional` (preventing JPA rollback-only `UnexpectedRollbackException` `500`) and translates to `409 ConflictException("SLOT_NOT_AVAILABLE", ...)`.
4. **`.ics` Invitations, CWE-93 Sanitization & Post-Commit Email (`IcsCalendarBuilder` & `InterviewNotificationListener`)**:
   - `IcsCalendarBuilder#buildInterviewInvite` outputs RFC 5545 `METHOD:REQUEST` `.ics` with **both attendees** (`candidateEmail` and `interviewerEmail`, plus `ORGANIZER:MAILTO:<mailFrom>`), strips `\r`, `\n`, `\t`, control chars, and delimiter characters (`:`, `;`, `"`, `,`, `\`) from `CN`/`MAILTO` parameters (**CWE-93** protection), and escapes `SUMMARY`, `DESCRIPTION`, and `LOCATION`.
   - `InterviewNotificationListener` handles `InterviewConfirmedNotificationEvent` (`.ics` attached) and `InterviewRescheduledNotificationEvent` (cancellation notice without `.ics`) at `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)` on `@Async("notificationTaskExecutor")`, formatting timestamps in `Asia/Ho_Chi_Minh` (`dd/MM/yyyy HH:mm – HH:mm (GMT+7)`), HTML-escaping all dynamic values (`HtmlUtils.htmlEscape`), sanitizing headers (`HrNotificationListener.sanitizeHeader`), and logging zero PII.
5. **15-Minute Reminder Scheduler & Weekly Calendar (`InterviewReminderScheduler`)**:
   - Runs every 15 minutes (`app.recruitment.interview-reminder-cron: 0 */15 * * * *`, `app.recruitment.interview-reminder-zone: UTC`, both registered in `additional-spring-configuration-metadata.json`) under PostgreSQL session advisory lock (`pg_try_advisory_lock(7391846205193847261L)`).
   - `sendScheduledReminders()` runs in `Propagation.NOT_SUPPORTED`, queries `InterviewScheduleRepository#findDueReminderCandidates` (single intra-module JPQL join skipping `HIRED`/`REJECTED`/`WITHDRAWN` apps and evaluated rounds), batch-loads jobs and users in `O(1)` calls, claims each 24h (`60 < min <= 1440`) or 1h (`0 <= min <= 60`) reminder atomically via separate bean `InterviewReminderTxService#claimReminder` (`Propagation.REQUIRES_NEW` + `findByIdForUpdate`), and dispatches reminder emails **outside** `@Transactional`.
   - `GET /api/v1/companies/me/interviews?from=&to=` executes single intra-module JPQL `findCalendarSchedules` + `O(1)` batch hydration without silent 500-row truncation.

**Expiry and no-show (`InterviewExpiryScheduler`, `V99__interview_expiry_and_no_show.sql`)**:

- Runs every 5 minutes (`app.recruitment.interview-expiry-cron`, `app.recruitment.interview-expiry-zone`) under its own advisory lock, one transaction per round, and is idempotent.
- An `OPEN` slot whose `end_at` has passed becomes `EXPIRED`; picking it returns `409 SLOT_EXPIRED` (picking is already refused from `start_at`). When no open slot or confirmed schedule remains, candidate and interviewer are emailed once.
- A `SCHEDULED` meeting with a `PENDING` result becomes `NO_SHOW` once `end_at` plus `app.recruitment.interview-no-show-grace-minutes` (default `1440`) has passed, and its slot is released as `EXPIRED`. There is no attendance signal from Rikkei Meet, so the long default avoids flagging interviews whose result is simply not entered yet; a result entered later turns it into `DONE`.
- The application status is never changed automatically: HR reschedules, records a result, or rejects. The meeting link is hidden 15 minutes after the slot ends.

### 1.2. Run Locally & `V66` Sample Data (Zero Passwords in Docs)

Start a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (never store plaintext passwords or secrets in docs):

- `V66__dev_interview_schedules_seed.sql` preserves all `7` `V22` `applications` and `6` `V24` `interview_rounds` untouched, attaching seed rows only to existing `V24` rounds `1` and `2` (`candidate1`):
  1. `interview_slots (id = 1..3)`: `round_id = 2` (Application `#3`, `INTERVIEW`, `round_no = 2`, `result = 'PENDING'`), `3` `OPEN` 1-hour slots (`NOW() + 1 day`, `+2 days`, `+3 days`). `candidate1` immediately sees an active interview invitation with `3` selectable slots on `/candidate/interviews`.
  2. `interview_slots (id = 4)` + `interview_schedules (id = 1)`: `round_id = 1` (`PASS`), `1` `PICKED` historical slot (`NOW() - 2 days`) and `1` `DONE` schedule (`https://meet.rikkei.edu.vn/room-seed0001`, both `reminded_24h_at` and `reminded_1h_at` populated).
  3. Sequences `interview_slots_id_seq` and `interview_schedules_id_seq` advanced idempotently via `setval`.
- **Demo Accounts**:
  - `candidate1` (`candidate1@rikkeijobs.test`): open `/candidate/interviews` to inspect the seeded Round #2 invitation and pick a slot (`POST /meet/rooms` + Mailpit `.ics` with 2 attendees).
  - `hr2` (`hr2@rikkeijobs.test`, `company_id = 2`): manage Company 2 applications in `/hr/recruitment`, propose/reschedule slots on `SCREENING`/`INTERVIEW` `PENDING` rounds, and view the 7-day weekly grid at `/hr/interviews`.

### 1.3. OpenAPI Contract (`109` Paths / `126` Operations + `4/4` Public Jobs)

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`109` paths / `126` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`113` paths / `130` operations combined), adding `5` UT-06 endpoints in `InterviewScheduleController` (`RoutePolicyRegistry` Section `7` & `9c`, `GET /api/v1/companies/me/interviews` placed before `/api/v1/companies/{id}`):

| Method & Endpoint | Role | Success | Key Error Codes |
|---|---|---|---|
| `POST /api/v1/rounds/{roundId}/slots` | `HR` (owning company) | `201` (`List<InterviewSlotResponse>`) | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 SCHEDULE_ALREADY_EXISTS` / `ROUND_ALREADY_EVALUATED` / `APPLICATION_TERMINAL` |
| `POST /api/v1/rounds/{roundId}/reschedule` | `HR` (owning company) | `201` (`List<InterviewSlotResponse>`) | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 ROUND_ALREADY_EVALUATED` / `APPLICATION_TERMINAL` |
| `GET /api/v1/companies/me/interviews?from=&to=` | `HR` | `200` (`List<HrInterviewCalendarItemResponse>`) | `400 VALIDATION_ERROR`, `401`, `403` |
| `GET /api/v1/me/interviews` | `CANDIDATE` | `200` (`List<CandidateInterviewInvitationResponse>`) | `401`, `403` |
| `POST /api/v1/me/interviews/{roundId}/pick` | `CANDIDATE` (owner only) | `200` (`InterviewScheduleResponse`) | `400 VALIDATION_ERROR`, `401`, `403`, `404`, `409 SLOT_NOT_AVAILABLE` / `SLOT_EXPIRED`, `503 EXTERNAL_UNAVAILABLE` |

### 1.4. Frontend Direction A & CSS Budget (`31,743 B <= 31,744 B`)

- **Direction A & CSS Budget (`31,743 B <= 31,744 B`)**: All legacy `.rj-rec-*` CSS rules from `00d27fe` and `identity.css` diffs were removed. Adding `.rec-week-grid` (`7` columns at `>= 1400px`, `4` columns at `1024..1399px`, `2` columns at `<= 1023px`, `1` column at `<= 639px`, paired with `.rj-metrics-strip`) + `.rec-week-item` overflow protection (`max-width: 100%; overflow: hidden`) was balanced by safely deduplicating redundant property blocks inside `frontend/src/features/recruitment/styles/recruitment.css`, keeping Production CSS `gzip -9` at **`31,743 B`** (Node `zlib`) / **`31,606 B`** (GNU `gzip -9`, `<= 31,744 B` budget), Entry JS `gzip -9` at **`90,561 B`** (`90,404 B` GNU `gzip -9`, `<= 105,000 B`), and `compute-contrast.mjs` at **`149/149`**.
- **Implemented Pages & Components**:
  - `ProposeSlotsModal.tsx`: portaled `.rj-dialog` (`createPortal`, `useScrollLock`, `dialogFocusUtils` focus trap/restore, `1..5` slots validation `>= 30m` non-overlapping future, `409` refresh recovery) shared for both `"Đề xuất lịch"` and `"Đổi lịch"`.
  - `CandidateInterviewsPage.tsx` (`/candidate/interviews`): invitations list, `"Vào phòng họp"` Meet link, `OPEN`/`PICKED`/`CANCELLED` slots, portaled confirmation modal (`PickSlotConfirmModal`), and `409` reload recovery.
  - `HrInterviewCalendarPage.tsx` (`/hr/interviews`): `.rj-cmd-header`, `.rj-docked-panel` week navigation (`"Tuần trước"`, `"Tuần này"`, `"Tuần sau"`), 7-day `Asia/Ho_Chi_Minh` grid (`.rec-week-grid`), and portaled `ScheduleDetailDialog`.
  - `InterviewRoundsSection.tsx` & `ApplicationDetailPage.tsx`: round slot/schedule summary, `"Đề xuất lịch"` / `"Đổi lịch"` / `"Vào phòng họp"` controls, and `slotModalState` reconciliation in `reconcileModalsWithFreshDetail`.
  - Navigation: `34` protected routes in `routePolicies.ts` (`CANDIDATE` `15`, `HR` `6`), `"Lịch phỏng vấn"` items in `ROLE_MENU_CONFIG.CANDIDATE` (`12`) and `ROLE_MENU_CONFIG.HR` (`5`), plus secondary CTAs on `CandidateHomePage` and `HrHomePage`.

### 1.5. Verification Summary

- **Backend (`M1` + Final Gate 1)**: **PASS** — **`155` `*Test.java` classes, `1,886/1,886` Maven tests PASS** (`25:52 min`), Spotless `733` files clean, SpotBugs `0/0`, `-Xlint:all -Werror` `0` warnings, SQLFluff `0` errors on `V65`, Real JDT.LS (`125`, `0/0`) & SpringBoot.LS (`128`, `0/0`), `OpenApiCoverageIntegrationTest` (`109` paths / `126` ops + `4/4` `public-jobs`), `YamlConfigurationMetadataTest` (`10` properties).
- **Frontend (`M2` + Final Gate 1)**: **PASS** — ESLint/TS/Prettier `0` errors, **`83` Vitest files, `1,023/1,023` tests x3 (`68.37s`/`64.39s`/`67.10s`, `0 act()` warnings)**, CSS **`31,743 B <= 31,744 B`** (`31,606 B` GNU gzip), Entry JS **`90,561 B <= 105,000 B`** (`90,404 B` GNU gzip), Contrast **`149/149`**.
- **Doc & Config Sync (`M3-Docs` + Final Gate 1)**: **PASS** — `.\check.ps1` **`26/26 PASS`** (`16m55s`), `./check.sh` **`26/26 PASS`** (`29m38s`), and Final Gate 2 Reviewer + Challenger **`0 HIGH / 0 MED / 0 LOW`** (see [VERIFICATION.md](VERIFICATION.md)).
- **Docker E2E (`M3-E2E` + Final Gate 1)**: **PASS** — **`42/42` suites, `430` test cases, `3,793` assertions (`95.36s`)** (including `e2e/tier1-features/test_interview_schedule.test.mjs` `8/8` cases / `165` assertions and `e2e/tier1-features/test_openapi_docs.test.mjs` `6/6` cases / `200` assertions).
- **Host `/browser`**: **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500` — full walkthrough in [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md)).

---

## Part 2: Tiếng Việt

### 2.1. Kiến trúc Module `recruitment` (`UT-06`), Bảng `interview_slots`/`interview_schedules` & Rule 13 §5

`UT-06` (`T0236BB`) mở rộng module `recruitment` (`MOD-06`) hoàn thiện quy trình đặt lịch phỏng vấn giữa HR và ứng viên, tích hợp phòng họp Rikkei Meet, thiệp lịch `.ics` và job nhắc lịch định kỳ:

1. **Cơ sở dữ liệu (`V65__interview_slots_and_schedules.sql` — migration prod thứ `26`)**:
   - Bảng **`interview_slots`**: `round_id` (khóa ngoại nội bộ `fk_interview_slots_round` tới `interview_rounds(id) ON DELETE CASCADE`), `start_at`/`end_at` (`TIMESTAMPTZ`, ràng buộc `chk_interview_slots_range` `end_at > start_at`), `status` (`OPEN | PICKED | CANCELLED`), `version` (`@Version`), chỉ mục `idx_interview_slots_round_id_start_at` và chỉ mục duy nhất bán phần `uq_interview_slots_one_picked` (tối đa 1 khung `PICKED` mỗi vòng).
   - Bảng **`interview_schedules`**: `round_id` (`fk_interview_schedules_round`), `slot_id` (`fk_interview_schedules_slot`), `meet_url` (`VARCHAR(500)`), `reminded_24h_at`, `reminded_1h_at`, `status` (`SCHEDULED | DONE | CANCELLED`), `version` (`@Version`), các chỉ mục tra cứu theo vòng/trạng thái/slot và chỉ mục duy nhất bán phần `uq_interview_schedules_one_scheduled` (tối đa 1 lịch `SCHEDULED` mỗi vòng).
   - Tuyệt đối không có khóa ngoại hay `JOIN` chéo module (Rule 14); bỏ `@Repository` trên Spring Data interface và dùng `@SequenceGenerator(allocationSize = 1)`.
2. **HR đề xuất khung giờ & Đổi lịch (`POST /api/v1/rounds/{roundId}/slots` & `/reschedule`)**:
   - Kiểm tra `1..5` khung giờ ở tương lai, không giao nhau, thời lượng mỗi khung `>= 30` phút (`400 VALIDATION_ERROR`).
   - Tuân thủ thứ tự khóa chuẩn **`Application -> InterviewRound -> InterviewSlot -> InterviewSchedule`** để chống AB-BA deadlock với `pickSlot` và `updateInterviewRound`; bảo vệ IDOR qua `JobVerificationClient#getJobSummary` + `OwnershipGuard.requireCompanyAccess` (`404 NOT_FOUND`); chặn đơn kết thúc/sai trạng thái (`409 APPLICATION_TERMINAL` / `INVALID_APPLICATION_STATE`) và vòng đã chấm điểm (`round.result != PENDING` -> `409 ROUND_ALREADY_EVALUATED`).
   - `proposeSlots` chặn nếu vòng đang có lịch `SCHEDULED` (`409 SCHEDULE_ALREADY_EXISTS`); `rescheduleRound` hủy lịch `SCHEDULED` cũ (nếu có) và các slot `OPEN`/`PICKED`, xóa `round.scheduledAt`, tạo các slot `OPEN` mới và chỉ phát `InterviewRescheduledNotificationEvent` khi trước đó có buổi phỏng vấn `SCHEDULED`.
   - `RecruitmentProcessServiceImpl` chỉ giữ **1 constructor duy nhất** (tiêm `InterviewSlotRepository` & `InterviewScheduleRepository`), nạp lô `slots`/`schedules` tránh N+1 và chuyển lịch `SCHEDULED` sang `DONE` khi vòng phỏng vấn được chấm kết quả khác `PENDING`.
3. **Ứng viên chọn khung giờ chuẩn Rule 13 §5 (`POST /api/v1/me/interviews/{roundId}/pick`)**:
   - `InterviewScheduleServiceImpl#pickSlot` chạy ở `Propagation.NOT_SUPPORTED` để **tuyệt đối không giữ kết nối HikariCP trong lúc gọi HTTP ra Rikkei Meet**:
     1. `InterviewScheduleTxService#preparePickSlot` (`readOnly = true`): kiểm tra ID dương (`404`), `OwnershipGuard.requireSelf`, trạng thái đơn/vòng, chưa có lịch `SCHEDULED`, slot ở trạng thái `OPEN` (`409 SLOT_NOT_AVAILABLE`) và còn ở tương lai (`409 SLOT_EXPIRED`), nạp `JobSummaryDto` rồi đóng giao dịch ngay.
     2. Gọi `ExternalApiClient#createMeetRoom(...)` (`POST /meet/rooms` với `X-Service-Key`; lỗi kết nối trả `503 EXTERNAL_UNAVAILABLE`, không để lại rác trong CSDL).
     3. `InterviewScheduleTxService#commitPickedSlot` (`@Transactional(rollbackFor = Exception.class)`): xin khóa `Application -> InterviewRound -> InterviewSlot -> InterviewSchedule`, kiểm tra lại điều kiện, chuyển slot chọn -> `PICKED`, hủy các slot `OPEN` còn lại -> `CANCELLED`, gán `round.scheduledAt`, lưu `InterviewSchedule(SCHEDULED)` bằng `saveAndFlush` và phát `InterviewConfirmedNotificationEvent`.
     4. Lớp ngoài `NOT_SUPPORTED` trong `pickSlot` bắt `DataIntegrityViolationException | ObjectOptimisticLockingFailureException` (ngoài `@Transactional`, tránh `UnexpectedRollbackException` `500`) và dịch thống nhất sang `409 ConflictException("SLOT_NOT_AVAILABLE", ...)`.
4. **File `.ics` 2 người tham dự, chống CWE-93 & Email sau commit (`IcsCalendarBuilder`, `InterviewNotificationListener`)**:
   - `IcsCalendarBuilder#buildInterviewInvite` gắn đủ **cả 2 `ATTENDEE`** (ứng viên và `round.interviewerEmail` cùng `ORGANIZER:MAILTO:<mailFrom>`), lọc sạch `\r`, `\n`, `\t`, ký tự điều khiển và ký tự phân tách `:`, `;`, `"`, `,`, `\` trong `CN`/`MAILTO` (chống tiêm dòng/tham số **CWE-93**), thoát ký tự RFC 5545 trên `SUMMARY`/`DESCRIPTION`/`LOCATION`.
   - `InterviewNotificationListener` xử lý `InterviewConfirmedNotificationEvent` (đính kèm `.ics`) và `InterviewRescheduledNotificationEvent` tại `TransactionPhase.AFTER_COMMIT` trên `notificationTaskExecutor`, định dạng giờ theo `Asia/Ho_Chi_Minh` (`(GMT+7)`), thoát HTML (`HtmlUtils.htmlEscape`), làm sạch header và không ghi PII vào log.
5. **Job nhắc lịch mỗi 15 phút & Lịch tuần HR (`InterviewReminderScheduler`)**:
   - Chạy theo `app.recruitment.interview-reminder-cron` (`0 */15 * * * *`) và `app.recruitment.interview-reminder-zone` (`UTC`) dưới khóa tư vấn phiên PostgreSQL (`pg_try_advisory_lock(7391846205193847261L)`).
   - Truy vấn SQL nội bộ `findDueReminderCandidates` loại sẵn đơn kết thúc và vòng đã chấm, nạp lô job/user theo lô `O(1)` (không N+1), đánh dấu từng mốc 24h (`60 < phút <= 1440`) hoặc 1h (`0 <= phút <= 60`) nguyên tử qua `InterviewReminderTxService#claimReminder` (`Propagation.REQUIRES_NEW` + `findByIdForUpdate`) rồi mới gửi email **ngoài** giao dịch DB.

**Hết hạn khung giờ và không tham gia (`InterviewExpiryScheduler`, `V99__interview_expiry_and_no_show.sql`)**:

- Chạy mỗi 5 phút (`app.recruitment.interview-expiry-cron`, `app.recruitment.interview-expiry-zone`) dưới khóa tư vấn riêng, mỗi vòng một giao dịch, chạy lại không đổi kết quả.
- Slot `OPEN` đã qua `end_at` chuyển `EXPIRED`; chọn slot đó trả `409 SLOT_EXPIRED` (việc chọn vốn đã bị chặn từ `start_at`). Khi không còn slot mở hay lịch đã chốt, ứng viên và người phỏng vấn nhận một email.
- Lịch `SCHEDULED` còn `PENDING` chuyển `NO_SHOW` khi đã qua `end_at` cộng `app.recruitment.interview-no-show-grace-minutes` (mặc định `1440`), slot được giải phóng thành `EXPIRED`. Rikkei Meet chưa gửi tín hiệu tham gia nên mặc định để dài, tránh gắn nhầm buổi chỉ chưa nhập kết quả; nhập kết quả sau đó sẽ chuyển thành `DONE`.
- Trạng thái đơn ứng tuyển không tự đổi: HR đổi lịch, nhập kết quả hoặc từ chối. Link phòng họp bị ẩn sau khi slot kết thúc 15 phút.

### 2.2. Hướng dẫn Chạy & Dữ liệu Mẫu `V66` (Không chứa Mật khẩu)

Khởi động stack Docker Compose bằng `.env.example` theo lệnh tại mục 1.2. Thông tin mật khẩu mẫu (`DEV_SEED_PASSWORD`) tra cứu tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu vào tài liệu).

- `V66__dev_interview_schedules_seed.sql` (migration dev thứ `48`) bảo toàn nguyên vẹn `7` đơn `V22` và `6` vòng `V24`:
  - Gắn `3` slot `OPEN` (`id = 1..3`, `+1/+2/+3` ngày, 1 giờ) vào `round_id = 2` (đơn `#3` của `candidate1`, `INTERVIEW`, `PENDING`) để `/candidate/interviews` có sẵn lời mời phỏng vấn.
  - Gắn `1` slot `PICKED` (`id = 4`) và `1` lịch `DONE` (`id = 1`, `https://meet.rikkei.edu.vn/room-seed0001`, đã ghi `reminded_24h_at` và `reminded_1h_at`) vào `round_id = 1` (`PASS`) và cập nhật `setval` cho cả hai sequence.

### 2.3. Giao diện Direction A (`31,743 B` CSS), OpenAPI & Trạng thái Kiểm chứng

- **OpenAPI (`dev` only)**: **`109` paths / `126` operations** trên `/api/api-docs` + **`4` paths / `4` operations** trên `/api/api-docs/public-jobs` (`+5` endpoint mới tại `InterviewScheduleController`; đặt `GET /api/v1/companies/me/interviews` trước `/api/v1/companies/{id}`).
- **Direction A UI**: Xóa bỏ toàn bộ `.rj-rec-*` và diff `identity.css`; xây dựng lại `ProposeSlotsModal`, `CandidateInterviewsPage` (`/candidate/interviews`), `HrInterviewCalendarPage` (`/hr/interviews`, lưới 7 ngày múi giờ `Asia/Ho_Chi_Minh`), tích hợp `InterviewRoundsSection` & `ApplicationDetailPage` (`34` protected routes), tối ưu khử trùng CSS trong `recruitment.css` giữ Production CSS `gzip -9 = 31,743 B <= 31,744 B`, Entry JS `90,561 B <= 105,000 B`, `compute-contrast.mjs` `149/149`.
- **Tóm tắt kiểm chứng**: Backend M1 + Final Gate 1 **PASS** (`155` lớp / `1,886/1,886` tests, `25:52 min`, Spotless `733`, SpotBugs `0/0`, SQLFluff `0`, Real JDT.LS `125/0/0` & SpringBoot.LS `128/0/0`), Frontend M2 + Final Gate 1 **PASS** (`83` tệp / `1,023/1,023` tests x3 `0 act()`, CSS `31,743 B`, Entry JS `90,561 B`, Contrast `149/149`), Docker E2E **PASS** (`42/42` suites, `430` cases, `3,793` assertions, `95.36s`; gồm `test_interview_schedule.test.mjs` `8/8` / `165` asserts và `test_openapi_docs.test.mjs` `6/6` / `200` asserts), Final Gate 1 (`.\check.ps1` `26/26 PASS` `16m55s`, `./check.sh` `26/26 PASS` `29m38s`), Final Gate 2 (`Reviewer` & `Challenger`: `0 HIGH / 0 MED / 0 LOW`), và Antigravity built-in `/browser` **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; chi tiết tại [VERIFICATION.md](VERIFICATION.md) và [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md)).
