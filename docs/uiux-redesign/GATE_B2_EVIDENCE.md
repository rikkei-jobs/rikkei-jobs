# Bằng chứng Cổng Kiểm định GATE B2 R2 — Round UIUX-REDESIGN Amendment A2 (Phase F)

- **Nhánh Git**: `feature/uiux-compact-scale` (HEAD `816a7d0`, `0` staged, giữ nguyên cây chưa commit theo quy tắc Git read-only)
- **Phương án được duyệt tại GATE A2**: **Option 1 ("Rikkei Vivid Career")** cho cả 9 màn hình chính, mã lỗi 404 công khai `NOT_FOUND`, tìm kiếm tiếng Việt không dấu `translate()`, thanh tiến độ phù hợp màu xanh emerald (`--rj-color-positive-fill`).
- **Tài liệu tham chiếu**: `docs/uiux-redesign/API_CONTRACT_A2.md`, `docs/uiux-redesign/GATE_API_EVIDENCE.md`, `docs/design/DESIGN_SYSTEM.md`, `docs/uiux-redesign/PHASE0_ACK.md`.
- **Tổng hợp bởi**: `teamwork_worker_f_gateb2_evidence` (tổng hợp trung thực từ báo cáo Phase F và GATE B2 R2 của `F1`, `F2`, `F3`, `Fix1`, `OpenAPI Group`, `Auditor R2`, `Challenger R2`, `Reviewer R2`, và đối chiếu trực tiếp mã nguồn / `git diff`).
- **Trạng thái GATE B2 R2**: **PASS trên tầng mã nguồn, kiểm thử tự động, hợp đồng OpenAPI và Docker E2E** (`Auditor R2 CLEAN`, `Challenger R2 CONFIRM`, `Reviewer R2 APPROVE`); phần xác minh đa độ rộng bằng `/browser` chuyển sang pha kiểm thử giao diện đầy đủ Phase 4 (xem mục `NOT VERIFIED / NOT CAPTURED`).

---

## 1. Bảng Tổng hợp Phán quyết GATE B2 R2

| Vai trò / Luồng | Agent | Phán quyết | Phạm vi Xác minh Trực tiếp |
|---|---|---|---|
| **Forensic Auditor R2** | `teamwork_auditor_f_gateb2_r2` | **`CLEAN`** | Check 1 (`0` hits `"hàng đầu"` ngoài test + test phủ nhánh `jobs.length > 0`); Check 2 (1-based `page >= 1`, `APPROVED`, `/100`, `GroupedOpenApi`); Check 3 (`0` thay đổi đường dẫn cấm, favicon SHA-256 nguyên bản, `compute-contrast` `149/149`, `validate-agent-config` `10/10`, `sync-agent-config` `175/175`, `0` emoji, `find -H` sạch). |
| **Stack Challenger R2** | `teamwork_challenger_f_gateb2_r2` | **`CONFIRM`** | Docker Compose (`postgres:18.6-alpine` + `nginx` `:3000` + `backend` `:8080`); `node e2e/run-all.mjs` lúc `:00` (`32/32` suites, `371` cases, `2592` assertions, `84.64s`, `0` rate-limit); `test_openapi_docs.test.mjs` `6/6`; live probes `52` core + `3` `public-jobs`; `HEAD #121 -> 429`; `down -v` `0` artifacts. |
| **Gate Reviewer R2** | `teamwork_reviewer_f_gateb2_r2` | **`APPROVE`** | Tự chạy lại độc lập trên host: FE lint/typecheck/build (`89.42 kB` JS gzip, `19.26 kB` entry CSS gzip, `45.83 KiB` tổng 11 CSS chunks), Vitest `64/730` (`0` `act()`), Prettier `90` files, Maven `1517` tests / `114` XMLs / Spotless `492` / SpotBugs `0`, `compute-contrast` `149/149`, `sync` `175/175`, `validate` `10/10`, `cspell` `0/946`, `markdownlint-cli2` `0/57`; rủi ro đánh giá **LOW**. |
| **Phase F1 Foundation** | `teamwork_worker_f1_foundation` | **HOÀN TẤT** | Token `--rj-color-positive-fill`, `--rj-color-track-bg`, `--rj-hero-bg`; `--rj-sidebar-width-expanded: 17.5rem`; `TopNav` 1 hàng + `"Thêm"` thích ứng `ResizeObserver`; `MobileBottomNav` + `44px` touch target `< 1024px`; `resolveRedirectInput`; `features/publicJobs` API client (`skipAuth: true`). |
| **Phase F2 Public & Cand** | `teamwork_worker_f2_public_cand` | **HOÀN TẤT** | Màn 1–6 Option 1 (`/`, `/jobs`, `/jobs/:jobId`, `/login`, `/candidate`, `/candidate/skills`, chi tiết JD ứng viên `JobDetailPanel.tsx`), `PublicTopBar`, lazy routes trên `App.tsx`, inline validation `"Lỗi:"`, forwarding `?redirect=`. |
| **Phase F3 Recruit & Docs** | `teamwork_worker_f3_recruit_docs` | **HOÀN TẤT** | Màn 7–9 Option 1 (`/candidate/applications`, `/hr`, `/staff/applications`), `recruitment.css`, `compute-contrast.mjs` (`149/149`), `docs/design/DESIGN_SYSTEM.md`, `agent-config/**` + mirrors (`175/175`), `GATE_API_EVIDENCE.md`. |
| **Phase F Fix 1** | `teamwork_worker_f_fix1` | **HOÀN TẤT** | Khắc phục 6 điểm từ R1: xóa `"hàng đầu"` ở `CandidateHomePage.tsx:324` + test phủ nhánh; phân trang 1-based (`page: 1`); hỗ trợ `APPROVED` ở `HrHomePage.tsx`; sửa `/5 -> /100` ở `PublicJobDetailPage.tsx:269`; làm sạch `cspell` (`0/946`) và Prettier `90/90`. |
| **Backend OpenAPI Group** | `teamwork_worker_b_openapi_group` | **HOÀN TẤT** | Tách `GroupedOpenApi("public-jobs")` + `OpenApiMethodFilter` không cross-module import trong `OpenApiConfig.java`, giữ nguyên `/api/api-docs` (`52` paths / `56` ops), bổ sung `/api/api-docs/public-jobs` (`3` paths / `3` ops) và `/api/api-docs.yaml/**` trong `RoutePolicyRegistry.java`, giữ nguyên 100% `e2e/tier1-features/test_openapi_docs.test.mjs`. |

---

## 2. Thay đổi Bố cục Cấu trúc trên 9 Màn hình Option 1

Mỗi màn hình dưới đây được thiết kế lại cấu trúc khối, lưới và phân cấp thành phần (không chỉ đổi màu):

1. **Trang chủ công khai `/` (`PublicHomePage.tsx`, `PublicTopBar.tsx`, `publicJobs.css`)**:
   - Thay màn hình skeleton cũ bằng `PublicTopBar` (sticky, logo `<BrandMark />`, liên kết `"Việc làm"`, `ThemeSwitch`, `"Đăng nhập"` hoặc `"Trang cá nhân"` khi đã đăng nhập) + dải hero đỏ sẫm toàn chiều rộng (`--rj-hero-bg`) chứa form tìm kiếm hợp nhất (`"Tìm theo vị trí hoặc tên doanh nghiệp..."`, chọn địa điểm từ `facets.locations`, chip kỹ năng phổ biến từ `facets.skills` kèm số lượng thật).
   - Bên dưới hero: số liệu mở tuyển thật (`totalOpenJobs`, `closingSoonCount`), lưới 2 cột chính + cột phụ (`"Việc làm mới nhất"` 6 thẻ `sort=newest` bên trái, cột `"Sắp hết hạn"` `sort=deadline_asc` bên phải), khối CTA `"Cổng học viên Rikkei"` -> `/login`, và khối kiểm tra kết nối chỉ hiển thị ở môi trường phát triển (`import.meta.env.DEV`) trong `details.rj-dev-tools`.
2. **Tìm kiếm việc làm `/jobs` (`PublicJobsPage.tsx`, `publicJobs.css`)**:
   - Màn hình mới hoàn toàn: dải tìm kiếm đầu trang, đồng bộ URL (`q`, `location`, `skill` theo logic AND, `sort`, `page`), cột bộ lọc trái cố định `280px` trên desktop (chuyển sang ngăn kéo `createPortal(..., document.body)` có `useScrollLock`, bẫy focus `Tab`, đóng bằng `Escape` trên `< 1024px`).
   - Vùng kết quả: số lượng việc khớp thật, sắp xếp (`newest` / `deadline_asc`), chip bộ lọc đang áp dụng có nút gỡ nhanh, danh sách thẻ việc làm ngang 3 vùng (`CompanyAvatar`, tiêu đề, công ty, `<SalaryChip />`, địa điểm, hạn nộp, chip kỹ năng), `<Pagination>`, cùng các trạng thái loading skeleton, lỗi (`ErrorState`), và trống (`EmptyState`).
3. **Chi tiết việc làm công khai `/jobs/:jobId` (`PublicJobDetailPage.tsx`, `publicJobs.css`)**:
   - Lưới 2 cột 66/34 (`.rj-pub-detail-grid`): cột chính bên trái gồm thẻ tiêu đề nổi bật có nút hành động chính gắn trực tiếp trong thẻ (`/login?redirect=/candidate/jobs/${id}` với khách, `/candidate/jobs/${id}` với `CANDIDATE`, thông báo chỉ đọc với vai trò khác), 3 ô thông tin kèm icon (`Mức lương`, `Địa điểm`, `Hạn nộp hồ sơ`), mô tả JD và danh sách kỹ năng yêu cầu phân tách `"Bắt buộc"` / `"Ưu tiên"` với thang `Mức {X}/100`.
   - Cột phải ghim (`.rj-pub-sticky-rail`): thẻ thông tin doanh nghiệp xử lý trung thực khi `company === null` và danh sách `relatedJobs` chỉ hiển thị khi API trả dữ liệu không rỗng; trả trạng thái không tìm thấy thân thiện khi API trả `404 NOT_FOUND`.
4. **Đăng nhập `/login` (`LoginPage.tsx`, `AuthEditorialLayout.tsx`, `LmsLoginForm.tsx`, `EnterpriseLoginForm.tsx`)**:
   - Bố cục chia đôi 58/42 toàn chiều cao: cột trái nền tối giữ `CompetencyRadarVisual` 6 nhóm kỹ năng vẽ lại theo bảng màu đỏ, cột phải chứa thẻ form đăng nhập có 2 tab (`"Đăng nhập qua LMS"` và `"Tài khoản doanh nghiệp"`).
   - Khắc phục lỗi cũ: ép tab giữ 1 dòng ở `375px` (`whiteSpace: 'nowrap'`, `clamp(0.75rem, 3.1vw, 0.875rem)`), giữ nút `"Đăng nhập qua LMS"` luôn bật kèm `noValidate` và cảnh báo inline tiền tố `"Lỗi:"` khi bỏ trống, bổ sung liên kết `"Xem danh sách việc làm công khai"` -> `/jobs`, và nối `resolveRedirectInput` qua `/sso-callback` và `/change-password`.
5. **Trang chủ ứng viên `/candidate` (`CandidateHomePage.tsx`, `TopNav.tsx`, `MobileBottomNav.tsx`)**:
   - Chuyển hoàn toàn từ sidebar trái sang thanh điều hướng ngang `TopNav` trên desktop (`>= 1024px`, tự dồn mục thừa vào menu `"Thêm"` qua `ResizeObserver`) và thanh dưới `MobileBottomNav` + `MobileDrawer` dưới `1024px`.
   - Phần nội dung: dải hero đỏ sẫm có ô tìm kiếm nhanh dẫn sang `/jobs`, thẻ bước tiếp theo (`nextAction`, bỏ `"hàng đầu"`), dải 4 chỉ số thật, danh sách thẻ việc làm gợi ý với thanh tiến độ phù hợp màu xanh emerald (`--rj-color-positive-fill`) giữ nguyên hiển thị `missingSkills`, cột phải giữ `CompetencyRadarVisual` 6 nhóm và khối `"Trợ lý AI"` `"Sắp ra mắt"`.
6. **Hồ sơ kỹ năng `/candidate/skills` (`SkillProfilePage.tsx`, `skillProfile.css`)**:
   - Nâng cấp bằng banner danh tính đầu trang (`.rj-sp-identity-banner`), dải chú giải thang điểm (`.rj-sp-scale-bar`), lưới nhóm kỹ năng 2 cột (`.rj-skill-clusters-grid`) phân biệt điểm đã xác thực (`--rj-color-positive-fill`) và điểm tự khai (`--rj-color-status-warning-text`), giữ nguyên `TopNav` (không sidebar), `data-testid`, nút `"Tính lại từ dữ liệu học tập"`, và đánh giá của mentor.
7. **Đơn ứng tuyển của tôi `/candidate/applications` (`MyApplicationsPage.tsx`, `recruitment.css`)**:
   - Thay dropdown chọn trạng thái bằng thanh tab gạch chân (`role="tablist"`, hỗ trợ phím mũi tên/Home/End, không đặt số đếm giả trên tab), thêm CTA `"Tìm thêm việc làm"` -> `/jobs`, giữ 3 ô thống kê trung thực (`Tổng đơn đã nộp`, `Đang xử lý`, `Đã kết thúc`), nâng cấp danh sách thành thẻ tracker 2 tầng có `CompanyAvatar` và stepper ngang 5 bước (`.rec-card-stepper`: `Đã gửi -> Sàng lọc -> Phỏng vấn -> Đề nghị -> Nhận việc` hoặc rẽ nhánh `Không đạt`/`Đã rút`).
8. **Trang chủ doanh nghiệp `/hr` (`HrHomePage.tsx`, `recruitment.css`)**:
   - Chuyển thành console quản trị có banner doanh nghiệp đầu trang (`CompanyAvatar`), dải 4 KPI dữ liệu thật (`Tin tuyển dụng`, `Tin đang mở` hỗ trợ cả `'APPROVED'` và `'OPEN'`, `Hồ sơ hoàn thiện`, `Mục cần bổ sung`), lưới chia tỷ lệ 7.5 / 4.5 (bảng `Tin tuyển dụng gần đây` nối `/hr/jobs/:id/applications` bên trái; thẻ `Hồ sơ công ty` có thanh hoàn thiện xanh emerald và mục `"Tính năng sắp ra mắt"` bên phải).
9. **Danh sách hồ sơ điều phối `/staff/applications` (`StaffApplicationsPage.tsx`, `recruitment.css`)**:
   - Giữ `ConsoleSidebar` thu gọn `17.5rem` (đọc đủ `"Ghép thực tập"` + `"Sắp ra mắt"`), thêm thanh tab lọc nhanh theo trạng thái (`role="tablist"`, đồng bộ `<Select>`, không số đếm giả), chuẩn hóa thanh lọc 4 cột có `.rec-error-slot` đồng đều và ô nhập `Mã doanh nghiệp` / `Mã vị trí` kiểu `type="text" inputMode="numeric"` kiểm tra số nguyên dương 32-bit (`1..2147483647`), tinh gọn padding bảng dense và gỡ kẹp chiều rộng cột vòng phỏng vấn.

### 2.1. Tình trạng Khắc phục Khuyết điểm Gate B (1–9), Đo lường A2 Mục 5 & 6 Điều kiện Giao diện Gate A2

| Nhóm Yêu cầu | Hạng mục Cụ thể | Bằng chứng Mã nguồn / Kiểm thử Tự động | Trạng thái Thực nghiệm `/browser` |
|---|---|---|---|
| **A2 §5 & Gate B #1/#2** | Sidebar console `17.5rem`; nhãn `"Ghép thực tập"` không cắt; bảng Staff & HR `0px` cuộn ngang tại `1440px` & `1536px` | `design-tokens.css:519` (`--rj-sidebar-width-expanded: 17.5rem`), `identity.css` (F1 headroom giữ nguyên ở `RoleHomes.test.tsx:1232`), `recruitment.css` (tinh gọn dense padding `0.285714rem 0.5rem`, `.rec-cell-ellipsis` `9.5rem`, `.rec-hr-apps-panel` `3fr/9fr`) | `NOT VERIFIED` trên trình duyệt thật (đợi `/browser` Phase 4). |
| **A2 §5 & TopNav** | Thanh điều hướng trên của ứng viên 1 hàng (`<= 58px`), không cắt nhãn ở `1024, 1280, 1366, 1440, 1536, 1920px`, kể cả tên dài | `TopNav.tsx` (`ResizeObserver` + `"Thêm"` menu), `identity.css` (`max-height: 3.625rem`, `clamp(5.5rem, 9vw, 10rem)` + ellipsis tên người dùng, ẩn role badge `< 1366px`); `CandidateShellNav.test.tsx` `18/18` PASS | `NOT VERIFIED` đa độ rộng trên trình duyệt thật (đợi `/browser` Phase 4). |
| **A2 §5 & Gate B** | Cột bảng vòng phỏng vấn không kẹp `154px` trong ô `238px` | Đã gỡ `.rec-process-grid .rec-dense-table .rec-cell-ellipsis { max-width: 11rem; }` khỏi `recruitment.css`; `ApplicationDetailPage.test.tsx` `41/41` PASS | `NOT VERIFIED` pixel ô bảng trên trình duyệt thật (đợi `/browser` Phase 4). |
| **A2 §5** | `cspell` sạch (khắc phục `"topnav"` và `prototypes/`) | `cspell.json` đã cập nhật; `cspell` chạy trên `946` tệp toàn repo và `380` tệp CSS/src/docs đều trả `0 issues` (exit `0`) | **ĐÃ XÁC MINH** (Host CLI). |
| **Gate B #3** | Hàng 1 dòng bảng dense cao `36–38px` (2 dòng `<= 44px`) | `recruitment.css` (`line-height: 1.25`, `padding-block: 0.285714rem`); `StaffApplicationsPage.test.tsx` & `StaffDataSyncPage.test.tsx` AST tests PASS | `NOT VERIFIED` chiều cao render trên trình duyệt thật (đợi `/browser` Phase 4). |
| **Gate B #4** | Ô lọc ID chặn chuỗi 200 chữ số / `1e+200` / `> 2147483647` ngay tại ô với `"Lỗi:"` | `StaffApplicationsPage.tsx:44-66` (`type="text" inputMode="numeric"`, `/^\d+$/`, `<= 2147483647`); `StaffApplicationsPage.test.tsx` xác nhận lỗi tại `.rec-error-slot` và `listSpy` không bị gọi | **ĐÃ XÁC MINH** (Vitest + Code). |
| **Gate B #5 & Cond 6** | Vùng chạm `< 1024px` / `375px` `>= 44px` (gồm link tiêu đề thẻ việc làm, ô nhập, select, nút lọc kỹ năng, checkbox); không cắt logo `"Rikkei Jobs"` hay mép phải Staff ở `375px` | `components.css`, `identity.css`, `publicJobs.css`, `recruitment.css` đặt `min-height: 2.75rem` / `min-width: 2.75rem` dưới `@media (max-width: 1023px), (pointer: coarse)` và `overflow: hidden; text-overflow: ellipsis` cho brand label | `NOT VERIFIED` hộp bao `boundingBox` ở `375px` trên trình duyệt thật (đợi `/browser` Phase 4). |
| **Gate B #6** | Hai tab ở `/login` giữ 1 dòng tại `375px` | `LoginPage.tsx:117-143` (`whiteSpace: 'nowrap'`, `clamp(0.75rem, 3.1vw, 0.875rem)`) | `NOT VERIFIED` tại `375px` trên trình duyệt thật (đợi `/browser` Phase 4). |
| **Gate B #7** | Lỗi form đăng nhập bắt đầu bằng `"Lỗi:"` kèm icon, bỏ trống LMS/Enterprise có lỗi inline | `LmsLoginForm.tsx`, `EnterpriseLoginForm.tsx`, `SsoCallbackPage.tsx` gắn `noValidate` + `<span className="rj-error-state-prefix">Lỗi:</span>`; `LoginPage.test.tsx` & `EnterpriseLoginForm.test.tsx` PASS | **ĐÃ XÁC MINH** (Vitest + Code). |
| **Gate B #8** | Thanh tiến độ mức độ phù hợp đổi sang màu xanh lục | `design-tokens.css:352, 620, 767` (`--rj-color-positive-fill: #047857 / #34d399`), `identity.css` & `CandidateHomePage.tsx` dùng `--rj-color-positive-fill`; `compute-contrast.mjs` PASS (`5.48:1` & `8.17:1`) | **ĐÃ XÁC MINH** (CSS + Contrast Guard; đợi ảnh `/browser` Phase 4). |
| **Gate B #9** | Vòng focus nút `"Thêm"` ở `MobileBottomNav` tại `375px` không bị cắt mép phải | `identity.css`: thêm `padding-inline: 0.375rem` trên `.rj-mobile-bottom-list` và `outline-offset: -2px !important` trên `.rj-mobile-bottom-item:focus-visible` | `NOT VERIFIED` trên trình duyệt thật (đợi `/browser` Phase 4). |
| **A2 Cond 1 & 3** | Đủ mục menu đúng vai trò; bỏ `"Chỉ hiện việc còn hạn"`, nút demo, và link guest dẫn thẳng trang cần đăng nhập | `roleMenuConfig.ts`, `PublicTopBar.tsx`, `PublicJobsPage.tsx`; `CandidateShellNav.test.tsx`, `PublicJobsPages.test.tsx` PASS | **ĐÃ XÁC MINH** (Vitest + Code). |
| **A2 Cond 2, 4, 5** | Giữ 6 nhãn radar; bỏ `"hàng đầu"` khỏi production UI; placeholder khớp API (`title`, `companyName`); bỏ số đếm giả trên tab | `CandidateHomePage.tsx:324`, `PublicHomePage.tsx`, `PublicJobsPage.tsx`, `MyApplicationsPage.tsx`, `StaffApplicationsPage.tsx`; `0` hits `"hàng đầu"` non-test trong `frontend/src` | **ĐÃ XÁC MINH** (Vitest + Code + `Select-String`). |

---

## 3. Số liệu Thô Kiểm định từ Reviewer R2 & Challenger R2

### 3.1. Frontend Lint, Typecheck, Vite Build, Vitest & Prettier (`Reviewer R2`)

- **Quét `"hàng đầu"` ngoài tệp test (`frontend/src`)**: `HANG_DAU_NON_TEST_COUNT=0`.
- **`npm run lint --prefix frontend` (`eslint .`)**: Exit `0`, `0` lỗi, `0` cảnh báo.
- **`npm run typecheck --prefix frontend` (`tsc --noEmit`)**: Exit `0`, `0` lỗi.
- **`npm run build --prefix frontend` (`tsc -b && vite build`)**: Exit `0` (`181 modules transformed`, `built in 306ms`–`442ms`):
  - **Entry JS**: `dist/assets/index-*.js` = `295.97 kB` raw | **`89.42 kB` gzip** (`<= 105 kB` — **ĐẠT**).
  - **Entry CSS**: `dist/assets/index-*.css` = `124.23 kB` Vite (`121.33 KiB` Node) raw | **`19.26 kB` Vite gzip (`18.90 KiB` Node gzip)** (`<= 30 kB` — **ĐẠT**).
  - **Bảng đầy đủ toàn bộ 11 CSS chunks trong `frontend/dist/assets/*.css` (đo bằng Node `zlib.gzipSync`; hậu tố hash Vite viết dạng `*` để ổn định kiểm tra chính tả)**:

| Tệp CSS Chunk | Raw (`KiB` / `kB` Vite) | Gzip (`KiB` Node / `kB` Vite) |
|---|---|---|
| `index-*.css` (entry) | `121.33 KiB` (`124.23 kB`) | `18.90 KiB` (`19.26 kB`) |
| `candidate-*.css` | `31.46 KiB` (`32.21 kB`) | `4.92 KiB` (`5.00 kB`) |
| `ApplicationStatusBadge-*.css` | `30.01 KiB` (`30.73 kB`) | `4.67 KiB` (`4.77 kB`) |
| `publicJobs-*.css` | `21.61 KiB` (`22.12 kB`) | `3.11 KiB` (`3.17 kB`) |
| `mentorEvaluations-*.css` | `17.27 KiB` (`17.68 kB`) | `2.99 KiB` (`3.06 kB`) |
| `StaffDataSyncPage-*.css` | `15.02 KiB` (`15.37 kB`) | `2.71 KiB` (`2.76 kB`) |
| `CompanyProfilePage-*.css` | `12.08 KiB` (`12.36 kB`) | `2.41 KiB` (`2.46 kB`) |
| `CandidateEvaluations-*.css` | `9.55 KiB` (`9.77 kB`) | `1.96 KiB` (`2.00 kB`) |
| `ai-*.css` | `7.02 KiB` (`7.19 kB`) | `1.72 KiB` (`1.77 kB`) |
| `Select-*.css` | `6.63 KiB` (`6.78 kB`) | `1.58 KiB` (`1.60 kB`) |
| `CandidateInternshipsPage-*.css` | `3.00 KiB` (`3.07 kB`) | `0.85 KiB` (`0.87 kB`) |
| **Tổng cộng 11 CSS chunks** | **`274.97 KiB` (`281.57 kB`)** | **`45.83 KiB` (`~46.92 kB` SI)** |

- **Ghi chú tối ưu CSS cho Phase 3**: Mặc dù entry CSS (`19.26 kB` Vite / `18.90 KiB` Node) và tổ hợp nặng nhất khi mở một route (`index` + `candidate` = `23.82 KiB` gzip) đều `<= 30 kB`, tổng cộng dồn cả 11 CSS chunks lazy-load là `45.83 KiB` (`~46.92 kB` gzip). Hạng mục tối ưu, gộp quy tắc trùng lặp và thu gọn stylesheet để đưa **tổng toàn bộ CSS chunks gzip `<= 30 kB`** được chốt thành mục tiêu bắt buộc của **Phase 3** trước cổng hoàn tất Phase 4.
- **Vitest (`npm test -- --run` trong `frontend/`)**: **`64` test files passed (`64`)**, **`730` tests passed (`730`)** (vượt mốc `>= 669` trong `52+` tệp), `0` failures, **`0` `act()` warnings**.
- **Prettier (`npx prettier --check`)**: **`90`** tệp frontend thay đổi (`.ts/.tsx/.css/.html/.json`) đạt `All matched files use Prettier code style!` (`exit 0`).

### 3.2. Backend Maven Suite & Chất lượng Repo (`Reviewer R2` & `Auditor R2`)

- **Maven (`.\mvnw.cmd spotless:check spotbugs:check clean test`)**:
  - `spotless:check`: `Spotless.Java is keeping 492 files clean - 0 needs changes to be clean`.
  - `spotbugs:check`: `BugInstance size is 0`, `Error size is 0`, `No errors/warnings found`.
  - `clean test`: **`Tests run: 1517, Failures: 0, Errors: 0, Skipped: 0`** (`> 1488`), **`114` Surefire XML files** (`> 109`), `BUILD SUCCESS`.
- **Các script kiểm định repo**:
  - `node scripts/compute-contrast.mjs`: **`149/149`** cặp màu đạt chuẩn (`Below WCAG threshold: 0`, `Ratio mismatches (> 0.01): 0`, `Surface separation violations: 0`, `UI boundary border violations: 0`, `ALL GREEN (PASS)`).
  - `node scripts/sync-agent-config.mjs --check`: **`175/175`** tệp đồng bộ giữa `agent-config/`, `.claude/`, `.gemini/` và tệp gốc (`0` drift, `0` orphan).
  - `node scripts/validate-agent-config.mjs`: **`10/10` Checks ALL GREEN** (`223` artifacts, `249` tệp `.md`, Check 9 = `0` raw color literals ngoài `design-tokens.css`, SHA-256 favicon giữ nguyên).
  - `cspell`: **`0` issues / `946` files** toàn repo (`"**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}"`) và **`0` issues / `380` files** (`frontend/src/**/*.{ts,tsx,css}`, `docs/**/*.md`, `agent-config/**/*.md`, `prototypes/**/*`).
  - `markdownlint-cli2@0.24.0`: **`0` issues / `57` files** `.md` thay đổi.

### 3.3. Docker Stack, Full E2E & Live Probes (`Challenger R2`)

- **Khởi tạo stack**: `docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait` với `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true`; cả 5 service (`rikkei-postgres`, `rikkei-mock`, `rikkei-mailpit`, `rikkei-backend`, `rikkei-frontend`) đạt `(healthy)`.
- **Full E2E (`node e2e/run-all.mjs`, bắt đầu đúng giây `:00` lúc `2026-12-01T16:23:00.045Z`)**:
  - **`32/32` suites PASS**, **`371` cases**, **`2592` assertions**, thời gian **`84.64s`**, **`0` lỗi rate limit** (`RATE_LIMIT_MATCHES=0` trên `5484` dòng log `rikkei-backend`), `50` bản ghi `used_sso_tickets` trong PostgreSQL.
  - `node --test e2e/tier1-features/test_openapi_docs.test.mjs`: **`6/6` tests PASS** (`699.11ms`).
- **Live OpenAPI & Pagination Probes (`:3000` qua Nginx và `:8080` trực tiếp)**:
  - `/api/api-docs`: `200 OK`, **`52` paths / `56` operations**, `leakedPublic=0`.
  - `/api/api-docs/public-jobs` & `/api/api-docs.yaml/public-jobs`: `200 OK`, đúng **`3` paths** (`/api/v1/public/jobs`, `/api/v1/public/jobs/facets`, `/api/v1/public/jobs/{jobId}`), `hasOpenApiYaml=true`.
  - `/api/api-docs/swagger-config`: `200 OK`, `url=/api/api-docs`, `urls=[Core APIs, Public Job Search API]`.
  - Phân trang 1-based: `page=1&size=5` (`ids=[10,9,8,7,6]`) vs `page=2&size=5` (`ids=[5,4,3,2,1]`, `overlap=0`, `totalItems=10`, `totalPages=2`); `page=0` -> `400 VALIDATION_ERROR`; `facets` -> `totalOpen=10`, `locations=3`, `skills=17`; `jobs/10` -> `200 OK`, `hasCompany=false`.
  - **Rate limit trên phương thức `HEAD /api/v1/public/jobs`**: Request `#1..#120` -> `200 OK`; **request `#121` -> `429 RATE_LIMITED`**; `GET #122` -> `429 RATE_LIMITED`.
  - **Frontend routes `:3000`**: `/`, `/jobs`, `/jobs/1`, `/login` -> `200 OK`, `text/html`, **`cdnHits=0`**.
- **Teardown sạch**: `docker compose -p rikkei-jobs --env-file .env.example down -v` -> `REMAINING_CONTAINERS=0`, `REMAINING_VOLUMES=0`, `REMAINING_NETWORKS=0`.

---

## 4. Danh sách Đầy đủ 17 Hạng mục Thay đổi / Cập nhật Test Assertion (Đối chiếu Trực tiếp `git diff`)

Kiểm tra `git diff` trên toàn bộ `16` tệp test đã chỉnh sửa trong `frontend/src` xác nhận **không có bất kỳ assertion hành vi nào của nhánh `develop` bị xóa hoặc làm yếu**:

- `13` tệp chỉ **bổ sung mới** (`JobDetailPanel.test.tsx`, `SkillProfilePage.test.tsx`, `LoginPage.test.tsx`, `EnterpriseLoginForm.test.tsx`, `roleUtils.test.ts`, `StaffApplicationsPage.test.tsx`, `StaffDataSyncPage.test.tsx`, `ApplicationDetailPage.test.tsx`, `HrRecruitmentPage.test.tsx`, `recruitmentApi.test.ts`, `AiAdmin.test.tsx`, `Icon.test.tsx`, `Select.test.tsx`).
- `4` tệp có cập nhật hoặc thay thế assertion thiết kế cũ (`App.test.tsx`, `RoleHomes.test.tsx`, `SharedAppLayout.test.tsx`, `MyApplicationsPage.test.tsx`).
- **Đối chiếu số lượng `17` mục**: Báo cáo các worker tổng hợp `17` hạng mục thay đổi gồm `13` khối được ghi nhận tại `F1` (`SharedAppLayout.test.tsx`) + `2` mục tại `F2` (`App.test.tsx`, `RoleHomes.test.tsx`) + `2` khối tại `F3` (`MyApplicationsPage.test.tsx`). Khi kiểm đếm trực tiếp từng khối `it(...)` bị sửa trong `SharedAppLayout.test.tsx`, 5 dải dòng được `F1` liệt kê (`L610–679, L720–740, L742–1020, L1024–1298, L1448–1597`) thực tế chứa `15` khối `it(...)` (3 khối cuối `L1448–1597` thuộc nhóm `Explicit Logout Clearing` được gộp thành mục 15 dưới đây để bảng giữ đúng 17 hạng mục đánh số 1–17 mà không bỏ sót bất kỳ dòng nào). Ngoài ra, `Fix1` chỉ chỉnh lại dữ liệu giả lập của các bài test mới thuộc Phase F (`PublicJobsPages.test.tsx` và `App.test.tsx` từ `page: 0 -> 1`, `/5 -> /100`, mô tả công ty giả lập).

| # | Tệp Kiểm thử | Tên Bài Test (`it(...)`) & Dải Dòng | Assertion Cũ | Assertion Mới | Lý do Thiết kế & Xác nhận `develop` |
|---|---|---|---|---|---|
| 1 | `frontend/src/App.test.tsx` | Nhóm 10 bài test `HomeSkeleton` / health-on-mount / interim `skillsTab` (`HEAD L64–350`) -> 4 bài test `PublicHomePage` & `/jobs` (`L64–259`) | Kiểm `app-title`, `backend-status-badge` tự gọi `/api/v1/health` khi mount, `HomeSkeleton` & nút `"Hồ sơ năng lực"` trên `/` | Kiểm `PublicTopBar`, ô tìm kiếm `"Tìm theo vị trí hoặc tên doanh nghiệp..."`, `"Việc làm mới nhất"`, `"Sắp hết hạn"`, lỗi 503 + thử lại trên `PublicHomePage`, `/jobs` không có form mật khẩu, và `details.rj-dev-tools` chỉ gọi health khi mở | Route `/` đổi từ `HomeSkeleton` sang `PublicHomePage` (Round A2). Toàn bộ test bảo mật `401/403/StrictMode/Bearer` (`L261–616`) giữ nguyên 100%. |
| 2 | `frontend/src/features/identity/__tests__/RoleHomes.test.tsx` | `renders CandidateSkillsPage wrapped in RoleHomeLayout with shared page container` (`L826–839`) | `expect(container.querySelector('aside.rj-sidebar')).toBeInTheDocument()` | `expect(container.querySelector('nav.rj-topnav')).toBeInTheDocument()`, `expect(container.querySelector('aside.rj-sidebar')).not.toBeInTheDocument()`, và `await screen.findByText(/Chưa có kỹ năng nào/i)` | Quyết định D2 / Điều kiện 1: `CANDIDATE` dùng `TopNav` trên desktop thay vì sidebar trái; giữ nguyên kiểm tra `h1` và nhãn vai trò. |
| 3 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `toggles desktop sidebar collapse/expand with aria-expanded, aria-controls, and Vietnamese labels` (`L610–641`) | Render `SharedAppLayout` với fixture `createUser('CANDIDATE')` tại `/candidate` | Đổi fixture sang `createUser('HR')` tại `/hr` (`roleBadgeClass="rj-role-hr"`, `roleIcon="building"`) | `ConsoleSidebar` chỉ áp dụng cho `HR/STAFF/MENTOR/ADMIN` (D2); giữ nguyên toàn bộ assertion `aria-expanded`, `aria-controls`, `is-expanded`/`is-collapsed`. |
| 4 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `persists desktop sidebar preference in localStorage only on user toggle and never on mount or theme toggle` (`L643–679`) | Fixture `CANDIDATE` tại `/candidate` | Đổi fixture sang `HR` tại `/hr` | D2 (`ConsoleSidebar` chuyển sang role console); giữ nguyên toàn bộ assertion `localStorage` và `ThemeSwitch`. |
| 5 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `falls back cleanly to viewport defaults when localStorage throws SecurityError/QuotaExceededError` (`L706–740`) | Fixture `CANDIDATE` tại `/candidate` | Đổi fixture sang `HR` tại `/hr` | D2 (`ConsoleSidebar`); giữ nguyên toàn bộ assertion fallback `1024px` khi `localStorage` lỗi. |
| 6 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `renders M1a sidebar toggle as icon-only button with hover/focus tooltip and Escape dismiss in both expanded and collapsed states` (`L742–805`) | Fixture `CANDIDATE` tại `/candidate` | Đổi fixture sang `HR` tại `/hr` | D2 (`ConsoleSidebar`); giữ nguyên toàn bộ assertion tooltip `Escape`/hover/focus. |
| 7 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `shows collapsed tooltip on hover and keyboard focus, dismisses on Escape without trapping focus, and shows Sắp ra mắt tooltip on disabled hover` (`L807–859`) | Fixture `CANDIDATE`, kiểm link `'Hồ sơ'` và mục khóa `'Trợ lý AI — Sắp ra mắt'` | Đổi fixture sang `HR` (`/hr`), kiểm link `'Công ty'` và mục khóa `'JD — Sắp ra mắt'` | D2 (`ConsoleSidebar`); giữ nguyên cơ chế tooltip `aria-describedby`, `Escape`, `blur`, và `"Sắp ra mắt"`. |
| 8 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `clears collapsed tooltip on programmatic Back/Forward navigation and keeps it closed when returning` (`L861–901`) | Fixture `CANDIDATE` (`/candidate/jobs/2` -> `/1`), tooltip `'Hồ sơ'` | Đổi fixture sang `HR` (`/hr/applications/2` -> `/1`), tooltip `'Công ty'` | D2 (`ConsoleSidebar`); giữ nguyên assertion xóa tooltip khi điều hướng lịch sử Back/Forward. |
| 9 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `clears collapsed tooltip on Back/Forward navigation with search and hash changes on the same pathname` (`L903–978`) | Fixture `CANDIDATE` (`/candidate/jobs/1?tab=...`), `'Việc làm'` & `'Hồ sơ'` | Đổi fixture sang `HR` (`/hr/applications/1?tab=...`), `'Tuyển dụng'` & `'Công ty'` | D2 (`ConsoleSidebar`); giữ nguyên assertion `aria-current="page"` và xóa tooltip khi đổi query/hash. |
| 10 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `clears collapsed tooltip on viewport resize across 1024px -> 1440px -> 1024px` (`L980–1020`) | Fixture `CANDIDATE` tại `/candidate`, link `'Hồ sơ'` | Đổi fixture sang `HR` tại `/hr`, link `'Công ty'` | D2 (`ConsoleSidebar`); giữ nguyên assertion xóa tooltip khi đổi kích thước màn hình. |
| 11 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `opens drawer from header trigger, traps Tab/Shift+Tab, locks body scroll, closes on Escape/backdrop/navigation, and returns focus` (`L1024–1109`) | Fixture `CANDIDATE` (`/candidate`), cuối link `'Thực tập IOC'`, điều hướng `'Hồ sơ'` -> `/candidate/skills` | Đổi fixture sang `HR` (`/hr`), cuối link `'Tuyển dụng'`, điều hướng `'Công ty'` -> `/hr/company` | D2 (`ConsoleSidebar` drawer; riêng mobile nav của ứng viên đã có `18` test riêng tại `CandidateShellNav.test.tsx`); giữ nguyên bẫy focus & `useScrollLock`. |
| 12 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `keeps mobile drawer closed across Back/Forward navigation on shared parameterized routes` (`L1111–1166`) | Fixture `CANDIDATE` (`/candidate/jobs/1 <-> /2`) | Đổi fixture sang `HR` (`/hr/applications/1 <-> /2`) | D2 (`ConsoleSidebar` drawer); giữ nguyên assertion đóng drawer khi Back/Forward. |
| 13 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `closes mobile drawer and keeps it closed across Back/Forward navigation with search and hash changes on the same pathname` (`L1168–1229`) | Fixture `CANDIDATE` (`/candidate/jobs/1?tab=...`) | Đổi fixture sang `HR` (`/hr/applications/1?tab=...`) | D2 (`ConsoleSidebar` drawer); giữ nguyên assertion đóng drawer khi đổi search/hash. |
| 14 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `yields Tab trap and Escape to a portaled aria-modal dialog when mobile drawer and dialog are open simultaneously` (`L1231–1298`) | Fixture `CANDIDATE` tại `/candidate` | Đổi fixture sang `HR` tại `/hr` | D2 (`ConsoleSidebar` drawer + modal portal); giữ nguyên assertion ưu tiên dialog trên cùng. |
| 15 | `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | 3 bài test shell cố định trong `Explicit Logout Clearing`: `bypasses startViewTransition...` (`L1448–1511`), `cascades sidebar items...` (`L1513–1544`), `keeps header, sidebar, and sidebar link focus...` (`L1546–1599`) | Dùng `CANDIDATE` (`/candidate` -> `/candidate/skills`, `'Hồ sơ'`, `'Hồ sơ năng lực'`) để kiểm `aside.rj-sidebar` khi logout, cascade item, và giữ focus link khi chuyển route | Dùng `HR` (`/hr` -> `/hr/recruitment`, `'Tuyển dụng'`, `'Quản lý quy trình tuyển dụng'`, mock phân trang `{ items: [] }`) để kiểm `aside.rj-sidebar` | D2 (`ConsoleSidebar` gắn với role console `HR`); giữ nguyên 100% assertion `startViewTransition`, cascade 1 lần, và giữ nguyên tham chiếu DOM/focus qua chuyển trang. |
| 16 | `frontend/src/features/recruitment/__tests__/MyApplicationsPage.test.tsx` | `clarifies paginated/filtered metric labels and stops replaying card stagger after pagination or filter` (`L272–276`) | Chọn lọc trạng thái qua `<Select />`: `getByRole('combobox', { name: /Lọc theo trạng thái/i })` và `findByRole('option', { name: 'Phỏng vấn' })` | Chọn lọc qua tab Option 1: `getByRole('tablist', { name: /Lọc theo trạng thái đơn ứng tuyển/i })`, `getByRole('tab', { name: 'Phỏng vấn' })`, kiểm `aria-selected="true"` và không chứa chữ số giả | Option 1 + Gate A2 Condition 5 chuyển lọc trạng thái từ `<Select>` sang underline tabs không có số đếm giả; giữ nguyên assertion gọi API và tắt stagger. |
| 17 | `frontend/src/features/recruitment/__tests__/MyApplicationsPage.test.tsx` | `renders unfiltered empty state, filtered empty state reset, and error retry` (`L330–333`) | Mở `combobox` `Lọc theo trạng thái` và chọn `option` `'Nhận việc'` | Bấm `tab` `'Nhận việc'` trong `tablist` `Lọc theo trạng thái đơn ứng tuyển` và kiểm `aria-selected="true"` | Option 1 thay thế `<Select>` bằng tab trạng thái; giữ nguyên toàn bộ assertion trạng thái lỗi, rỗng, và nút `'Xem tất cả trạng thái'`. |

---

## 5. Mục Chưa Xác minh / Chưa Chụp ảnh (`NOT VERIFIED / NOT CAPTURED`)

Tuân thủ nguyên tắc trung thực tuyệt đối của Quy tắc `04-honest-verification`:

1. **Kiểm tra đa độ rộng và ảnh chụp `/browser` cho GATE B2 R2**: `NOT VERIFIED` / `NOT CAPTURED` ở cổng GATE B2 R2. Các phép đo thực tế trên trình duyệt thật (kiểm tra `scrollWidth <= innerWidth` tại `375, 768, 1024` mở/thu gọn, `1280, 1440, 1536, 1920px` cả sáng/tối, zoom `200%`, chiều cao `TopNav <= 58px`, bảng Staff/HR `0px` cuộn ngang, vòng phỏng vấn không cắt `154px/238px`, nút chạm `>= 44px` dưới `1024px`, vòng focus nút `"Thêm"`, tab `/login` 1 dòng, tương tác chuột/bàn phím/form thật, và ảnh chụp so sánh trước/sau) được chuyển sang **đợt kiểm tra `/browser` đầy đủ ở Phase 4** (do Parent điều phối) sau khi tối ưu CSS ở Phase 3.
2. **Số đếm chi tiết `159` password logins và `57` SSO sign-ins trong `e2e/run-all.mjs`**: `NOT VERIFIED` từ stdout của `run-all.mjs` (runner E2E hiện không in hai bộ đếm này ra console; thực nghiệm sau khi chạy `32/32` suites chỉ đo được `RATE_LIMIT_MATCHES=0` trên `5484` dòng log `rikkei-backend` và `50` bản ghi `used_sso_tickets` trong bảng DB).
3. **Các lưu ý mức độ Medium/Low từ `Reviewer R2` (xử lý hoặc ghi nhận rõ ở Phase 3 / Phase 4)**:
   - **Tổng CSS chunks gzip (`45.83 KiB` / `~46.92 kB` SI) so với ngưỡng `30 kB`**: Entry CSS `19.26 kB` Vite (`18.90 KiB` Node) đạt `<= 30 kB`, nhưng tổng cộng dồn cả 11 CSS chunks lazy-load vượt `30 kB` và được đưa vào mục tiêu tối ưu CSS ở Phase 3.
   - **Trang biên `?page=999` trên `PublicJobsPage.tsx`**: Khi sửa URL thủ công vượt `totalPages`, trang rơi vào `<EmptyState>` do `items.length === 0` mà chưa kèm nút quay về Trang 1 (mức Low, xem xét bổ sung trong Phase 3).
   - **`MustChangePasswordFilter.ALLOW_LIST` chưa liệt kê `/api/api-docs.yaml/**`**: Tài khoản `mustChangePassword=true` gửi Bearer token trực tiếp tới `/api/api-docs.yaml/public-jobs` sẽ nhận `403 MUST_CHANGE_PASSWORD` (mức Low; người dùng ẩn danh và Swagger UI JSON `/api/api-docs/public-jobs` không bị ảnh hưởng; `identity/**` nằm ngoài phạm vi sửa của Round A2).
   - **20 lần chạy Vitest liên tiếp (`--reporter=verbose`) và `./check.sh` / `.\check.ps1` 26/26 đồng nhất**: Thuộc cổng chốt **Phase 4** sau khi hoàn tất toàn bộ các lát cắt Phase 3 (`NOT VERIFIED` ở thời điểm snapshot GATE B2 R2, dù các lệnh đơn lẻ đã chạy và xanh 100%).

---

## 6. Lệnh Xác minh Tài liệu & Cấu hình Sau Khi Cập nhật

Thực thi tại thư mục gốc repository sau lần chỉnh sửa cuối cùng:

```bash
npx --yes markdownlint-cli2@0.24.0 docs/uiux-redesign/GATE_B2_EVIDENCE.md docs/uiux-redesign/PHASE0_ACK.md
npx --yes --package cspell@10.4.1 --package @cspell/dict-vi-vn@3.0.7 cspell "docs/uiux-redesign/GATE_B2_EVIDENCE.md" "docs/uiux-redesign/PHASE0_ACK.md"
node scripts/sync-agent-config.mjs --check
node scripts/validate-agent-config.mjs
```
