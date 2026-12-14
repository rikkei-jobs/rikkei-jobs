# Báo cáo Tổng kết Round HS-06 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: Round HS-06 — Giao diện cán bộ duyệt hồ sơ (`T022EFA`, PR `#41`)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/T022EFA-staff-profile-review`, đang hợp nhất uncommitted trên nền `origin/develop` (`ef5729d`), đã tách sạch toàn bộ dấu vết `DT-02` (`a220ecf`, PR `#40`) và bản sao cũ `HS-05`.
  - Toàn bộ thay đổi giải quyết `38` xung đột `UU`, đánh số Flyway `V43/V44 -> V53/V54`, gia cố backend/bảo mật/đồng thời, chuẩn hóa Frontend Direction A (`+0 B` CSS), E2E `test_staff_profile_review.test.mjs`, và đồng bộ tài liệu giữ **uncommitted** trên đĩa để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**: **ALL PASS** — Backend `1,682` tests (`135` classes / `138` test files) PASS, Spotless `600` files clean, SpotBugs `0`, SQLFluff `0`, Real LSP `0` errors / `0` warnings, OpenAPI `85` paths / `99` operations + `4/4` `public-jobs`, Frontend `947` tests (`76` files, `StaffProfileReviewPage.test.tsx` `11/11`) PASS, CSS `31,673 B` gzip (`<= 31,744 B`, `+0 B`), JS `90,118 B` gzip (`<= 105 kB`), `149/149` contrast, đo header `:3000` ở `320x900` & `375x900` `0` chồng lấn (`header.bottom = 57 <= h1.top = 73` / `119`, `scrollWidth === innerWidth`), Fresh Docker E2E `:00` `36` suites / `389` cases / `3,016` assertions (`17,963` lines) trong `52.70s` (`< 55s`) ALL PASS, Doc/Config gates PASS, và Antigravity Built-in `/browser` **PASS (HOST-VERIFIED, 3 BATCHES)**.

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/hs06/PHASE0_ACK.md`)

- Trước khi sửa bất kỳ tệp nào, toàn bộ văn bản chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `SPEC.md`, `HS-06_T022EFA.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), các quy tắc `.claude/rules/` và các skills áp dụng đã được đọc và lập bảng ràng buộc + phương án kiểm chứng độc lập tại `docs/hs06/PHASE0_ACK.md`.
- Nhật ký `Re-read:` đã được nối đầy đủ trước từng Change Group tại mục 4 của `docs/hs06/PHASE0_ACK.md`:
  - `M1`: Tách sạch `DT-02` và bản sao cũ `HS-05` phía backend, đổi số `V43/V44 -> V53/V54`, giải quyết toàn bộ `UU` backend, gia cố bảo mật/đồng thời/LSP (`0` diagnostics).
  - `M2`: Tách sạch `DT-02` frontend, xoá `profile.css` & `staffProfileReview.css` (`286` dòng `.spr-*`), tái thiết kế `StaffProfileReviewPage.tsx` bằng 100% `.rj-*` primitives (`+0 B` CSS), sửa `selectedId`/pagination/`inFlightRef`/dialog focus trap, mở rộng `StaffProfileReviewPage.test.tsx`.
  - `M3-E2E`: Xoá `test_learning_enrollment.test.mjs`, khôi phục `test_rbac_matrix_boundaries.test.mjs`, giải quyết `test_openapi_docs.test.mjs` (`85/99` + `4/4`) và `e2e/README.md`, cập nhật `test_profile_visibility.test.mjs:427`, tạo `test_staff_profile_review.test.mjs` (`5` cases, `113` asserts, hoàn nguyên seed trong `after()`), chạy Docker E2E `:00`.
  - `M2-Challenger`: Sửa `3` phát hiện Gate 2 Challenger (`dialog.userId` + đóng dialog khi `409` với `shouldSuppressFocusRestore`/`shouldFocusFeedbackRef`, clamp `pageNumber` về `data.totalPages` khi trang `>= 2` rỗng sau approve/reject, `if (queueLoading) return` trong filter `onSubmit`) + `4` regression test (`StaffProfileReviewPage.test.tsx` `7 -> 11`), đạt `947` FE tests (`76` files) và đo header `:3000` tại `320x900`/`375x900` (`0` chồng lấn).
  - `M3-Docs`, `M3-Docs-Sync947` & `M3-Docs-FinalBrowser`: Xoá tài liệu/ảnh `DT-02`, khôi phục `docs/01-architecture-overview.md` từ `origin/develop` + bổ sung mục `4.8` song ngữ `HS-06`, cập nhật `agent-config/rules/10-testing-strategy.md` (`947` FE) + sync mirrors (`175/175`), cập nhật `docs/hs06/{README,VERIFICATION,PR_DESCRIPTION,ROUND_REPORT}.md` với kết quả **PASS (HOST-VERIFIED, 3 BATCHES)**, và chuẩn hoá `cspell.json`.

---

## 2. Tách sạch `DT-02` & Hợp nhất `origin/develop` (`ef5729d`)

| Phạm vi | Hành động tách sạch `DT-02` (`a220ecf`) & hợp nhất `origin/develop` | Kết luận |
|---|---|---|
| **Backend (`M1`)** | Xoá 20 tệp `DT-02` (`learning/**`, `CandidateMissingSkillDto`, `V41/V42`) & `V35/V36/V43/V44`; khôi phục `origin/develop` cho `CandidatePublicService`, `GapAnalysisService`, `ExternalApiClient`, `UpdateProfileRequest.Boolean`, `ProfileVisibility*`, `CandidateFileService`, `CandidateProfileService`, `ProfileEvaluationServiceImpl`; giữ nguyên `HS-05`, `DG-02`, `HS-04` và ghép phần `HS-06`. | **`0` dấu vết `DT-02`**, `1,682` tests PASS |
| **Frontend (`M2`)** | Xoá 6 tệp `DT-02` (`features/learning/*` trừ `index.ts` khôi phục) + `profile.css` + `staffProfileReview.css`; khôi phục `CandidateProfilePage.tsx`, `ProfileVisibilitySection.tsx`, `ProfileInfoSection.tsx`, `visibilityApi.ts`; giữ `registerRoutePreloader` của `StaffProfileReviewPage` trong `App.tsx`; cập nhật `SharedAppLayout.test.tsx` & `roleUtils.test.ts`. | **`0` dấu vết `DT-02`**, `947` tests PASS |
| **E2E (`M3-E2E`)** | Xoá `test_learning_enrollment.test.mjs`; khôi phục `test_rbac_matrix_boundaries.test.mjs`; cập nhật `test_openapi_docs.test.mjs` (`85` paths / `99` ops + `4/4` `public-jobs`), `test_profile_visibility.test.mjs:427`, `e2e/README.md`, `e2e/run-all.mjs`. | **`36/36` suites PASS (`52.70s`)** |
| **Docs (`M3-Docs`)** | Xoá `docs/dt-02/PR_DESCRIPTION.md` (+ thư mục rỗng `docs/dt-02/`) và 6 ảnh `docs/images/dt-02-*.png`; khôi phục `docs/01-architecture-overview.md` từ `origin/develop` rồi bổ sung mục `4.8` song ngữ `HS-06`. | **`0` tài liệu `DT-02` còn sót** |
| **Lưu ý Git cho lượt PR `#40` (`DT-02`)** | Vì PR `#41` xuất phát từ `a220ecf` và xoá sạch tệp `DT-02` trước khi vào `develop`, ở lượt PR `#40` sau này không chạy `git merge origin/develop` 3-way mù mà cần dựng lại cây `DT-02` từ `a220ecf` và đánh số Flyway trống kế tiếp trên `develop`. | Đã ghi nhận rõ cho Team Lead |

---

## 3. Thực nghiệm Flyway: Dời `V43/V44 -> V53/V54` & Bảo toàn Seed `V50`

1. **Nguyên nhân gốc**: Trên `origin/develop` (`ef5729d`), Flyway đã chiếm `V1..V52` (`V47/V48` `DG-02`, `V49/V50` `HS-05`, `V51/V52` `HS-04`) với `flyway.out-of-order = false`. Giữ `V35/V36` hoặc `V43/V44` sẽ gây `FlywayValidateException` khi nâng cấp từ `develop`.
2. **Giải pháp tuân thủ R0 / Rule 06**: Xoá `V35/V36/V41/V42/V43/V44` (chưa merge vào `develop`), giữ nguyên toàn bộ `V1..V52`, đánh số mới **`V53__staff_profile_edits_hs06.sql`** (`20` prod) và **`V54__dev_staff_profile_review_seed.sql`** (`36` dev).
3. **Bảo toàn bất biến Seed `V50` (`0` `PENDING` mặc định khi mới dựng stack dev)**:
   - `V54` **không** thêm user mới (giữ đúng `9` users) và **không** đổi `visibility` của `V50` (`candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`), chỉ seed 1 bản ghi `profile_edits` mẫu cho `candidate2`.
   - Hệ quả vận hành cần lưu ý: khi mới khởi tạo stack dev, hàng chờ `/staff/profile-reviews` có **`0` hồ sơ `PENDING`** cho tới khi ứng viên (ví dụ `candidate1` hoặc `candidate3`) bấm `"Gửi duyệt công khai"` trên `/candidate/profile`. Điều này giúp `test_profile_visibility`, `test_cv_builder` và `test_evaluation_scenarios` chạy hoàn toàn tất định, đồng thời cần thực hiện bước publish trước khi kiểm tra `/browser` trên `/staff/profile-reviews`.
4. **Bằng chứng (`StaffProfileReviewIntegrationTest`, `9/9` PASS)**: Chứng minh `prod` sạch (`20` migrations, `0` rows `profile_edits`), `dev` sạch (`36` migrations, `9` users, `1` row `profile_edits`, `V50` nguyên trạng), nâng cấp tuần tự `V51/V52 -> V53/V54` với `outOfOrder=false`, rerun SQL trực tiếp idempotent, `profile_edits_id_seq >= 2`, `0` FK chéo module và `chk_profile_edits_field` / `chk_profile_edits_reason` hoạt động đúng.

---

## 4. Bảng Kiểm kê Frontend Direction A (`M2`)

| Tiêu chí kiểm tra | Tệp / Phạm vi kiểm tra | Bằng chứng đo đạc thực tế | Trạng thái |
|---|---|---|---|
| **Xoá CSS thừa & Token giả** | `profile.css`, `staffProfileReview.css` (`286` dòng `.spr-*` + `--rj-color-status-*`) | Đã xoá cả 2 tệp CSS cũ và bỏ toàn bộ import lẻ; không thêm bất kỳ rule CSS mới nào. | **PASS** |
| **Tái sử dụng 100% `.rj-*` primitives** | `StaffProfileReviewPage.tsx` | Dùng `RoleHomeLayout`, `.rj-cmd-header`, `.rj-docked-panel`, `.rj-docked-toolbar`, `.rj-data-table`, `.rj-split-console.rj-split-62-38`, `.rj-surface-card`, `.rj-spec-dl`, `.rj-badge*`, `.rj-alert*`, `SectionTitle`, `ListSkeleton`, `ErrorState`, `EmptyState`, `Pagination`, `UserAvatar`. | **PASS** |
| **Hộp thoại Portal `.rj-dialog` & A11y** | `StaffReviewActionDialogContent` | `createPortal(..., document.body)` với `key` reset sạch, `useScrollLock(true)`, `handleDialogTabTrap`, `Escape` / click backdrop đóng khi `!busy`, lưu & khôi phục focus về nút mở; **`0` `window.confirm`/`alert`**. | **PASS** |
| **Sửa logic hàng chờ, lọc, Challenger & double-click** | `StaffProfileReviewPage.tsx` | Reset stale `selectedId` & xoá `preview` ngay khi `selectedId === null`; bỏ lọc client-side `useMemo` trên `appliedQuery` để giữ đúng phân trang server; khóa `inFlightRef`; sửa `3` điểm Gate 2 Challenger (`dialog.userId` + đóng dialog khi `409` với `shouldSuppressFocusRestore`/`shouldFocusFeedbackRef`, clamp `pageNumber` về `data.totalPages` khi trang `>= 2` rỗng sau approve/reject, `if (queueLoading) return` trong filter `onSubmit`); prefill & validate độ dài; tự chuyển ứng viên kế tiếp & focus `<div role="status" tabIndex={-1}>`; giữ `registerRoutePreloader` trong `App.tsx`. | **PASS** |
| **Đo layout header di động (`320/375`)** | Stack Docker `:3000` (`/candidate/profile`, `/candidate`) | Đo thực tế tại `320x900` & `375x900`: `header.bottom = 57 <= h1.top = 73` (`/candidate/profile`) & `119` (`/candidate`), `scrollWidth === innerWidth` (**`0` chồng lấn**). | **PASS** |
| **Tiếng Việt đầy đủ dấu & Sạch hình thức** | `StaffProfileReviewPage.tsx`, `StaffProfileReviewPage.test.tsx` | `0` emoji, `0` màu thô (`#hex`/`rgb`/`hsl`), nhãn tiếng Việt đầy đủ cho giới tính, trạng thái, và loại sửa (`HEADLINE`/`SUMMARY`/`SELF_SKILL`). | **PASS** |
| **Ngân sách Build & Tương phản** | `npm run build --prefix frontend`, `scripts/compute-contrast.mjs` | CSS `gzip -9` = **`31,673 B`** (`<= 31,744 B`, **`+0 B`** so với `origin/develop`); JS `gzip -9` = **`90,118 B`** (`<= 105 kB`); tương phản **`149/149` PASS**. | **PASS** |

---

## 5. Bảng Kết quả Kiểm chứng Tổng thể & Trạng thái `/browser`

| Cổng / Công cụ | Kết quả thực tế | Số liệu / Bằng chứng |
|---|---|---|
| **Backend (`mvnw clean test`, Spotless, SpotBugs, SQLFluff, LSP)** | **PASS** | **`1,682` tests (`135` classes / `138` test files)** `0` failures/errors/skipped (`StaffProfileReviewIntegrationTest` `9/9`, `StaffProfileReviewServiceTest` `4/4`); Spotless `600` files clean; SpotBugs `0`; SQLFluff `0`; JDT.LS + SpringBoot.LS `0` errors / `0` warnings |
| **OpenAPI Contract** | **PASS** | `/api/api-docs`: **`85` paths / `99` operations**; `/api/api-docs/public-jobs`: **`4` paths / `4` operations** |
| **Frontend (`Vitest`, `lint`, `typecheck`, `Prettier`, `build`, `contrast`)** | **PASS** | **`947` tests (`76` files)** PASS (Vitest x3 `0 act()`, `StaffProfileReviewPage.test.tsx` `11/11`); Prettier `15/15`; ESLint/TS `0`; CSS `31,673 B` gzip (`+0 B`, `<= 31,744 B`); JS `90,118 B` gzip (`<= 105 kB`); `compute-contrast.mjs` **`149/149` PASS**; đo header `:3000` tại `320x900`/`375x900` `header.bottom = 57 <= h1.top = 73`/`119`, `scrollWidth === innerWidth` |
| **Fresh Docker Stack E2E (`:00`)** | **PASS** | **`36` suites, `389` cases, `3,016` assertions (`17,963` lines)** trong **`52.70s`** (`< 55s`) ALL PASS (`test_staff_profile_review.test.mjs`: `5` cases, `113` asserts) |
| **Sync & Doc Linters** | **PASS** | `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs` (`10/10`, `223` artifacts, `278` md files), `check-gate-sync.mjs` (`29` defs / `26` active), `check-version-drift.mjs` (`34/34`), `markdownlint-cli2` (`0` errors), `cspell` (`0` issues) |
| **Built-in `/browser` Verification** | **PASS (HOST-VERIFIED, 3 BATCHES)** | 3 batches (`c501ce7c`, `1ef4668b`, `5e70502d`): **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**; unauth `/staff/profile-reviews -> /login`; header Candidate `320x900` & `375x900` (`56.80 <= 118.80`/`72.80`) + **`16/16` tổ hợp 7 bề rộng (`320..1920`) & zoom `200%` (`640x450`) Light/Dark** `0` tràn ngang & `0` chồng lấn; Direction A (`252` `.rj-*`, `0` emoji), FIFO `PENDING`, lọc `q` không oracle email (`0` kết quả), `UT-03` (`hasEmail: false, hasPhone: false, hasStreetWord: false`), `.rj-dialog` prefill/Tab/Escape + `PUT /self-declared -> 200` (giữ nguyên `verifiedScore`), trả lại `candidate3` chuyển sang `candidate1` (`role="status"` focus) & duyệt `candidate1` -> `EmptyState`; `/p/hs04-dev-cand1-backend-token-01` & `hr2` `/hr/applications/1` đồng bộ ngay sau `withdraw` (`404`); `/api/docs` (`99` opblocks / `27` tags, `85/99` + `4/4`). |
