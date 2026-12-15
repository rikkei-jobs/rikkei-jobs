# PR Description — `[UT-04]` T023784: Bảng tuyển dụng cho doanh nghiệp và cán bộ

**Proposed PR Title (copy verbatim)**:

```text
[UT-04] T023784: Bảng tuyển dụng cho doanh nghiệp và cán bộ
```

- **Task Code**: `T023784` (`UT-04` — `[Ứng tuyển & tuyển dụng · UT-04] Bảng tuyển dụng cho doanh nghiệp và cán bộ`)
- **PR**: `` `[10/11]` `` `PR #38` (`feature/UT-04-kanban-board` -> `develop`, merged with `origin/develop` `3ea32f8`, uncommitted)
- **Verification Status**: Backend M1 + Final Gate 1 **PASS** (`157` classes / `1,907/1,907` tests, `17:38 min`, Spotless `742`, `-Xlint:all -Werror` `582` main + `160` test `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Hibernate Statistics `O(1)` `N=1 == N=5`, Real JDT.LS `1.59.0` `14/0/0` & SpringBoot.LS `2.5.0` `14/0/0`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`84/84` files / `1,030/1,030` tests x3 `0 act()`, CSS `dist/assets/index-*.css` `31,738 B` Node / `31,601 B` GNU `<= 31,744 B`, Entry JS `dist/assets/index-*.js` `90,722 B` Node / `90,571 B` GNU, Contrast `149/149`, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`43/43` suites, `436` cases, `3,901` asserts, `77.33s`) | Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`) & Final Gate 2 (`5318696a`, `9884c0c6` `0 defects`) **PASS** | **`HOST-VERIFIED PASS (3 Batches: eb3be882, b28de390, e6181fa2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/ut04/README.md`](README.md) | **Verification Evidence**: [`docs/ut04/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/ut04/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: Vietnamese Summary / Tóm tắt PR (Tiếng Việt)

### 1.1. Tổng quan Nghiệp vụ, Kiến trúc & Khắc phục Review PR `#38`

- **Cơ sở dữ liệu (`V67` prod / `V68` dev)**:
  - Xóa 2 migration đụng số cũ (`V21`/`V22`), đánh số lại thành `V67__applications_job_status_index.sql` (`27` prod, tạo chỉ mục `idx_applications_job_status ON applications (job_id, status, created_at DESC)`) và `V68__dev_kanban_board_seed.sql` (`50` dev, chạy `ANALYZE applications;` và `setval` bảo toàn nguyên vẹn `7` đơn ứng tuyển `V22` và `candidate2 = 0`).
- **API Bảng Kanban `O(1)` & Bộ chọn Cán bộ Phân trang (`GET /api/v1/jobs/{id}/board`, `/api/v1/staff/companies*`)**:
  - `GET /api/v1/jobs/{id}/board` (`RecruitmentBoardController`, `HR` công ty sở hữu hoặc `STAFF` chỉ đọc): kiểm tra IDOR qua `OwnershipGuard.requireCompanyAccess` (`HR` khác công ty nhận `404`), chạy **1 câu SQL native nội bộ `recruitment`** (`ApplicationRepository#findBoardRowsByJobId`) kết hợp nạp lô `O(1)` qua `IdentityPublicService#getUsersByIds`, `JobVerificationClient#getJobRequiredSkills` và `CandidatePublicService#getVerifiedSkillScoresByUserIds` (bỏ qua khi JD không yêu cầu kỹ năng), trả cố định 6 cột `[SUBMITTED, SCREENING, INTERVIEW, OFFER, HIRED, REJECTED]`.
  - `GET /api/v1/staff/companies?page=1&size=20` và `GET /api/v1/staff/companies/{id}/jobs?page=1&size=20` (`StaffCompanyController`): phân trang 1-based chuẩn Rule 13 (`page >= 1`, `1 <= size <= 100`), giữ nguyên constructor `7` tham số trên `CompanyServiceImpl` và khôi phục `CompanyProfileController` (loại bỏ `/companies/me/jobs` trùng lặp với `/api/v1/hr/jobs`).
- **Giao diện Direction A (`@dnd-kit/core: 6.3.1`), Drawer Thao tác & Ngân sách CSS (`31,738 B <= 31,744 B`)**:
  - Bảng Kanban 6 cột (`RecruitmentBoardPage.tsx`, lazy-loaded tại `/hr/board` & `/staff/board`, `36` protected routes): kéo thả bằng `@dnd-kit/core` `6.3.1`, gửi `{ toStatus, note }` qua `POST /api/v1/applications/{id}/transition`, cập nhật lạc quan và hoàn tác ngay khi API báo lỗi (`409 INVALID_TRANSITION` / `403 FORBIDDEN`), lọc theo tên/email & điểm matching, `STAFF` bị khóa chỉ đọc (`readOnly = true`).
  - Ngăn chi tiết bên phải (`BoardApplicationDrawer.tsx`): tải CV bằng Bearer Blob (`downloadApplicationProcessCvSnapshot`), truyền `detail.canSendOffer`, `ApplicationTimeline` (`showStepper={false}`), bảo vệ phím `Escape`/backdrop khi mở modal con lồng nhau, cho phép đặt lịch (`UT-06`), ghi kết quả vòng (`UT-02`) và gửi Offer (`UT-07`) ngay trên bảng; giữ Production CSS `dist/assets/index-*.css` ở `31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`.

### 1.2. Log SQL Query `O(1)` (`API board chạy 1–2 câu truy vấn`, Rule 13 & Rule 14)

Truy vấn cốt lõi trong `ApplicationRepository#findBoardRowsByJobId(Long jobId, OffsetDateTime now)` thực thi **1 câu SQL native duy nhất** trong ranh giới module `recruitment` (tận dụng `idx_applications_job_status`):

```sql
SELECT a.id AS applicationId,
       a.user_id AS candidateUserId,
       a.status AS status,
       a.created_at AS appliedAt,
       COALESCE(
               (SELECT MIN(sl.start_at)
                FROM interview_rounds ir
                JOIN interview_schedules isch ON isch.round_id = ir.id
                    AND isch.status = 'SCHEDULED'
                JOIN interview_slots sl ON sl.id = isch.slot_id
                WHERE ir.application_id = a.id
                  AND sl.start_at > :now),
               (SELECT MIN(ir2.scheduled_at)
                FROM interview_rounds ir2
                WHERE ir2.application_id = a.id
                  AND ir2.scheduled_at > :now
                  AND ir2.result = 'PENDING')
       ) AS nextInterviewAt
FROM applications a
WHERE a.job_id = :jobId
  AND a.status IN ('SUBMITTED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED')
ORDER BY a.status ASC, a.created_at DESC, a.id DESC
```

Kết quả đo đạc thực tế bằng **Hibernate `Statistics`** trong `RecruitmentBoardIntegrationTest`:

```text
- Board 0 thẻ (rows.isEmpty()): 1 câu jobs + 1 câu board SQL = 2 câu SQL (bỏ qua users & skills).
- Board JD không có job_skills (N = 3 thẻ): <= 5 câu SQL (1 jobs + 1 board native + batch users/roles + 1 job_skills rỗng).
- Board JD có job_skills (N = 1 thẻ vs N = 5 thẻ):
  queryCount(N=1) == queryCount(N=5) == 8 câu SQL hằng số O(1) (0 N+1 query):
  1 jobs + 1 board native + 2 users/roles batch + 2 job_skills/skills + 2 skill_scores/skills.
```

### 1.3. Cách chạy & Dữ liệu mẫu `V68` (Không chứa Mật khẩu)

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

- Tra cứu tài khoản & mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không lưu mật khẩu văn bản thuần trong PR/tài liệu).
- Dữ liệu mẫu `V68__dev_kanban_board_seed.sql` giữ nguyên `7` đơn `V22` (phủ đủ `SUBMITTED`, `SCREENING`, `INTERVIEW`, `OFFER`, `HIRED`, `REJECTED`, `WITHDRAWN`) và `candidate2 = 0`:
  - `hr2` (`hr2@rikkeijobs.test`, công ty `2`): mở `/hr/board` thao tác kéo thả, đặt lịch, chấm vòng, gửi Offer.
  - `staff1` (`staff1@rikkeijobs.test`): mở `/staff/board`, chọn công ty -> JD để xem bảng ở chế độ chỉ đọc.

### 1.4. OpenAPI (`111` Paths / `129` Ops + `4/4` Public Jobs)

- `/api/api-docs` (`dev` profile only, tắt trong `prod`) tăng từ `109` paths / `126` ops lên **`111` paths / `129` operations** (`+4/4` `public-jobs`), bổ sung:
  - `GET /api/v1/jobs/{id}/board` (`HR`, `STAFF`)
  - `GET /api/v1/staff/companies` (`STAFF`, phân trang 1-based)
  - `GET /api/v1/staff/companies/{id}/jobs` (`STAFF`, phân trang 1-based)

---

## Part 2: English Summary, Acceptance Checklist & Evidence

### 2.1. LMS Acceptance Checklist (`UT-04_T023784.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| Drag `SUBMITTED` card to `OFFER` -> card reverts and displays business rule error | **PASS** — `RecruitmentBoardServiceTest`, `RecruitmentBoardIntegrationTest` (`409 INVALID_TRANSITION`), `RecruitmentBoardUT04.test.tsx`, `test_recruitment_board.test.mjs`, Host `/browser` Batch 1 (`eb3be882`: `409` rollback + alert) |
| Valid drag-and-drop + `F5` reload -> card persists in target column | **PASS** — `RecruitmentBoardIntegrationTest` (`SUBMITTED -> SCREENING` persisted on `GET /board`), `RecruitmentBoardUT04.test.tsx` (`{ toStatus, note }`), `test_recruitment_board.test.mjs`, Host `/browser` Batch 1 (`eb3be882`: `200` + reload/re-login persistence) |
| Schedule interview, record round result, and send offer directly from right-side drawer | **PASS** — `BoardApplicationDrawer.tsx` (Bearer Blob CV `cv-snapshot` `200`, `detail.canSendOffer`, `ProposeSlotsModal` `Escape` restores focus in Drawer, `UpdateRoundModal`, `SendOfferModal`), `RecruitmentBoardUT04.test.tsx`, Host `/browser` Batch 1 (`eb3be882`) |
| Board API runs 1–2 core queries (SQL log in PR, no N+1) | **PASS** — `V67` `idx_applications_job_status`, `1` intra-module native SQL query `findBoardRowsByJobId` (Rule 14) + O(1) batch enrichment verified by Hibernate `Statistics` (`N=1 == N=5`, `<= 5` no-skills, `8` with-skills) in `RecruitmentBoardIntegrationTest`; SQL & counts logged in Section 1.2 |
| `STAFF` cannot drag/drop or mutate | **PASS** — `RecruitmentBoardController` (`readOnly = true` for `STAFF`), `POST /transition` -> `403 FORBIDDEN` in `RecruitmentBoardIntegrationTest`, `RecruitmentBoardUT04.test.tsx`, `test_recruitment_board.test.mjs`, Host `/browser` Batch 2 (`b28de390`: `0` `[draggable="true"]`, `0` mutation buttons) |
| PR to `develop` includes run guide, sample data, updated OpenAPI, screenshots / `/browser` | **PASS** — Run guide (`docs/ut04/README.md`), `V68` sample data (zero passwords), OpenAPI `111/129` + `4/4` (`OpenApiCoverageIntegrationTest`, `test_openapi_docs.test.mjs`, Swagger UI Batch 3 `e6181fa2`), version drift `35/35` (`@dnd-kit/core: 6.3.1`), Final Gate 1 (`26/26`), Final Gate 2 (`0 defects`), **`HOST-VERIFIED PASS (3 Batches: eb3be882, b28de390, e6181fa2)`** |

### 2.2. Verification Summary & Host `/browser` Evidence

- **Backend M1 + Final Gate 1**: **PASS** (`157` `*Test.java` classes, **`1,907/1,907` Surefire tests PASS**, `17:38 min`, Spotless `742` clean, `-Xlint:all -Werror` `582` main + `160` test `0` warnings, SpotBugs `0/0`, SQLFluff `0` on `V67`, Hibernate Statistics `O(1)` `N=1 == N=5` / `<= 5` no-skills / `8` with-skills, Real `redhat.java` JDT.LS `1.59.0` `14/0/0` & `vmware.vscode-spring-boot` `2.5.0` `14/0/0`, OpenAPI `111` paths / `129` ops + `4/4` `public-jobs`).
- **Frontend M2 + Final Gate 1**: **PASS** (`84/84` Vitest files, **`1,030/1,030` tests x3 `0 act()`**, `@dnd-kit/core` `6.3.1`, CSS `dist/assets/index-*.css` **`31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`**, Entry JS `dist/assets/index-*.js` **`90,722 B` Node / `90,571 B` GNU `<= 105,000 B`**, `compute-contrast.mjs` **`149/149`**, ESLint `0` / `tsc 0` / Prettier `0`).
- **Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1, `:00`)**: **PASS** (**`43/43` suites, `436` cases, `3,901` assertions, `77.33s`**; `test_recruitment_board.test.mjs` `TC-T1-UT04-01..06` `6/6` `103` asserts; `test_openapi_docs.test.mjs` `6/6` `205` asserts `111`/`129` + `4/4`; `test_company_features.test.mjs` `27/27`; `test_company_scenarios.test.mjs` `6/6`; `mock/data.json` clean).
- **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2**: **PASS** (`.\check.ps1` `26/26 PASS`, `./check.sh` `26/26 PASS`; Reviewer `5318696a` & Challenger `9884c0c6` `0 defects`).
- **M3-Docs**: **PASS** (`check-version-drift.mjs` `35/35`, `sync-agent-config.mjs --check` `175/175`, `validate-agent-config.mjs` `10/10`, `check-gate-sync.mjs`, `markdownlint-cli2` `0` errors, `cspell` `0` errors, `git diff --check` `0`).
- **Host `/browser` Verification**: **`HOST-VERIFIED PASS (3 Batches: eb3be882, b28de390, e6181fa2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`):
  - **Batch 1 (`eb3be882`)**: Unauth `/hr/board` & `/staff/board` -> `/login`; `hr2` `/hr/board` Direction A (`131` `.rj-*`, `0` emojis, 6 columns); search & match-score filter; rapid `JD 2 -> 8 -> 2` switch; drag `SUBMITTED -> OFFER` `409` rollback + alert; drag `SUBMITTED -> SCREENING` `200` + reload/re-login persistence; `BoardApplicationDrawer` + `cv-snapshot` PDF `200`; `ProposeSlotsModal` `Escape` closed only child modal and kept `focusInsideDrawer=true`; UT-02/UT-06/UT-07 actions verified in Drawer.
  - **Batch 2 (`b28de390`)**: `staff1` `/staff/board` Company 1/JD 1 (`app #3` `INTERVIEW` with `nextInterviewAt`) -> Company 2/JD 2 (`app #1` consistent); strict read-only (`0` `[draggable="true"]`, `0` mutation buttons, `Escape` closes Drawer); `6/6` Staff responsive `0` overflow/`0` overlap; `hr2` `/hr/board` **`16/16` matrix** (`320..1920` + `640x450` at `200%` zoom, Light/Dark: `0` overflow, `0` overlap) + `4/4` Mobile Drawer `0` overflow/`0` overlap.
  - **Batch 3 (`e6181fa2`)**: Cross-role regressions (`hr2` `/hr/applications/1`, `/hr/interviews`; `staff1` `/staff/applications/3`; `candidate1` `/candidate/offers`, `/candidate/skills`) `0` overlap/`0` errors; Swagger UI `/api/docs` exposed all 3 UT-04 endpoints (`/api/api-docs` = `111` paths / `129` ops, `/api/api-docs/public-jobs` = `4/4`).
