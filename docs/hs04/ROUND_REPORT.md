# Báo cáo Tổng kết Round HS-04 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: Round HS-04 — CV của tôi: dựng CV từ hồ sơ theo mẫu Rikkei, xuất PDF có mã QR (`T022FD8`, PR `#36`)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/T022FD8-cv-builder-pdf-qr` (`HEAD = a7245fe`), đang merge uncommitted với `origin/develop` (`MERGE_HEAD = d333f0c`).
  - Toàn bộ thay đổi giải quyết xung đột `UU`, đổi số migration `V37/V38 -> V51/V52`, gia cố đồng thời/bảo mật/IDE/LSP, chuẩn hóa Frontend Direction A, E2E `test_cv_builder.test.mjs`, và đồng bộ tài liệu giữ **uncommitted** trên đĩa để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**: **ALL PASS** — Backend `1,668` tests (`133` classes) PASS (đã sửa `DEFECT #1` `UpdateProfileRequest.publicProfile` `boolean -> Boolean` trên Jackson 3), Spotless `591` files clean, SpotBugs `0`, SQLFluff `0`, Real LSP `0` errors/warnings, Frontend `936` tests (`75` files) PASS, CSS `31,673 B` gzip (`<= 31,744 B`), JS `90,013 B` gzip (`<= 105 kB`), `149/149` contrast, Fresh Docker E2E `:00` `35` suites / `384` cases / `2,892` assertions (`17,285` lines) trong `52.38s` (`< 55s`) ALL PASS, và Antigravity Built-in `/browser` **PASS (HOST-VERIFIED)** (`0` console/page errors, `0` HTTP `429`/`>=500`/`400`, Light & Dark `1280x900` & `375x900` sạch).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/hs04/PHASE0_ACK.md`)

- Trước khi sửa bất kỳ tệp nào, toàn bộ văn bản chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `SPEC.md`, `HS-04_T022FD8.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), trọn bộ 16 rules (`.claude/rules/01..16`) và các skills áp dụng đã được đọc và lập bảng ràng buộc + phương án kiểm chứng độc lập tại `docs/hs04/PHASE0_ACK.md`.
- Nhật ký `Re-read:` đã được nối đầy đủ trước từng Change Group tại mục 4 của `docs/hs04/PHASE0_ACK.md`:
  - `M1`: Giải quyết xung đột `UU`, đổi số `V37/V38 -> V51/V52`, cập nhật migration/OpenAPI tests, gia cố khóa đồng thời/query/PDF/`Clock`/IDE/LSP.
  - `M2`: Hợp nhất CSS vào `main.tsx`, chuẩn hóa Direction A, ngân sách CSS/JS, sửa lỗi `toggleItem` (`itemIds=[]`), `inFlightRef`, `updateCv`, `.rj-dialog`, `a11y`, Prettier và Vitest.
  - `M3-E2E`: Xử lý `UU` trong `e2e/tier1-features/test_openapi_docs.test.mjs`, tạo `e2e/tier1-features/test_cv_builder.test.mjs`, đăng ký `e2e/run-all.mjs`, cập nhật `e2e/README.md`, chạy Docker E2E toàn phần.
  - `M3-Docs`: Cập nhật `docs/01-architecture-overview.md`, `agent-config/rules/10-testing-strategy.md` (+ mirrors), `docs/hs04/README.md`, `docs/hs04/VERIFICATION.md`, `docs/hs04/PR_DESCRIPTION.md`, `docs/hs04/ROUND_REPORT.md` và `cspell.json`.
  - `M3-Docs-Sync936`: Đồng bộ số liệu sau `M2-GATE2-FIX` (`936` FE tests, CSS `31,673 B` gzip, `MyCvsPage.test.tsx` `13` tests, ghi nhận 4 điểm sửa Gate 2).
  - `M3-Docs-Defect1`: Cập nhật số liệu sau sửa `DEFECT #1` (`1668` BE tests, `2892` E2E assertions / `17285` lines, `test_cv_builder.test.mjs` `5` cases / `98` asserts / `636` lines).
  - `M3-Docs-FinalBrowser`: Cập nhật `CvControllerIntegrationTest` (`12` tests), bổ sung `CandidateProfileHs02Test` (`13` tests), và hoàn thiện kết quả `/browser` **PASS (HOST-VERIFIED)** sau Batch 1 + Batch 2 + Targeted Re-test `DEFECT #1`.

---

## 2. Tác động từ `origin/develop` (`d333f0c`) & Ranh giới Tương thích (`UT-01`, `HS-05`, `DG-02`)

| Hạng mục / PR nguồn | Giao cắt & Rủi ro đã xử lý | Kết luận |
|---|---|---|
| **`origin/develop` (`d333f0c`: `DG-02` + `HS-05` + Spring Boot `4.2.0` / Flyway `12.11.0`)** | `develop` đã có `V47/V48` (`DG-02`) và `V49/V50` (`HS-05`), bổ sung `spring-boot-configuration-processor`, bỏ `@Repository` trên JPA interfaces, và nâng tổng OpenAPI lên `77` paths / `88` operations + `3/3` `public-jobs`. Gây `7` tệp xung đột `UU` và lệch đếm migration trên `5` lớp test migration khác. | Đã giải quyết toàn bộ `7` tệp `UU` (`pom.xml`, `AiGovernanceIntegrationTest`, `DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `SecurityHardeningIntegrationTest`, `test_openapi_docs.test.mjs`) và cập nhật đếm migration lên `19` prod / `34` dev. |
| **`UT-01` (`CvPort` placeholder trong `recruitment`)** | `RecruitmentCvPortConfig` đăng ký `@ConditionalOnMissingBean(CvPort.class)` trả `503 CV_SERVICE_UNAVAILABLE`; `test_applications.test.mjs` kiểm chứng `TC-T1-UT01-11` (`503`) và `TC-T1-UT01-13` (`403` trên `/api/v1/me/cvs`), còn `TC-T1-UT01-15` đang skip chờ Giai đoạn 2. | Giữ nguyên tuyệt đối ranh giới: HS-04 **không** triển khai `CvPort`, không sửa `recruitment/*` hay `test_applications.test.mjs`. |
| **`HS-05` (`Two-Key Door` & `CandidatePublicService`)** | Trang công khai QR `/api/v1/public/profiles/{publicToken}` phải dùng chung điều kiện `is_public = true AND visibility = 'PUBLIC'` qua `CandidateProfile#isVisibleToRecruiters()`. `ProfileVisibilityIntegrationTest` nâng cấp từ mốc `develop` đòi hỏi `target("49")`/`target("50")`. | Giữ nguyên ngữ nghĩa Hai Chìa Khóa trên `PublicProfileService` (`0` PII, `0` kỹ năng tự khai) và đặt `.target("49")` / `.target("50")` cho test nâng cấp `HS-05`. |

---

## 3. Thực nghiệm Flyway: Lý do Dời `V37/V38 -> V51/V52`

1. **Nguyên nhân gốc**: Nhánh `origin/develop` (`d333f0c`) đã áp dụng `V1..V34`, `V47`, `V48` (`DG-02`) và `V49`, `V50` (`HS-05`), trong khi cấu hình Flyway sản xuất khóa cứng `flyway.out-of-order = false`. Nếu giữ nguyên `V37__candidate_cv_hs04.sql` và `V38__dev_candidate_cv_seed.sql` của PR `#36`, khi nâng cấp từ `develop` có sẵn `V47..V50`, Flyway sẽ từ chối chạy các phiên bản nhỏ hơn `50` và ném `FlywayValidateException`.
2. **Giải pháp tuân thủ R0 / Rule 06**: Không chỉnh sửa bất kỳ migration nào đã tồn tại trên `develop` (`V1..V34`, `V47..V50`). Dời các tệp migration mới của PR `#36` sang **`V51__candidate_cv_hs04.sql`** (`prod`, tổng **`19`**) và **`V52__dev_candidate_cv_seed.sql`** (`dev`, tổng **`34`**).
3. **Bằng chứng thực nghiệm (`CvMigrationIntegrationTest`, `5/5` PASS)**:
   - DB sạch `prod`: chạy đủ **`19`** migrations kết thúc tại `V51`, bảng `cvs` và `cv_sections` rỗng, không chạy `V52`.
   - DB sạch `dev`: chạy đủ **`34`** migrations kết thúc tại `V52`, nạp `3` CV mẫu (`18` `cv_sections`), `setval` đẩy `cvs_id_seq` và `cv_sections_id_seq` lên đúng ngưỡng kế tiếp.
   - Nâng cấp tuần tự `outOfOrder = false` từ mốc `origin/develop` (`target("49")` prod -> `51` chạy `1` migration; `target("50")` dev -> `52` chạy `2` migrations) hoàn toàn sạch.
   - Chạy lại SQL trực tiếp idempotent nhờ guard `WHERE NOT EXISTS` theo từng `public_token` và xác nhận `cvs` có `0` khóa ngoại liên module tới `users`.

---

## 4. Bảng Kiểm kê Frontend Direction A (`M2`)

| Tiêu chí kiểm tra | Tệp / Phạm vi kiểm tra | Bằng chứng đo đạc thực tế | Trạng thái |
|---|---|---|---|
| **Hợp nhất CSS vào `main.tsx`** | `frontend/src/main.tsx`, `MyCvsPage.tsx`, `PublicProfilePage.tsx` | Đã chuyển import `cv.css` và `publicProfile.css` vào `main.tsx` (Rule 08); không còn CSS import lẻ trong trang. | **PASS** |
| **Token `--rj-*` & Màu thô** | `cv.css`, `publicProfile.css`, `MyCvsPage.tsx`, `PublicProfilePage.tsx` | Dùng `15` token `--rj-*` đối chiếu với `design-tokens.css`: **`0` missing tokens**, **`0` màu thô** (`#hex`/`rgb`/`hsl`). | **PASS** |
| **Chặn hộp thoại gốc trình duyệt** | `MyCvsPage.tsx`, `PublicProfilePage.tsx` | **`0` `window.confirm`**, **`0` `window.alert`**; xác nhận xóa dùng `.rj-dialog` portal (`DeleteCvDialog`) kèm `useScrollLock`, `handleDialogTabTrap`, `Escape`, và `restoreDialogFocus`. | **PASS** |
| **Tái sử dụng shared primitives** | `MyCvsPage.tsx`, `PublicProfilePage.tsx`, `cv.css`, `publicProfile.css` | Dùng `PageHeader`, `SectionTitle`, `ListSkeleton`, `ErrorState`, `EmptyState`, `BrandMark`, `.rj-btn-*`, `.rj-surface-card`, `.rj-alert*`, `.rj-badge*`, `.rj-form-group`, `.rj-input`, `.rj-split-console`. | **PASS** |
| **Ngưỡng chữ `>= 12px` & Touch target** | `cv.css` | Thay các cỡ chữ dưới 12px bằng token sàn `var(--rj-text-code)` (`0.875rem` cho `.hs04-item`/`.hs04-sheet-position`), `var(--rj-radius-full)`; `.hs04-icon-btn` và `.hs04-link` đạt `2.75rem` (`44px`) dưới `@media (max-width: 1023px), (pointer: coarse)`. | **PASS** |
| **Icon gốc & Đồng bộ tương tác** | `MyCvsPage.tsx` | Thay icon xoay CSS bằng `<Icon name="arrow-up" />` / `<Icon name="arrow-down" />`; khóa `inFlightRef`; `AbortController`; sửa `toggleItem` (`included = false` khi bỏ mục cuối); form `<form onSubmit>` + inline rename `updateCv`; fallback `"Ứng viên"` ở `PublicProfilePage`. | **PASS** |
| **Ngân sách Build & Tương phản** | `npm run build`, `scripts/compute-contrast.mjs` | CSS `gzip -9` = **`31,673 B`** (`<= 31,744 B`); Entry JS `gzip -9` = **`90,013 B`** (`<= 105 kB`); tương phản **`149/149` PASS**. | **PASS** |

---

## 5. Tổng hợp Khắc phục M1 / M2 / M3

| Nhóm | Tệp trọng tâm | Nội dung khắc phục & Kiểm chứng |
|---|---|---|
| **M1 (Backend, DB, Concurrency, LSP & `DEFECT #1`)** | `backend/pom.xml`, `V51__candidate_cv_hs04.sql`, `V52__dev_candidate_cv_seed.sql`, `CandidateCvLockService.java`, `CvRepository.java`, `CvService.java`, `CvContentAssembler.java`, `CvPdfRenderer.java`, `PublicProfileService.java`, `PublicProfileController.java`, `UpdateProfileRequest.java`, `candidate/package-info.java`, các migration/security/AI tests | Xử lý `6` `UU` BE/pom + cập nhật `5` migration test (`19` prod / `34` dev); khóa advisory `CandidateCvLockService` + test đa luồng 6 request (`CountDownLatch`); gỡ `@Repository` trên `CvRepository`; thêm projection `findUserIdByPublicToken`; tái sử dụng `CandidateProfile`; tiêm `Clock`; phân biệt `[Đã xác thực]` vs `[Tự khai]` và fallback `"Ứng viên"` trong PDF; thêm `@ApiResponse(429)`; dynamic user IDs trong `CvControllerIntegrationTest` (`12` tests); sửa **`DEFECT #1`** (`UpdateProfileRequest.publicProfile` `boolean -> Boolean` để Jackson 3 nhận payload `PUT /api/v1/profiles/me` bỏ trường deprecated) + regression test (`CandidateProfileHs02Test`: `13` tests); `1,668` tests (`133` classes), `0` lỗi JDT.LS + SpringBoot.LS. |
| **M2 (Frontend UI, Budget, A11y & Gate 2)** | `frontend/src/main.tsx`, `cv.css`, `publicProfile.css`, `MyCvsPage.tsx`, `PublicProfilePage.tsx`, `MyCvsPage.test.tsx`, `PublicProfilePage.test.tsx` | Hợp nhất CSS vào `main.tsx` (`31,673 B` gzip); sửa `itemIds=[]` khi bỏ chọn mục cuối; hiển thị cả `"Đã xác thực"` & `"Tự khai"` ở Preview; `.rj-dialog` xóa CV; `inFlightRef` + `AbortController`; inline rename (`PUT /api/v1/cvs/{id}`); khôi phục chọn CV khi `"Thử lại"`; reset form khi `"Huỷ"`; xử lý 4 điểm Gate 2 (`cv.css` `1.75rem`, `MyCvsPage.tsx` `catalogState`, `isItemChecked`, `.trim()`) + 2 regression tests; `936/936` Vitest (`75` files, `MyCvsPage.test.tsx` `13` tests, x3 + default). |
| **M3-E2E (OpenAPI & Suite Tier-1)** | `e2e/tier1-features/test_openapi_docs.test.mjs`, `e2e/tier1-features/test_cv_builder.test.mjs`, `e2e/run-all.mjs`, `e2e/README.md` | Hợp nhất `DG-02` + `HS-04` trong `test_openapi_docs.test.mjs` (`83` paths / `97` ops + `4/4` `public-jobs`, giữ kiểm tra vắng `/api/v1/me/cvs` của `UT-01`); thêm `test_cv_builder.test.mjs` (`5` cases, `98` asserts, `636` lines: `TC-T1-HS04-01..05` gồm regression `DEFECT #1`) dùng `loginUser` và dọn sạch dữ liệu mẫu trong `after()`; toàn bộ **`35` suites / `384` cases / `2,892` assertions (`17,285` lines) chạy `52.38s` ALL PASS**. |
| **M3-Docs (Kiến trúc, Rule 10 & HS-04 Docs)** | `docs/01-architecture-overview.md`, `agent-config/rules/10-testing-strategy.md` (+ mirrors `.claude/`/`.gemini/`), `docs/hs04/{PHASE0_ACK,README,VERIFICATION,PR_DESCRIPTION,ROUND_REPORT}.md`, `cspell.json` | Cập nhật kiến trúc song ngữ (`cvs`/`cv_sections`, OpenAPI `83/97` + `4/4`, ranh giới `UT-01`); cập nhật Rule 10 (`1668` BE / `936` FE / `35` E2E / `2892` asserts / `19` prod / `34` dev) và sync mirrors (`175/175`); loại bỏ hoàn toàn mật khẩu văn bản thuần khỏi tài liệu HS-04; chuẩn hóa Markdownlint & CSpell. |

---

## 6. Bảng Kết quả Kiểm chứng Tổng thể & Trạng thái `/browser`

| Cổng / Công cụ | Kết quả thực tế | Số liệu / Bằng chứng |
|---|---|---|
| **Backend (`mvnw clean test`, Spotless, SpotBugs, SQLFluff, LSP)** | **PASS** | **`1,668` tests (`133` classes)** `0` failures/errors/skipped; Spotless `591` files clean; SpotBugs `0` bugs; SQLFluff `0` errors; JDT.LS + SpringBoot.LS `0` errors / `0` warnings |
| **OpenAPI Contract** | **PASS** | `/api/api-docs`: **`83` paths / `97` operations**; `/api/api-docs/public-jobs`: **`4` paths / `4` operations** |
| **Frontend (`Vitest`, `lint`, `typecheck`, `Prettier`, `build`, `contrast`)** | **PASS** | **`936` tests (`75` files)** PASS (Vitest x3 + default); Prettier/ESLint/TS `0` errors; CSS `31,673 B` gzip (`<= 31,744 B`); JS `90,013 B` gzip (`<= 105 kB`); `compute-contrast.mjs` **`149/149` PASS** |
| **Fresh Docker Stack E2E (`:00`)** | **PASS** | **`35` suites, `384` cases, `2,892` assertions (`17,285` lines)** trong **`52.38s`** (`< 55s`) ALL PASS (`test_cv_builder.test.mjs`: `5` cases, `98` asserts, `636` lines) |
| **Sync & Doc Linters** | **PASS** | `sync-agent-config.mjs` (`175/175`), `validate-agent-config.mjs` (`10/10`), `check-gate-sync.mjs` (`29` defs), `check-version-drift.mjs` (`34/34`), `markdownlint-cli2` (`0` errors), `cspell` (`0` issues) |
| **Built-in `/browser` Verification** | **PASS (HOST-VERIFIED)** | Batch 1 + Batch 2 + Targeted Re-test `DEFECT #1`: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**, **`0` HTTP `400`**; `PUT /api/v1/profiles/me` -> **`200`**, Xem trước CV tại `/candidate/cvs` hiển thị tiêu đề mới ngay lập tức, `GET /api/v1/cvs/1/pdf` -> **`200`** `application/pdf` (`38,912 B -> 39,320 B`), `.rj-dialog` + `/p/{publicToken}` (`PUBLIC` & `PRIVATE`) sạch, Light & Dark trên `1280x900` & `375x900` PASS. |
