# Báo cáo Tổng kết Round TT-02 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: `` `[11/11]` `` PR `#39` — Round `TT-02` (`T023A49`: Doanh nghiệp đặt nhu cầu thực tập, ghép ứng viên vào đợt IOC)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/t023a49-thuc-tap-ioc` (`a296b08`) đang hợp nhất với `origin/develop` (`f6ef1a6`), toàn bộ thay đổi giữ **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**:
  - Backend (`M1` + Final Gate 1): **PASS** (`160` lớp `*Test.java`, `1,939/1,939` Surefire tests trong `18m27s`, Spotless `760/760`, `-Xlint:all -Werror` `597` main + `163` test `0` warnings, SpotBugs `0/0`, SQLFluff `0` trên `V69`, Hibernate Statistics `O(1)` `<= 5` câu cho `/staff/internship-demands` và `<= 6` câu cho `/companies/me/interns` trên `>= 22` thực tập sinh, Real `redhat.java` JDT.LS `1.59.0` `0/0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` trên `26` tệp Java `TT-02`, `0` rác Eclipse, OpenAPI `115` paths / `133` ops + `4/4` `public-jobs`).
  - Frontend Direction A (`M2` + Final Gate 1): **PASS** (`86/86` tệp Vitest, `1,047/1,047` tests x3 `0 act()`, `31.35s / 30.65s / 30.31s`, xóa `internshipPlacement.css`, Production CSS `dist/assets/index-*.css` `208,509 B` raw / `31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `307,315 B` raw / `90,913 B` Node / `90,746 B` GNU `<= 105,000 B`, `compute-contrast.mjs` `149/149`, ESLint/tsc/Prettier `0`).
  - Docs & Config Sync (`M3-Docs`): **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` đều exit `0`).
  - Final Gate 1 (`.\check.ps1`, `./check.sh`, Docker E2E `44/44`): **PASS** (`.\check.ps1` `26/26 PASS` `27m34s`; `./check.sh` `26/26 PASS` `27m25s`; Docker E2E `:00` **`44/44` suites, `443` cases, `4,016` assertions, `24,263` lines, `75.54s`**).
  - Final Gate 2 (`Reviewer` `2e275196`, `Challenger` `389f4d78`): **PASS (`0 defects`)**.
  - Built-in `/browser` Verification (`2` batches: `ed0811e0`, `d836d0b1`): **`HOST-VERIFIED PASS`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/tt02/PHASE0_ACK.md`)

- Toàn bộ tài liệu đặc tả (`TT-02_T023A49.md`, `SPEC.md`), tệp mẫu chuẩn (`docs/ut04/*`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`) và `16` quy tắc `.claude/rules/` đã được đọc đầy đủ trước khi triển khai.
- Nhật ký `Re-read:` được ghi nhận tại `docs/tt02/PHASE0_ACK.md` trước nhóm thay đổi `M3-Docs` và `M3-Docs-BrowserPass`.

---

## 2. Xử lý Xung đột Hợp nhất (`a296b08` vs `origin/develop` `f6ef1a6`) & Khắc phục Kiến trúc

| Hạng mục / Xung đột | Giải pháp Triệt để Đã Triển khai | Kiểm chứng |
|---|---|---|
| **1. Khôi phục `DG-03` Direction A (`BadgeStrip.tsx`, `SkillProfilePage.tsx`)** | Lấy `100%` phiên bản `origin/develop` (portal `.rj-dialog`, `<Icon>`, `normalizedCompetency`, `ListSkeleton`, `ErrorState`, `EmptyState`), loại bỏ `.sp-*` lỗi thời. | Vitest + CSS budget PASS |
| **2. Flyway `V69` / `V70` & Bảo toàn Baseline Dev** | Xóa `V33`/`V34` trùng số; tạo `V69__internship_placements.sql` (`28` prod) và `V70__dev_internship_placement_seed.sql` (`52` dev: `job 13, 14` ở `company_id = 1`, `application 8, 9` ở `candidate3`, `placement 1`), giữ nguyên `candidate1 = 7`, `candidate2 = 0`, `application_cv_snapshots = 7`, `internships = 1`, `internship_tasks = 0`, `users = 9`, `hr1` `must_change_password = TRUE`, `hr2` `[2, 8, 12]`. | SQLFluff `0` + `InternshipPlacementMigrationIntegrationTest` PASS |
| **3. Rule 14 Modular Monolith (`JobRepository`, `ApplicationRepository`, `JobQueryService`, `RecruitmentPublicService`)** | Xóa truy vấn JPQL chéo module `countHiredApplicationsWaitingPlacement` khỏi `ApplicationRepository`; giữ `findBoardRowsByJobId` (`UT-04`) và `PublicJobService`; bổ sung `InternshipJobSummaryDto` và `HiredApplicationDto` qua `JobQueryService` và `RecruitmentPublicService`. | `mvnw test` (`1,939/1,939`) PASS |
| **4. Rule 13 Giao dịch PM Ngoài TX & Khóa `applicationId` (`InternshipPlacementTxService`)** | `createPlacement` chạy `@Transactional(propagation = Propagation.NOT_SUPPORTED)`, dùng khóa sọc `ReentrantLock[256]` theo `applicationId`, gọi `ExternalApiClient#postPmBatchMember` (`0` retry, `401 -> 503`) ngoài DB TX và chỉ gọi `commitPlacement` khi PM thành công (`0` bản ghi lưu nếu PM lỗi). | `InternshipPlacementServiceTest` + `InternshipPlacementControllerIntegrationTest` PASS |
| **5. `RoutePolicyRegistry` & OpenAPI `115/133` + `4/4`** | Hợp nhất `UT-04` `/api/v1/jobs/{id}/board`, đặt `GET /api/v1/companies/me/interns` (`HR`) ngay trước `/api/v1/companies/{id}`, thêm 3 endpoint `STAFF` (`GET /staff/internship-demands`, `POST /staff/internship-placements`, `POST /staff/internship-placements/{id}/cancel`). | `OpenApiCoverageIntegrationTest` (`115/133` + `4/4`) PASS |
| **6. Direction A Frontend (`38` routes) & Ngân sách CSS (`31,738 B`)** | Hợp nhất `App.tsx`, `routePolicies.ts` (`38` routes), `roleUtils.test.ts`, `SharedAppLayout.test.tsx`; xóa `internshipPlacement.css`, export qua `features/internship/index.ts`; tái thiết kế 2 trang hoàn toàn bằng `.rj-*`, `<Select />`, `.rj-dialog` (`dialogFocusUtils` + `useScrollLock`), nạp đủ trang `HIRED` (`size: 100`). | Vitest `86/86` (`1,047/1,047` x3 `0 act()`), CSS `31,738 B` / `31,601 B`, Contrast `149/149` PASS |

---

## 3. Bảng Tổng hợp Trạng thái Kiểm chứng

| Cổng / Công cụ | Trạng thái | Bằng chứng / Ghi chú |
|---|---|---|
| **Backend M1 + Final Gate 1 (`mvnw`, Spotless, SpotBugs, SQLFluff, Hibernate Stats, Real LSP)** | **PASS** | `160` lớp `*Test.java`, **`1,939/1,939` Surefire tests PASS** (`18m27s`); Spotless `760/760`; `-Xlint:all -Werror` `597` main + `163` test `0` warnings; SpotBugs `0/0`; SQLFluff `0` lỗi trên `V69`; Hibernate `Statistics` `O(1)` (`<= 5` câu cho demands, `<= 6` câu trên `>= 22` interns); Real **JDT.LS `1.59.0` `0/0`** & **SpringBoot.LS `2.5.0` `0/0`** trên `26` tệp Java `TT-02` (`0` rác Eclipse); OpenAPI **`115` paths / `133` ops + `4/4` `public-jobs`** |
| **Frontend Direction A M2 + Final Gate 1 (`Vitest x3`, `CSS`, `Entry JS`, `contrast`)** | **PASS** | `86/86` tệp / **`1,047/1,047` tests x3 PASS (`0 act()`, `31.35s / 30.65s / 30.31s`)**; xóa `internshipPlacement.css`; CSS `dist/assets/index-*.css` (`208,509 B` raw) **`31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`**; Entry JS `dist/assets/index-*.js` (`307,315 B` raw) **`90,913 B` Node / `90,746 B` GNU `<= 105,000 B`**; `compute-contrast.mjs` **`149/149`**; ESLint `0` / `tsc 0` / Prettier `0` |
| **Docs & Config Sync (`M3-Docs`)** | **PASS** | `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` đều exit `0` |
| **Fresh Docker E2E (`M3-E2E` + Final Gate 1, `:00`)** | **PASS** | **`44/44` suites PASS, `443` cases, `4,016` assertions, `24,263` lines (`75.54s`)**; gồm `test_internship_placements.test.mjs` (`TC-T1-TT02-01..07`, `7/7`, `108` asserts, `5,698ms`), `test_openapi_docs.test.mjs` (`6/6`, `212` asserts, `824ms`, `115/133` + `4/4`), `mock/data.json` sạch |
| **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2 (`5bc27a31`)** | **PASS** | `.\check.ps1`: **`26/26 PASS` (`27m34s`)**; `./check.sh`: **`26/26 PASS` (`27m25s`)**; Reviewer (`2e275196`) & Challenger (`389f4d78`): **`0 defects`** |
| **Built-in `/browser` Verification (`2` Batches: `ed0811e0`, `d836d0b1`)** | **`HOST-VERIFIED PASS`** | **`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`**; Batch 1 (`ed0811e0`): unauth `/staff/internship-placements` & `/hr/interns` -> `/login`, `staff1` Direction A (`1` `<main>`, `0` emoji, tiếng Việt đầy đủ), `job 14`/`job 13` & bấm lại `job 13` giữ danh sách, `IOC-NONEXISTENT-999 -> 404` `.rj-alert-danger` nội tuyến không ẩn form, `IOC-JB-2026-12 -> 201` `.rj-alert-success` bền vững sau reload/re-login, `.rj-dialog` `Escape` trả focus `"Hủy ghép"`, xác nhận hủy `200` + focus `.rj-alert-success`, `hr2` `/hr/interns` `200 []` `<EmptyState>` (`0` rò rỉ Company 1), `hr1` -> `/change-password`; Batch 2 (`d836d0b1`): `staff1` & `hr2` **`16/16` ma trận responsive/non-overlap** (`320..1920` + `640x450` zoom `200%`, Light/Dark: `0` tràn/`0` chồng lấn) + `4/4` Mobile Cancel Dialog (`320`/`375`, `withinVp=true`, `Escape`), hồi quy đa vai trò (`staff1` `/staff/board`, `/staff/profile-reviews`; `hr2` `/hr/board`, `/hr/applications/1`, `/hr/interviews`; `candidate1` `/candidate/skills` + `BadgeStrip`, `/candidate/offers`, `/candidate/learning`), Swagger UI `/api/docs` đủ 4 endpoint `TT-02` (`115/133` + `4/4`) |
