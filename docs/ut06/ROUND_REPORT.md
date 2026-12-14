# Báo cáo Tổng kết Round UT-06 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: `` `[9/11]` `` PR `#35` — Round `UT-06` (`T0236BB`: Lịch phỏng vấn và đánh giá vòng)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/UT-06-interview-schedule` (`00d27fe`, trước đó xếp chồng trên `38167dd`) đang hợp nhất với `origin/develop` (`a58c2d9`), toàn bộ thay đổi giữ **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**:
  - Backend (`M1` + Final Gate 1): **PASS** (`155` lớp `*Test.java`, `1,886/1,886` Maven tests, `25:52 min`, Spotless `733` files clean, SpotBugs `0/0`, `-Xlint:all -Werror` `0` warnings, SQLFluff `0` lỗi trên `V65`, Real JDT.LS `125/0/0` & SpringBoot.LS `128/0/0`, `IDE_ARTIFACTS_REMAINING=0`, OpenAPI `109` paths / `126` operations + `4/4` `public-jobs`).
  - Frontend Direction A (`M2` + Final Gate 1): **PASS** (`83` tệp Vitest, `1,023/1,023` tests x3 `0 act()` trong `68.37s`/`64.39s`/`67.10s`, loại bỏ toàn bộ `.rj-rec-*`, Production CSS `gzip -9 = 31,743 B <= 31,744 B` / `31,606 B` GNU gzip, Entry JS `90,561 B <= 105,000 B` / `90,404 B` GNU gzip, `compute-contrast.mjs` `149/149`).
  - Docs & Config Sync (`M3-Docs-BrowserPass`): **PASS** (`sync-agent-config.mjs --check` `175/175`, `validate-agent-config.mjs` `10/10`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2` `0` lỗi, `cspell` `0` lỗi, `git diff --check` `0`).
  - Mock Server & Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1): **PASS** (Mock `8/8` PASS; `42/42` suites, `430` test cases, `3,793` assertions, `95.36s`; gồm `test_interview_schedule.test.mjs` `8/8` cases / `165` asserts và `test_openapi_docs.test.mjs` `6/6` cases / `200` asserts).
  - Final Gate 1 (`.\check.ps1`, `./check.sh`): **PASS** (`26/26 PASS` trên cả Windows PowerShell `16m55s` và Git Bash `29m38s`).
  - Final Gate 2 (`Reviewer` & `Challenger`): **PASS** (`0 HIGH / 0 MED / 0 LOW`).
  - Built-in `/browser` (`3` batches `f4bc25c1`, `e28f153b`, `e1113e92`): **`HOST-VERIFIED PASS`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/ut06/PHASE0_ACK.md`)

- Toàn bộ tài liệu chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `UT-06_T0236BB.md`, `SPEC.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), 16 quy tắc `.claude/rules/` và các kỹ năng áp dụng đã được đọc đầy đủ trước khi chỉnh sửa.
- Nhật ký `Re-read:` đã được ghi đầy đủ trong `docs/ut06/PHASE0_ACK.md` trước từng nhóm thay đổi (`Change Group 1`, `Change Group 2`, `Change Group 3` của M1, `M3-Docs`, `M3-Docs-E2ESync`, `M3-Docs-FESync` và `M3-Docs-BrowserPass`).

---

## 2. Xử lý `39` Xung đột `UU`, `4` Tệp Lỗi thời & `29` Diff Cũ trong `identity/`

Do nhánh `00d27fe` tách từ `38167dd` (trước khi `PR #34 UT-07`, `AuthRedesignM4`, `Direction A`, `HS-01..06`, `DG-02..04`, `DT-01..03` được gộp vào `origin/develop` `a58c2d9`), quá trình hợp nhất đã xử lý triệt để:

1. **Loại bỏ `4` tệp lỗi thời / đụng số từ `00d27fe`**:
   - Xóa `V19__interview_slots_and_schedules.sql` (đụng số `V19__create_recruitment_applications.sql`) và `V20__dev_interview_schedules_seed.sql`, đánh số lại sạch sẽ sang `V65__interview_slots_and_schedules.sql` (`26` prod) và `V66__dev_interview_schedules_seed.sql` (`48` dev).
   - Xóa `RecruitmentMailService.java` và `RecruitmentMapper.java` (đã bị xóa trên `origin/develop`), chuyển toàn bộ logic UT-06 sang `InterviewNotificationListener` + `IcsCalendarBuilder` và `InterviewScheduleMapper`.
2. **Khôi phục `29` diff cũ / Prettier trong `frontend/src/features/identity/**`**:
   - Hoàn nguyên nguyên bản `origin/develop` (`THEIRS`) cho `18` tệp `UU` và `10` tệp non-`UU` thuộc `identity/` bị nhiễu bởi Prettier / nhánh cũ `38167dd`, cùng `OfferFlowIntegrationTest.java` (`THEIRS`).
   - Giữ gọn `roleMenuConfig.ts` và `SharedAppLayout.test.tsx` đúng `origin/develop` cộng thêm mục `"Lịch phỏng vấn"` cho `CANDIDATE` (`11 -> 12` mục, `/candidate/interviews`) và `HR` (`4 -> 5` mục, `/hr/interviews`), nâng `routePolicies.ts` lên `34` protected routes.
3. **Hợp nhất `39` tệp `UU` còn lại**:
   - Backend: `RoutePolicyRegistry.java` (đặt `GET /api/v1/companies/me/interviews` trước `/api/v1/companies/{id}` và bổ sung mục `9c`), `InterviewRoundResponse.java` (bảo toàn `Long version` + constructor 12 tham số ủy quyền), `recruitment/package-info.java`, `RecruitmentProcessServiceImpl.java` (1 constructor duy nhất), `DefaultProfileIntegrationTest.java` & `ProfileSeparationIntegrationTest.java` (`25 -> 26` prod / `46 -> 48` dev).
   - Frontend: `App.tsx`, `routePolicies.ts`, `CandidateHomePage.tsx`, `HrHomePage.tsx`, `recruitmentApi.ts`, `types.ts`, `index.ts`, `ApplicationStatusBadge.tsx`, `InterviewRoundsSection.tsx`, `ApplicationDetailPage.tsx`, `recruitment.css`.

---

## 3. Khắc phục Đầy đủ Review Comment PR `#35` (`huynhhoang04`) & Gia cố Kiến trúc (`M1` + `M2`)

| Hạng mục Review (`huynhhoang04`) | Giải pháp Triệt để Đã Triển khai | Kiểm chứng |
|---|---|---|
| **1. Đụng số Flyway `V19`/`V20` & làm hỏng seed `V22`/`V24`** | Đánh số lại thành `V65__interview_slots_and_schedules.sql` (`26` prod) và `V66__dev_interview_schedules_seed.sql` (`48` dev). `V66` không chèn vào `applications`/`interview_rounds`, chỉ gắn `4` slot + `1` lịch `DONE` vào `round_id = 1, 2` sẵn có (`V24`). Cập nhật `15` test migration/governance + thêm `InterviewScheduleMigrationIntegrationTest`. | SQLFluff `0` lỗi; `15 + 1` suite PASS |
| **2. Thiếu `@Version`, deadlock & `UnexpectedRollbackException` `500` khi race `409`** | Thêm cột `version` (`@Version`) trên `InterviewSlot` & `InterviewSchedule`; chuẩn hóa thứ tự khóa **`Application -> InterviewRound -> InterviewSlot -> InterviewSchedule`** trên `proposeSlots`, `rescheduleRound`, `commitPickedSlot` và `updateInterviewRound`; bắt `DataIntegrityViolationException` / `ObjectOptimisticLockingFailureException` ở lớp ngoài `Propagation.NOT_SUPPORTED` (`InterviewScheduleServiceImpl#pickSlot`) để trả `409 SLOT_NOT_AVAILABLE` thay vì `500`; bổ sung chặn `ROUND_ALREADY_EVALUATED` (`409`). | `InterviewScheduleServiceTest` + `InterviewScheduleIntegrationTest` PASS |
| **3. `createMeetRoom` nằm trong `@Transactional` (vi phạm Rule 13 §5)** | Tách `pickSlot` thành `Propagation.NOT_SUPPORTED` điều phối `InterviewScheduleTxService#preparePickSlot` (`readOnly = true`) -> gọi `ExternalApiClient#createMeetRoom` **ngoài TX** (`503 EXTERNAL_UNAVAILABLE` không để lại rác DB) -> `commitPickedSlot` (`@Transactional(rollbackFor = Exception.class)`). | `InterviewScheduleServiceTest` + `InterviewScheduleIntegrationTest` PASS |
| **4. N+1 query trong `InterviewReminderScheduler`, `getCandidateInvitations` & `getHrCompanyInterviews`** | Tạo JPQL nội bộ `findDueReminderCandidates` và `findCalendarSchedules` trên `InterviewScheduleRepository`, nạp lô `JobSummaryDto` (`getJobSummaries`) và `UserSummaryDto` (`getUsersByIds`) theo `O(1)` lần gọi, thêm `findByApplicationIdInOrderByApplicationIdAscRoundNoAsc` trên `InterviewRoundRepository`; `InterviewReminderScheduler` dùng `pg_try_advisory_lock` + `InterviewReminderTxService` (`REQUIRES_NEW`) trước khi gửi mail ngoài TX. | `InterviewScheduleServiceTest` + `InterviewScheduleIntegrationTest` PASS |
| **5. `.ics` thiếu `ATTENDEE`, lỗ hổng CWE-93 & thông báo đổi lịch** | `IcsCalendarBuilder` xuất đủ **2 `ATTENDEE`** (ứng viên + `interviewerEmail`), lọc sạch `\r\n\t`, control char và `: ; "` trong `CN`/`MAILTO` (chống CWE-93), thoát ký tự RFC 5545; `InterviewNotificationListener` gửi email `AFTER_COMMIT` cho cả xác nhận `.ics` và thông báo hủy khi đổi lịch (`Asia/Ho_Chi_Minh`, `HtmlUtils.htmlEscape`, không ghi PII trong log). | `InterviewScheduleServiceTest` + `InterviewScheduleIntegrationTest` PASS |
| **6. Constructor kép trên `RecruitmentProcessServiceImpl` & `@Repository` dư** | Gộp thành **1 constructor duy nhất** trên `RecruitmentProcessServiceImpl`, xóa `@Repository` trên Spring Data interface, khai báo `app.recruitment.interview-reminder-{cron,zone}` vào `additional-spring-configuration-metadata.json`. | `YamlConfigurationMetadataTest` (`10` props), Real JDT.LS `52/0/0` & SpringBoot.LS `54/0/0` PASS |
| **7. Direction A Frontend, Khắc phục Gate 2 & Ngân sách CSS `<= 31,744 B`** | Xóa toàn bộ `.rj-rec-*` và diff `identity.css`; dựng lại `ProposeSlotsModal` (portal, focus trap/restore, `skipRestoreFocusRef`, `409` reload recovery), `CandidateInterviewsPage` (`canPickStatus` + `handleRefreshAfterConflict`), `HrInterviewCalendarPage` (lưới tuần `Asia/Ho_Chi_Minh`: `7` cột `>= 1400px` / `4` cột `1024..1399px` qua `.rj-metrics-strip rec-week-grid` + `.rec-week-item` chống tràn), `InterviewRoundsSection` & `ApplicationDetailPage`; khử trùng CSS và khôi phục 2 rule `recruitment.css` (`.rec-detail-cmd-header, .rec-cand-dossier-header` `position: static` ở `<= 1023px`, `min-height: 2rem` cho `.rec-table-action-btn`) giữ Production CSS `gzip -9 = 31,743 B <= 31,744 B`. | `Vitest x3` `1,023/1,023` (`0 act()`), CSS `31,743 B` (`31,606 B` GNU gzip), Entry JS `90,561 B`, Contrast `149/149` |

---

## 4. Bảng Tổng hợp Trạng thái Kiểm chứng

| Cổng / Công cụ | Trạng thái | Bằng chứng / Ghi chú |
|---|---|---|
| **Backend M1 + Final Gate 1 (`mvnw`, SQLFluff, Real LSP)** | **PASS** | `155` lớp `*Test.java`, **`1,886/1,886` tests PASS** (`25:52 min`); Spotless `733` files clean; `-Xlint:all -Werror` `0` warnings; SpotBugs `0/0`; SQLFluff `0` lỗi trên `V65`; Real JDT.LS (`125`, `0/0`) & SpringBoot.LS (`128`, `0/0`); `IDE_ARTIFACTS_REMAINING=0`; OpenAPI **`109` paths / `126` ops + `4/4` `public-jobs`** |
| **Frontend M2 + Final Gate 1 (`lint`, `typecheck`, `Vitest x3`, `build`, `contrast`)** | **PASS** | `83/83` tệp / **`1,023/1,023` tests x3 PASS (`68.37s`/`64.39s`/`67.10s`, `0 act()`)**; CSS **`31,743 B <= 31,744 B`** (`31,606 B` GNU gzip); Entry JS **`90,561 B <= 105,000 B`** (`90,404 B` GNU gzip); `compute-contrast.mjs` **`149/149`** |
| **Docs & Config Sync (`M3-Docs-BrowserPass`)** | **PASS** | `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs` (`10/10`, `310` md), `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2` (`316` files, `0` lỗi), `cspell` (`1354` files, `0` lỗi), `git diff --check` (`0`) |
| **Mock Server & Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1)** | **PASS** | Mock `8/8` PASS; **`42/42` suites PASS, `430` test cases, `3,793` assertions (`95.36s`)**; gồm `test_interview_schedule.test.mjs` (`8/8` cases / `165` asserts) và `test_openapi_docs.test.mjs` (`6/6` cases / `200` asserts) |
| **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2** | **PASS** | `.\check.ps1` **`26/26 PASS`** (`16m55s`); `./check.sh` **`26/26 PASS`** (`29m38s`); Cold-Start Reviewer **`0 HIGH / 0 MED / 0 LOW`**; Empirical Challenger **`0 HIGH / 0 MED / 0 LOW`** |
| **Built-in `/browser` Verification** | **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** | **`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`**; Batch 1 (`f4bc25c1`): unauth `/login`, Direction A `142` `.rj-*`/`0` `.rj-rec-*`/`0` emoji, `V66` `round_id=2` pick `200` (`meetUrl`) + 2 slot `Đã hủy` + `"Vào phòng họp"`, Mailpit `2` email + `interview-invite.ics` (`803 B`), `16/16` `/candidate/interviews` (`0` tràn/chồng lấn); Batch 2 (`e28f153b`): `hr2` `/hr/applications/2` -> `roundId=7` + `ProposeSlotsModal` focus trap/`Escape`/guard `<30m` & quá khứ -> `201` -> `candidate1` pick `200` (`meetUrl1`) -> `hr2` `/hr/interviews` lưới tuần + `.rj-dialog` + `16/16` (`1024x768`, `1280x800`, `320..1920`, `200%` Light/Dark `0` tràn/chồng lấn) -> `"Đổi lịch"` `201` + Mailpit `2` email + re-pick `meetUrl2 != meetUrl1`; Batch 3 (`e1113e92`): `hr2` `/hr/applications/1` `768x900` (`position: static`, `0` đè nav), hồi quy `candidate1` & `staff1`, `/api/docs` `109`/`126` + `4/4` (chi tiết tại [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md)) |
