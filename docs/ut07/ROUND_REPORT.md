# Báo cáo Tổng kết Round UT-07 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: `` `[8/11]` `` PR `#34` — Round `UT-07` (`T02364F`: Offer và nhận việc)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/UT-07-offer-onboarding` (`38167dd`) đang hợp nhất với `origin/develop` (`6874c88`), toàn bộ thay đổi giữ **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**:
  - Backend (`M1` + Final Gate 1): **PASS** (`152` lớp `*Test.java`, `1,856/1,856` Maven tests, Spotless `705` files clean, SpotBugs `0/0`, `-Xlint:all -Werror` `0` warnings, SQLFluff `0` lỗi trên `V63`, Real JDT.LS `22/0/0` & SpringBoot.LS `9/0/0`, OpenAPI `104` paths / `121` operations + `4/4` `public-jobs`).
  - Frontend Direction A (`M2` + Final Gate 1): **PASS** (`82` tệp Vitest, `1,012/1,012` tests x3 `0 act()`, `recruitment.css` giữ nguyên từ `origin/develop`, Production CSS `gzip -9 = 31,737 B <= 31,744 B`, Entry JS `90,343 B <= 105,000 B`, `compute-contrast.mjs` `149/149`).
  - Docs & Config Sync (`M3-Docs`): **PASS** (`sync-agent-config.mjs --check` `175/175`, `validate-agent-config.mjs` `10/10`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2` `0` lỗi, `cspell` `0` lỗi).
  - Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1): **PASS** (`41/41` suites, `422` test cases, `3,617` assertions, `73.01s`; bổ sung `test_offer_onboarding.test.mjs` `9/9` cases / `148` asserts).
  - Final Gate 1 (`.\check.ps1`, `./check.sh`): **PASS** (`26/26 PASS` trên cả Windows PowerShell và Git Bash).
  - Final Gate 2 (`Reviewer` & `Challenger`): **PASS** (`0 HIGH / 0 MED / 0 LOW`).
  - Built-in `/browser` (`3` batches `2c585fe9`, `bbd88847`, `c2f17580`): **`HOST-VERIFIED PASS`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/ut07/PHASE0_ACK.md`)

- Toàn bộ tài liệu chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `UT-07_T02364F.md`, `SPEC.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), 16 quy tắc `.claude/rules/` và các kỹ năng áp dụng đã được đọc đầy đủ trước khi chỉnh sửa.
- Nhật ký `Re-read:` đã được ghi đầy đủ trong `docs/ut07/PHASE0_ACK.md` trước từng nhóm thay đổi (`Change Group 1`, `Change Group 2`, `Change Group 3` của M1, `M3-Docs`, `M3-Docs-E2ESync` và `M3-Docs-BrowserPass`).

---

## 2. Dọn Prototype `UT-02`, Giải quyết `45` Xung đột `UU` & Gia cố Backend (`M1`)

Do nhánh `38167dd` tách từ `da89a1e` (`NT-02`) trước khi các vòng `UT-01`, `UT-02`, `DG-04`, `NT-05`, `HS-01..06`, `AI-02`, `DT-02/03`, `DG-03` được gộp vào `origin/develop` (`6874c88`), nhóm đã xử lý triệt để:

1. **Dọn sạch `13` tệp prototype `UT-02` / trùng lặp từ `38167dd` và hoàn nguyên `RikkeiJobsApplication.java`**:
   - Xóa các migration cũ trùng số (`V15__recruitment_applications_and_interviews.sql`, `V17__offers_and_employment_records.sql`, `V18__dev_recruitment_and_offers_seed.sql`), lớp trung gian thừa (`JobRecruitmentInfoDto`, `JobRecruitmentQueryService`, `RecruitmentPageResponse`, `ApplicationStatusTransitionMatrix`, `ApplicationStatusTransitionMatrixTest`, `OfferEligibilityEvaluator`, `RecruitmentMailService`, `RecruitmentMapper`), và 2 trang UI prototype (`CandidateApplicationsPage.tsx`, `HrApplicationsPage.tsx`).
   - Hoàn nguyên `RikkeiJobsApplication.java` về `origin/develop` vì `@EnableScheduling` đã được khai báo trên `AiSchedulingConfig.java`.
2. **Giải quyết toàn bộ `45` xung đột `UU`**:
   - Giữ nguyên bản chuẩn `origin/develop` (`THEIRS`) cho `30` tệp nền (`UT-01`/`UT-02` controllers, DTOs, entities có `@Version` & `@SequenceGenerator`, `ApplicationStatus`, `RecruitmentProcessService`, `recruitment.css` giữ ngưỡng `31,737 B`, v.v.).
   - Hợp nhất `origin/develop` + bổ sung `UT-07` cho `15` tệp (`RoutePolicyRegistry.java` mục `9b` đặt `/api/v1/me/offers` và `/api/v1/me/employment-records` trước `/{id}`, `recruitment/package-info.java`, `ApplicationProcessDetailResponse.java`, `ApplicationRepository.java`, `RecruitmentProcessServiceImpl.java`, `ProfileSeparationIntegrationTest.java`, `App.tsx`, `routePolicies.ts` lên `32` protected routes, `roleMenuConfig.ts`, `SharedAppLayout.test.tsx`, `roleUtils.test.ts`, `types.ts`, `recruitmentApi.ts`, `ApplicationStatusBadge.tsx`, `ApplicationDetailPage.tsx`).
3. **Flyway `V63` / `V64` & Chống đụng độ Seed**:
   - Đánh số lại migration thành **`V63__offers_and_employment_records.sql`** (`25` prod, lẻ) và **`V64__dev_offers_and_employment_seed.sql`** (`46` dev, chẵn).
   - `V64` không chèn thêm dòng nào vào `applications` hay `interview_rounds` (giữ nguyên `7` đơn `V22` và `6` vòng `V24`), chỉ gắn `offers` (`id = 1` `SENT`, `id = 2` `ACCEPTED`) và `employment_records` (`id = 1`) vào `application_id = 4` (`OFFER`) và `5` (`HIRED`) của `candidate1`.
   - Cập nhật toàn bộ `14` tệp test migration sẵn có (`24 -> 25` / `44 -> 46`) và bổ sung `OfferMigrationIntegrationTest`.
4. **Sửa lỗi Kiến trúc, Đồng thời & LSP trong Backend**:
   - **Chống AB-BA Deadlock & JPA Cache Race (`findApplicationIdById`)**: Cả `OfferServiceImpl` (`sendOffer`, `acceptMyOffer`, `declineMyOffer`, `confirmOnboard`) và `OfferExpirationTxService` dùng projection `OfferRepository#findApplicationIdById` trước khi khóa theo thứ tự bất biến **`Application` trước -> `Offer` sau** (`findByIdForUpdate`), triệt tiêu cả AB-BA deadlock lẫn lỗi race condition từ JPA 1st-level cache.
   - **Đồng bộ đọc trạng thái hết hạn (`OfferMapper`)**: Cả `OfferServiceImpl` và `RecruitmentProcessServiceImpl#buildDetailResponse` dùng chung `OfferMapper.toOfferResponse(..., OffsetDateTime.now(clock))` để tính `effectiveStatus = EXPIRED` khi `SENT` quá `responseDeadline` mà không ghi DB trên `GET`.
   - **Tách Transaction Job Hết hạn (`OfferExpirationTxService`)**: `OfferServiceImpl#expireOverdueOffers` ủy quyền từng Offer sang bean riêng `OfferExpirationTxService` (`Propagation.REQUIRES_NEW`) tránh tự gọi qua proxy Spring, kết hợp `pg_try_advisory_lock` trong `OfferExpirationScheduler`.
   - **Chuẩn Spring Data & Metadata**: Gỡ bỏ `@Repository` khỏi interface Spring Data JPA (`OfferRepository`, `EmploymentRecordRepository`), đăng ký `app.recruitment.offer-expiration-cron` và `app.recruitment.offer-expiration-zone` trong `additional-spring-configuration-metadata.json` (`0` cảnh báo `SpringBoot.LS`), và bỏ endpoint trùng `GET /api/v1/me/applications` khỏi `CandidateOfferController`.
   - **Email bất đồng bộ sau commit (`OfferNotificationListener`)**: Gửi ở `AFTER_COMMIT` trên `notificationTaskExecutor`, lọc header, thoát HTML, nút CTA `/candidate/offers`, không ghi PII trong log.

---

## 3. Nâng cấp Giao diện Direction A `.rj-*` & Ngân sách CSS `31,737 B` (`M2`)

| Hạng mục | Thực hiện nâng cấp Direction A (`M2`) | Kết quả |
|---|---|---|
| **Stylesheet & CSS Budget** | Giữ nguyên `recruitment.css` của `origin/develop` (`+0 B` CSS); loại bỏ hoàn toàn các lớp legacy `.rj-rec-*` và trang prototype (`CandidateApplicationsPage`, `HrApplicationsPage`). Production CSS `gzip -9` giữ nguyên **`31,737 B <= 31,744 B`** | **PASS** |
| **Trang `CandidateOffersPage.tsx` & `OfferCountdown.tsx`** | Dựng trên `RoleHomeLayout`, `PageHeader`, `.rj-surface-card`, `.rj-spec-dl`, `.rj-alert-*`, `OfferStatusBadge` (`ApplicationStatusBadge.tsx`, nhãn gọn `<= 20` ký tự tại `320/375px`), và `OfferCountdown` (`role="timer"`, `setInterval` chỉ chạy khi `SENT`, xử lý sạch khi mount đã quá hạn, gọi `onExpire` tối đa 1 lần qua ref). Cập nhật `32` protected routes (`routePolicies.ts`) và mục `"Offer"` (`roleMenuConfig.ts`) | **PASS** |
| **Portal Modals (`SendOfferModal`, `DeclineOfferModal`) & `ApplicationDetailPage`** | Dùng `createPortal(..., document.body)` + `.rj-dialog-backdrop`/`.rj-dialog` + `useScrollLock(true)` + `dialogFocusUtils` (focus trap/restore, fallback focus trong `DeclineOfferModal`, đồng bộ `expandedDetailById`, chặn `Escape` khi đang gửi), khôi phục xung đột `409` tại chỗ; `ApplicationDetailPage` bổ sung `sendOfferOpen` vào `reconcileModalsWithFreshDetail` | **PASS** |
| **`HrOfferSection` & `CandidateWorkExperienceSection`** | `HrOfferSection` hiển thị bảng thông tin Offer, `declineReason` trong `.rj-alert-danger` khi `DECLINED`, nút `"Xác nhận đã đi làm"` cho `HR` (đã khử trùng banner thành công), chế độ chỉ đọc cho `STAFF`. `CandidateWorkExperienceSection` gắn vào `CandidateProfilePage.tsx` hiển thị `"Kinh nghiệm: <vị trí> tại <công ty>"`, định dạng ngày `formatDisplayDate`, link `/candidate/offers` | **PASS** |
| **Kiểm thử & Tương phản** | Vitest `OfferWorkflowUT07.test.tsx` + toàn bộ suite: **`82` tệp / `1,012/1,012` tests x3 PASS (`0 act()`)**; `compute-contrast.mjs` **`149/149`** | **PASS** |

---

## 4. Bảng Tổng hợp Trạng thái Kiểm chứng

| Cổng / Công cụ | Trạng thái | Bằng chứng / Ghi chú |
|---|---|---|
| **Backend M1 + Final Gate 1 (`mvnw`, SQLFluff, LSP)** | **PASS** | `152` lớp `*Test.java`, **`1,856/1,856` tests PASS**; Spotless `705` files clean; `-Xlint:all -Werror` `0` warnings; SpotBugs `0/0`; SQLFluff `0` lỗi trên `V63`; Real JDT.LS (`22`, `0/0`) & SpringBoot.LS (`9`, `0/0`); OpenAPI **`104` paths / `121` ops + `4/4` `public-jobs`** |
| **Frontend M2 + Final Gate 1 (`lint`, `typecheck`, `Vitest x3`, `build`, `contrast`)** | **PASS** | `82` tệp / **`1,012/1,012` tests x3 PASS (`0 act()`)**; CSS **`31,737 B <= 31,744 B`** (`+0 B`); Entry JS **`90,343 B <= 105,000 B`**; `compute-contrast.mjs` **`149/149`** |
| **Docs & Config Sync (`M3-Docs-BrowserPass`)** | **PASS** | `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs` (`10/10`), `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2` (`0` lỗi), `cspell` (`0` lỗi), `git diff --check` (`0`) |
| **Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1)** | **PASS** | **`41/41` suites PASS, `422` test cases, `3,617` assertions (`73.01s`)**; gồm `test_offer_onboarding.test.mjs` (`9/9` cases / `148` asserts) và `test_openapi_docs.test.mjs` (`104`/`121` + `4/4`) |
| **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2** | **PASS** | `.\check.ps1` **`26/26 PASS`**; `./check.sh` **`26/26 PASS`**; Cold-Start Reviewer **`0 HIGH / 0 MED / 0 LOW`**; Empirical Challenger **`0 HIGH / 0 MED / 0 LOW`** |
| **Built-in `/browser` Verification** | **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** | **`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`**; Batch 1 (`2c585fe9`): unauth `/login`, Direction A `36` `.rj-*`/`0` `.rj-rec-*`/`0` emoji, `V64` seed `Offer #1` (`SENT` + `OfferCountdown`) & `Offer #2` (`ACCEPTED`), `/candidate/profile` `CMC Global`, `16/16` `/candidate/offers` + `4/4` `/candidate/profile` `320..1920` & `200%` Light/Dark `0` tràn/chồng lấn; Batch 2 (`bbd88847`): `hr2` guard + `SendOfferModal` trap/`Escape` + `201` + Mailpit tiếng Việt + `DeclineOfferModal` blank blocked -> `200 DECLINED` + `hr2` thấy `REJECTED`/`.rj-alert-danger`; Batch 3 (`c2f17580`): `hr2` `offer id=4` -> `candidate1` `Nhận Offer` `200` (`role="status"` focus, `Đơn #4` giữ nguyên) -> `FPT Software` -> `hr2` `Xác nhận đã đi làm` `200` (`1` banner) -> `Đã xác nhận đi làm` `14/12/2026` -> `staff1` chỉ đọc (`0` mutate) -> hồi quy & `/api/docs` `104`/`121` + `4/4` sạch (chi tiết tại [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md)) |
