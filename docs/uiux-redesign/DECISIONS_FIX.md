# Quyết định Thiết kế & Kiến trúc — Round UIUX-REDESIGN FIX (`DECISIONS_FIX.md`)

- **Ngày chốt**: `2026-12-06`
- **Cơ sở mã nguồn**: `feature/uiux-compact-scale @ 816a7d0` (`[skip-interview]` — nhóm chuyên gia tự quyết, ghi nhận đầy đủ phương án và lý do)
- **Tài liệu liên quan**:
  - `docs/uiux-redesign/ROUTE_AUDIT_FIX.md` (kiểm toán trung thực Old vs Current ở chế độ grayscale cho toàn bộ 34 tuyến trong `App.tsx`)
  - `docs/uiux-redesign/RESEARCH_FIX.md` (nghiên cứu mẫu ATS & Console: Ashby, Greenhouse/Lever, Linear, Stripe, Vercel, Retool, Carbon, Polaris, shadcn/ui)
  - `docs/uiux-redesign/prototypes/fix/index.html` & `side-by-side.html` (25 tệp HTML nguyên mẫu tự chứa, font cục bộ, bật tắt Light/Dark & Grayscale)

---

## Phần 1. Quyết định Kỹ thuật Sửa Lỗi (F1–F10)

| Mã lỗi | Quyết định chuyên môn | Phương án thay thế đã cân nhắc | Lý do & Ràng buộc bảo vệ |
|---|---|---|---|
| **F1** | Khôi phục đầy đủ quy tắc hộp nút-thẻ tương tác cho `.ds-candidate-item` trong `staffDataSync.css` (`background`, `border`, `border-radius`, `padding`, `appearance: none`, `:hover`, `.is-selected` dùng `linear-gradient` composited + `--rj-transition-hover` + `prefers-reduced-motion`). | Thay `<button className="ds-candidate-item">` bằng `.rj-btn` hoặc `.rj-surface-card`. | Giữ nguyên hook `.ds-candidate-item` giúp không phá vỡ test hiện hữu và đảm bảo độ tương phản chữ phụ `>= 4.5:1` trên cả Light và Dark mode. |
| **F2** | Thêm kiểm tra tràn số nguyên 32-bit `(long) (page - 1) * size > Integer.MAX_VALUE` trong `PublicJobService.searchJobs`, trả về `400 VALIDATION_ERROR`; trên UI `/jobs?page=300000000`, hiển thị thông báo tiếng Việt thân thiện kèm nút `"Về trang 1"`. Các endpoint phân trang khác có cùng pattern (`staff/sync-runs`, `staff/external-records`, `staff/sync/candidates`, `hr/jobs`, `me/applications`, `hr/jobs/{jobId}/applications`, `staff/applications`) chỉ **báo cáo**, không sửa ngoài phạm vi F2. | Đặt ngưỡng cứng `page <= 10000`. | Kiểm tra theo `(long)(page - 1) * size > Integer.MAX_VALUE` khớp chính xác biên Hibernate/PostgreSQL `setFirstResult(int)` (`size=50`: `page=42949673` hợp lệ `200`, `page=42949674` trả `400`). |
| **F3** | Đổi tiêu đề panel 5 việc và `<option value="deadline_asc">` từ `"Sắp hết hạn"` sang `"Hạn nộp gần nhất"`; làm rõ con số hero là `"vị trí hết hạn trong 7 ngày"`. | Đổi truy vấn API để lọc `<= 7 ngày` cho panel. | Quy định Round FIX cấm thay đổi hợp đồng API; đổi nhãn trung thực phản ánh đúng hành vi `deadline_asc` và loại bỏ mâu thuẫn khi count 7 ngày = 0. |
| **F4** | Gán tường minh `color: var(--rj-color-text-muted)` cho wrapper biểu tượng kính lúp trong `#cand-hero-job-search` trên `CandidateHomePage`. | Ghi đè màu chung cho toàn bộ `input` trong `.rj-cand-hero`. | Cô lập chính xác nguyên nhân kế thừa màu trắng `--rj-brand-mark-contrast` từ hero cha, bảo đảm tỷ lệ tương phản `>= 3:1` (UI) trên nền input sáng và tối. |
| **F5** | Thay `.rj-row` (`flex-wrap: wrap`) trong `PublicTopBar` bằng `.rj-pub-topbar-actions` (`flex-wrap: nowrap`), ẩn `.rj-pub-brand-text` dưới `380px` (giữ `<BrandMark />` + `aria-label`, `"Việc làm"`, `ThemeSwitch`, `"Đăng nhập"`/`"Trang cá nhân"` trên 1 hàng `<= 64px`, chạm `>= 44x44px`); rút gọn placeholder thành `"Tìm vị trí, công ty..."`. | Thu gọn chữ nút `"Trang cá nhân"` thành icon. | Bảo toàn nguyên văn nhãn `"Trang cá nhân"` theo quy tắc điều hướng và trung thực với 2 trường API tìm kiếm thực sự (`title`, `companyName`). |
| **F6** | Nâng `.rec-card-stepper-node` lên `font-size: var(--rj-text-xs)` (`max(0.75rem, 12px)`) và kích thước vòng `1.375rem` trong `recruitment.css`. | Giữ `0.6875rem` trên desktop. | Đáp ứng cứng ngưỡng sàn `12px` ở cả desktop (`87.5%` root) và mobile (`100%` root). |
| **F7** | Khi `isPageOutOfRange && totalItems > 0` trên `/jobs`, hiển thị tổng thật (ví dụ `"Trang X vượt quá Y trang (Z vị trí đang mở)"`) thay vì `"Hiển thị 0 vị trí đang mở"`. | Hiển thị chuỗi rỗng. | Trung thực với dữ liệu API (`totalItems`) theo Quyết định D4. |
| **F8** | Xác nhận đây là lỗi **CŨ** từ `816a7d0` (`--rj-density-nav-item-min-h: 36px` tại `768px`, chỉ nâng lên `44px` dưới `767px`). Mở rộng `@media (max-width: 1023px), (pointer: coarse)` nâng `--rj-density-nav-item-min-h` thành `2.75rem` (`44px`). | Chỉ sửa riêng `.rj-sidebar.is-collapsed`. | Sửa đồng bộ cho toàn bộ liên kết điều hướng bảng điều khiển dưới `1024px` hoặc màn hình cảm ứng trong khi giữ nguyên `36px` cho desktop `>= 1024px` (`pointer: fine`). |
| **F9** | Phân loại đầy đủ `95` lớp từ `uiux_cssloss.mjs` + `32` lớp `noRule`: sửa `2` lớp hỏng thực sự (`ds-candidate-item` tại F1 và `gap-readiness` trong `JobDetailPanel.tsx:207` thiếu `.rj-badge`), giữ kiểm tra tự động `nativeControlStylingContract.test.ts` (không xóa CSS của lớp đang render dù vượt 30 kB gzip — báo cáo trung thực nếu vượt). | Xóa các quy tắc ít dùng để ép CSS `<= 30 kB`. | Tuân thủ tuyệt đối `PROMPT_UIREDESIGN_FIX_EN.txt` dòng 28: ưu tiên sự nguyên vẹn giao diện hơn chỉ tiêu nén khi hai yếu tố xung đột. |
| **F10** | Điều chỉnh độ rộng cột tại `1440px` & `1536px` (bao gồm `.rj-staff-grid` ở `/staff`) để tên vị trí, email và tên ứng viên vừa khung không cuộn ngang trong bảng; đồng thời tạo `TruncatedCellText` mở tooltip `role="tooltip"` qua portal `document.body` **chỉ khi hover hoặc keyboard focus** (đóng bằng `Escape`). | Render sẵn `<span>` ẩn chứa full text trong bảng hoặc chỉ dùng HTML `title`. | `title` không mở được bằng bàn phím; `<span>` ẩn trong `<main>` sẽ làm gãy `within(main).getByText('an@rikkeijobs.test')` trong `StaffApplicationsPage.test.tsx:94`. |

---

## Phần 2. Phạm vi & Nguyên tắc Kiến trúc Giao diện Bảng điều khiển

### 2.1 Mở rộng phạm vi từ Kiểm toán Grayscale (`ROUTE_AUDIT_FIX.md`)

- **14 tuyến Console gốc + 2 tuyến con**: `/hr`, `/hr/company`, `/hr/recruitment`, `/hr/jobs/:jobId/applications`, `/hr/applications/:id`, `/staff`, `/staff/applications`, `/staff/applications/:id`, `/staff/data-sync`, `/mentor`, `/mentor/evaluations`, `/mentor/evaluations/new`, `/mentor/evaluations/:id`, `/admin`, `/admin/ai-config`, `/admin/ai-logs`.
- **7+1 tuyến ngoài danh sách 14 gia nhập bắt buộc (vì kiểm toán grayscale kết luận `essentially unchanged`)**:
  1. `/login` (`LoginPage`)
  2. `/sso-callback` (`SsoCallbackPage`)
  3. `/forgot-password` (`ForgotPasswordPage`)
  4. `/reset-password` & `/reset-password/:token` (`ResetPasswordPage`)
  5. `/change-password` (`ChangePasswordPage`)
  6. `/403` (`ForbiddenPage`)
  7. `/candidate/applications/:id` -> `/candidate/applications?id=...` (`ApplicationDetailView`)
  8. `/candidate/gap-analysis` trạng thái chưa chọn mục tiêu `!target` (`GapAnalysisSection` — `candidate-gap-analysis-empty.html`)
- **Tổng cộng**: **24 tuyến** (bao gồm trạng thái rỗng `!target` của `/candidate/gap-analysis`) được tái cấu trúc giao diện trong Part 2; giữ nguyên các trạng thái/tuyến Public & Candidate mới thực sự từ Round A2 (chỉ áp dụng sửa lỗi F2–F7, F9).

### 2.2 Năm nguyên tắc cố định

1. **Loại bỏ hoàn toàn hero `"Chào mừng..."` và khối `.rj-cand-next-box` xếp chồng** trên `/hr`, `/staff`, `/mentor`, `/admin`; thay bằng **Command Header** (`kicker`, `h1`, trạng thái thực, CTA chính/phụ cùng hàng) + **Hairline KPI Ribbon** (3–4 chỉ số từ DTO thật) + khu vực tác vụ trực tiếp.
2. **Không thêm cột trái phụ `240–300px` cạnh sidebar `245px` trên bảng rộng** (`/staff/applications`, `/hr/recruitment`): dùng thanh công cụ & dải chọn ngang phía trên bảng để bảo vệ chiều rộng bảng ở `1440px` / `1536px` (`0px` cuộn ngang nội bộ).
3. **Không đếm giả trên tab (Quyết định D4)**: Chỉ hiển thị tổng từ API (`PageResponse.totalItems`); không tự đếm trang hiện tại để gắn lên tab trạng thái.
4. **Master-Detail Split chỉ dùng khi cột gọn**: Áp dụng cho `/staff/data-sync`, `/hr|staff/applications/:id`, `/mentor/evaluations/:id`, `/admin/ai-config`.
5. **Giữ nguyên các phân vùng trong DOM ban đầu trên Chi tiết hồ sơ**: `InterviewRoundsSection` (kèm vòng 1–2 seeded của đơn #3), `Cover Letter`, và `ApplicationTimeline` luôn được mount cùng lúc trong DOM ban đầu.

---

## Phần 3. Đánh giá Độc lập & So sánh 2 Phương án (5 Luồng Trọng tâm)

Nhóm đã xây dựng 25 tệp HTML nguyên mẫu trong `docs/uiux-redesign/prototypes/fix/` và trải qua 2 vòng đánh giá độc lập (`Independent Design Reviewer`) theo tiêu chí: khác biệt rõ rệt khi bật **Grayscale**, tuân thủ D4/D6/F10, không bóp bảng `< 1000px` ở `1440px`, giữ nguyên toàn bộ DOM & hook kiểm thử.

### 3.1 `/staff/data-sync` (`staff-data-sync-a.html` vs `staff-data-sync-b.html`)

- **Option A — Top Horizontal Searchable Candidate Strip + Parallel 2-Col Workspace (`Tất cả` mặc định)**:
  - *Ưu điểm*: Giữ **tab mặc định là `Tất cả`** (cùng `Bản ghi ngoài`, `Lịch sử lượt chạy`) để tương thích hoàn toàn luồng kiểm thử `StaffDataSyncPage.test.tsx` (`listSyncRuns`, `"Xem chi tiết lỗi lần chạy #77"`, phân trang), đồng thời **phá vỡ hoàn toàn bố cục cũ trong grayscale** bằng cách xoay danh sách ứng viên tìm kiếm thành **Dải ứng viên ngang phía trên** (`.candidate-strip` sử dụng thẻ `.ds-candidate-item` đã khôi phục CSS F1) và đặt **2 cột song song bên dưới** (`.ds-two-col`: bên trái là *Bản ghi ngoài* với nút `"Sửa tay"` gắn trực tiếp trên từng thẻ bản ghi + expandable payload/lịch sử sửa; bên phải là *Lịch sử lượt chạy* với `<select>` lọc trạng thái và `<select>` lọc ứng viên thay vì ô text).
  - *Vá sau review*: Xóa bỏ nút chết `"Đồng bộ toàn bộ nguồn"` ở header và xóa bộ lọc nguồn không có trên API; bổ sung `kpi-ribbon` 3 chỉ số thật (`Tổng ứng viên`, `Tổng lượt đồng bộ`, `Lượt đồng bộ gần nhất`).
- **Option B — Top Health Strip + 2-Tab Console (Dropdown ứng viên)**:
  - *Ưu điểm*: Thanh chỉ số phía trên rõ ràng.
  - *Nhược điểm*: Loại bỏ danh sách ứng viên tìm kiếm trực tiếp và quy tắc F1 của `.ds-candidate-item`, tổng số nguồn dễ gây hiểu nhầm dữ liệu tổng hợp.
- **Kết luận**: **Chọn Option A** (Top Candidate Strip + Parallel 2-Col Workspace dưới tab mặc định `Tất cả`).

### 3.2 `/staff/applications` (`staff-applications-a.html` vs `staff-applications-b.html`)

- **Option A — Unified Docked Filter Toolbar + Attached Segmented Tabs + Full-Width Table**:
  - *Ưu điểm*: Hợp nhất tab trạng thái (không đếm giả D4), thanh lọc 1 hàng có `.rec-error-slot`, và bảng 8 cột (`rec-dense-table`) vào một khối `ws-panel` liền mạch, tối đa chiều rộng tại `1440px`/`1536px` (`0px` cuộn ngang).
  - *Nhược điểm*: Ít khoảng trống giữa bộ lọc và bảng hơn kiểu thẻ rời, nhưng lại đúng chuẩn console mật độ cao (Stripe/Linear).
- **Option B — Summary Strip + Collapsible Filter Panel + 9-Column Grid**:
  - *Ưu điểm*: Có dải tóm tắt bộ lọc đang bật.
  - *Nhược điểm*: Ẩn bộ lọc sau nút bật/tắt làm tăng thao tác và tách Email thành cột thứ 9 làm hẹp chiều rộng cột vị trí (F10).
- **Kết luận**: **Chọn Option A**.

### 3.3 `/hr/recruitment` & `/hr/jobs/:jobId/applications` (`hr-recruitment-a.html` vs `hr-recruitment-b.html`)

- **Option A — Horizontal Scrollable Job Switcher Strip + Docked Status Tabs + Full-Width Table**:
  - *Ưu điểm*: Giữ danh sách tin tuyển dụng hiển thị trực tiếp (`job-pill-card` kèm trạng thái & hạn nộp) nhưng xoay thành dải ngang phía trên, giải phóng hoàn toàn cột trái để bảng ứng viên trải hết chiều rộng; tương thích `HrRecruitmentPage.test.tsx`.
  - *Nhược điểm*: Khi có nhiều tin, người dùng cuộn ngang trong dải `job-strip`.
- **Option B — Single-Line Job Dropdown + Context Ribbon**:
  - *Ưu điểm*: Gọn theo chiều dọc.
  - *Nhược điểm*: Ẩn danh sách tin vào `<select>`, làm giảm khả năng chuyển đổi nhanh và đối chiếu trạng thái các tin.
- **Kết luận**: **Chọn Option A**.

### 3.4 `/hr/applications/:id` & `/staff/applications/:id` (`application-detail-a.html` vs `application-detail-b.html`)

- **Option A — Linear Two-Column Inspector Workspace**:
  - *Ưu điểm*: Sticky Command Header + dải tiến độ 5 bước nằm ngang toàn chiều rộng + khối chính bên trái (`InterviewRoundsSection`, `Thư giới thiệu`, `Lịch sử trạng thái` đều mount trong DOM ban đầu) song song với **Right Sticky Metadata Inspector** (`320px`: độ phù hợp năng lực, email, ngày nộp, trạng thái `canSendOffer`). Khác biệt cấu trúc rõ rệt trong grayscale.
  - *Nhược điểm & Vá sau review*: Bảng Rounds 7 cột trong cột trái (`~839px` tại `1440px`) dễ bị cắt chữ — đã gộp thành **5 cột gọn** (`Vòng & Lịch hẹn`, `Người phỏng vấn`, `Kết quả & Điểm`, `Ghi chú`, `Cập nhật`), bảo toàn `.rec-rounds-table`, `.rec-cell-ellipsis` và `title`.
- **Option B — Full-Width Rounds Matrix + 50/50 Split Footer**:
  - *Ưu điểm*: Bảng Rounds rộng 100%.
  - *Nhược điểm*: Cấu trúc giữa và dưới gần như trùng với bố cục `after/` khi chuyển sang grayscale.
- **Kết luận**: **Chọn Option A** (đã tối ưu 5 cột bảng Rounds).

### 3.5 `/admin/ai-config` (`admin-ai-config-a.html` vs `admin-ai-config-b.html`)

- **Option A — Two-Column Anchored Settings Console (Stripe/Vercel style)**:
  - *Ưu điểm*: Cột trái `220px` gồm mục lục neo 3 phần + thẻ tóm tắt trạng thái hiệu lực (`Provider`, `Model`, `Phiên bản`, `Che PII`); cột phải chia 3 phân vùng rõ ràng (`1. Nhà cung cấp & Mô hình`, `2. Tham số suy luận & Hạn mức UTC`, `3. Công tắc vận hành & Chính sách che PII`) kèm thanh thao tác dính đáy (`sticky-action-bar`). Khắc phục hoàn toàn lỗi "y hệt bố cục cũ" của `after/admin/ai-config`.
  - *Nhược điểm & Vá sau review*: Đã chỉnh `temperature` về `0..1` (`step="0.01"`), đổi tên người sửa thành `Tài khoản #<updatedBy>`, bổ sung `datalist#ai-models` và hint kiểm tra hợp lệ.
- **Option B — Top Status Banner + Compact Parameter Matrix**:
  - *Ưu điểm*: Dễ quét tham số trên 1 màn.
  - *Nhược điểm*: Thiếu khung giải thích chính sách che PII (`[EMAIL]`, `[PHONE]`, `[ID]`) và quy tắc hạn mức UTC.
- **Kết luận**: **Chọn Option A**.

---

## Phần 4. Quyết định Thiết kế cho 13 Màn hình Còn lại (Console & Tuyến Non-14)

| Tuyến | Mẫu Prototype | Mô hình bố cục mới & Thay đổi cấu trúc trong Grayscale | Dữ liệu DTO thật ánh xạ |
|---|---|---|---|
| `/hr` | `hr-home.html` | **Company Command Desk**: Command Header + 4-KPI Ribbon (`Tin tuyển dụng`, `Tin đang mở (trang 1)`, `Hồ sơ hoàn thiện %` + thanh tiến độ Emerald, `Mục cần bổ sung`) + `65/35` (bảng tin tuyển dụng bên trái, `.rj-role-async-slot.rj-hr-company-slot` & lộ trình bên phải) + `.rj-account-card-secondary` gọn có link `"Đổi mật khẩu"` (`/change-password`). | `CompanyProfile`, `PageResponse<HrJobSummaryResponse>` |
| `/hr/company` | `hr-company.html` | **Top Identity Strip + Split Settings Sheet**: Dải định danh & MST cố định toàn chiều rộng ở trên (`kpi-ribbon`, `data-testid="company-tax-code"`) + bố cục `2-col` phía dưới gồm Logo Drop Zone bên trái và Biểu mẫu 3 phân vùng liền footer bên phải. | `CompanyProfile` |
| `/staff` | `staff-home.html` | **Operations Control Tower**: Command Header + 4-KPI Ribbon + `65/35` (bảng 5 hồ sơ gần nhất mở rộng cột vị trí cho F10 bên trái; `.rj-role-async-slot.rj-staff-positions-slot` hiển thị nhãn tiếng Việt vị trí mục tiêu chuẩn bên phải) + `.rj-account-card-secondary` có link `"Đổi mật khẩu"`. | `StaffApplicationSummaryResponse`, `SyncRunResponse`, `TargetPosition[]` |
| `/mentor` | `mentor-home.html` | **Grading Queue Workspace (Airy)**: Command Header + 3-KPI Ribbon (`Thực tập cần chấm`, `Phỏng vấn cần chấm`, `Mẫu phiếu hiệu lực`) + `62/38` (bảng hàng đợi ưu tiên bên trái, `.rj-role-async-slot.rj-mentor-templates-slot` dùng nhãn tiếng Việt `Thực tập` / `Phỏng vấn` bên phải) + `.rj-account-card-secondary`. | `MentorEvaluationTasksResponse`, `EvaluationTemplate[]` |
| `/mentor/evaluations` | `mentor-evaluations.html` | **Task Inbox & Rubric Queue**: Command Header + 2-KPI Queue Summary Ribbon + `docked-tabs` (`Thực tập (IOC)` / `Phỏng vấn`) gắn liền bộ lọc Batch (chỉ hiện trong tab Thực tập) và bảng nhiệm vụ. | `MentorEvaluationTasksResponse`, `MentorEvaluationTask` |
| `/mentor/evaluations/new` & `:id` | `mentor-evaluation-form.html` | **Focused Split Grading Studio**: Action Bar dính trên + CSS Grid `.me-workspace-grid` giữ đúng thứ tự DOM `.me-template-picker` đứng **trước** `.me-candidate-summary`, trước `.me-scoring-panel` (`.me-workspace-meta` -> `.me-criteria-list` -> `.me-criterion`), hiển thị trực quan cột đối chiếu bên trái trên desktop + thanh `Lưu nháp` / `Nộp phiếu` dính đáy. | `EvaluationResponse`, `EvaluationTemplate`, `MentorCandidateSummaryResponse` |
| `/admin` | `admin-home.html` | **AI Operations Overview**: Command Header + 3-KPI Ribbon (`Provider AI đang bật`, `Tổng lượt gọi 30 ngày`, `Tỷ lệ thành công %`) + `50/50` (`.rj-role-async-slot.rj-admin-config-slot` & `.rj-admin-usage-slot` dùng 100% nhãn tiếng Việt `Google Gemini`, `Gợi ý việc làm`, `Góp ý CV`, `Luyện phỏng vấn`, `Trò chuyện`) + `.rj-account-card-secondary`. | `AiConfig`, `AiUsageSummary` |
| `/admin/ai-logs` | `admin-ai-logs.html` | **Telemetry & Audit Viewer**: Command Header + `.ai-logs-summary-bar` 3-KPI Telemetry Strip (`Tổng bản ghi khớp` từ `AiLogPage.total`; `Thành công / Lỗi / Chặn` tính từ `AiUsageSummary` theo khung ngày UTC đang lọc; khoảng ngày UTC) + Biểu đồ `.ai-usage-chart-wrap` thu gọn được (`UsageChart` bảo toàn ngưỡng `>= 12px` trên desktop) + Thanh lọc 1 hàng gắn liền bảng kiểm toán 8 cột `tabular-nums` + Modal `AiLogDetail`. | `AiLogPage`, `AiUsageSummary`, `AiLog` |
| `/login` | `auth-login.html` | **Top Brand Bar + Reversed Elevated Form + Obsidian Showcase**: Thanh header trên + đảo cột Form Elevated sang trái (giữ `.rj-tab-indicator`, nhãn input `"Mã vé đăng nhập từ LMS"`, `details.rj-dev-tools` đóng mặc định, 2 tab LMS/Doanh nghiệp & copy `round_b`), đặt Dark Obsidian Showcase + `CompetencyRadarVisual` (`viewBox="0 0 480 320"`, đúng 6 nhãn `GROUP_LABELS` thật và caption chuẩn) sang phải. | Auth login / LMS ticket flows |
| `/forgot-password`, `/reset-password`, `/sso-callback`, `/change-password` | `auth-flow.html` | **Focused Centered Workflow Shell**: Thay `58/42` lặp lại bằng Top Brand Header + Thanh 3 bước nằm ngang (`auth-stepper-bar`) + 1 thẻ nâng trung tâm (`44rem`). | Password recovery, reset, SSO ticket, forced password change |
| `/403` | `forbidden-403.html` | **Structured Access-Denied Diagnostic Strip**: Thanh cảnh báo đầu (`403` tách badge riêng, không lộ enum thô `(CANDIDATE)`) + Lưới chẩn đoán 3 cột (`Vai trò hiện tại`: `"Ứng viên"`, `Không gian được cấp phép`, `Nguyên nhân từ chối`) + Footer 2 nút điều hướng. | `useAuth()` user role, `getRoleHomePath()` |
| `/candidate/applications?id=...` | `candidate-application-detail.html` | **TopNav (D2) + Sticky Dossier Header + Full-Width 5-Step Band + 62/38 Workspace**: Horizontal `TopNav` (không sidebar trái), thanh tiêu đề đơn đính nút `Tải CV` & `Rút hồ sơ` (`aria-describedby`), dải 5 bước toàn chiều rộng, và 62/38 Thư giới thiệu / Lịch sử xử lý. | `ApplicationDetailResponse` |
| `/candidate/gap-analysis` (`!target`) | `candidate-gap-analysis-empty.html` | **Quick-Select Target Position Grid**: Khi chưa chọn mục tiêu (`!target`), hiển thị lưới thẻ chọn nhanh vị trí mục tiêu lấy **duy nhất từ `positions` của `fetchTargetPositions`** bên dưới tiêu đề trống thay vì hộp nét đứt đơn điệu. | `TargetPosition[]` (`fetchTargetPositions`) |

---

## Phần 5. Kiểm kê Tác động Kiểm thử & Ràng buộc Bất biến (Trước khi Triển khai `P2-Impl`)

### 5.1 Bất biến KHÔNG ĐƯỢC PHÁ VỠ

- `frontend/src/features/identity/__tests__/accessibility_wcag.test.tsx`: các dòng `356–400`, `429–470`, `472–545`.
- `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx`: các dòng `648–684`.
- Toàn bộ kịch bản hành vi `develop`, kiểm tra ổn định tham chiếu DOM khi hydrate bất đồng bộ, role guards, `e2e/*round_b*`, và cơ chế `<ThemeSwitch />` chỉ lưu trong RAM.
- **Check 9 Token Migration (`validate-agent-config.mjs`)**: Toàn bộ mã màu thô (`#hex`, `rgb`, `rgba` ngoài `box-shadow`/`drop-shadow`/`radial-gradient`) xuất hiện trong nguyên mẫu tĩnh `auth-login.html` & `fix.css` **bắt buộc** chuyển thành biến `--rj-*` trong `frontend/src/shared/styles/design-tokens.css` khi `P2-Impl` triển khai vào `frontend/src/**`.

### 5.2 Danh sách Hook & Assertion Cấu trúc Cần Giữ hoặc Cập nhật có Kiểm soát

1. **`RoleHomes.test.tsx` & `SharedAppLayout.test.tsx` (`1488, 1572`)**:
   - Khi xóa `"Chào mừng..."` và `.rj-cand-hero` / `.rj-cand-next-box` trên `/hr`, `/staff`, `/mentor`, `/admin`, cần cập nhật các assertion tìm chuỗi `/Chào mừng/i`, `.rj-cand-hero`, `.rj-cand-next-box`, `.rec-hr-kpi-tile` sang selector/tiêu đề Command Header & KPI Ribbon mới; **bảo toàn 100%** `.rj-role-async-slot.*` (`.rj-hr-company-slot`, `.rj-staff-positions-slot`, `.rj-mentor-templates-slot`, `.rj-admin-config-slot`, `.rj-admin-usage-slot`), `.rj-account-card-secondary` kèm nút `"Đổi mật khẩu"` (`/change-password`), `user.fullName`, role badge, link `/hr/company`, `/hr/recruitment`, số liệu KPI, `role="status"` và kiểm tra ổn định tham chiếu DOM.
2. **`AuthRedesignM4.test.tsx`, `LoginPage.test.tsx`, `ForbiddenPage.test.tsx` (`67, 88–90, 241–244, 251`)**:
   - Trên `/login`: giữ nguyên `CompetencyRadarVisual` (`viewBox="0 0 480 320"`, đúng 6 nhãn `GROUP_LABELS`, caption chuẩn), `details.rj-dev-tools` đóng mặc định, `.rj-tab-indicator`, nhãn input `"Mã vé đăng nhập từ LMS"` (`LoginPage.test.tsx:76`), `h2.rj-story-heading`, 2 tab LMS/Doanh nghiệp; cập nhật `AuthRedesignM4.test.tsx:87–103` (`AuthEditorialLayout` 65/35 cũ nếu bỏ `AuthEditorialLayout`).
   - Trên `/403`: giữ badge `"403"` tách riêng (`ForbiddenPage.test.tsx:67`), không lộ enum thô (`CANDIDATE` v.v., `88–90`), cập nhật selector `.rj-forbidden-card`, `.rj-forbidden-zone-status`, `.rj-forbidden-zone-content`, `.rj-btn-quiet` (`241–251`) sang cấu trúc `diagnostic-strip`.
3. **`StaffApplicationsPage.test.tsx` (`92–104, 353–395, 442–449, 461`)**:
   - Bảo toàn nhãn tab tiếng Việt chính xác (`'Tất cả'`, `'Đã gửi'`, `'Sàng lọc'`, `'Phỏng vấn'`, `'Đề nghị nhận việc'`, `'Nhận việc'`, `'Không đạt'`, `'Đã rút'`), `.rec-dense-table`, `.rec-cell-ellipsis`, `.rec-cell-clamp-2`, `.rec-error-slot`, và **tuyệt đối không** gắn node ẩn trùng text email trong `<main>` để giữ nguyên `within(main).getByText('an@rikkeijobs.test')`.
4. **`HrRecruitmentPage.test.tsx` (`123, 183, 523–538`) & `ApplicationDetailPage.test.tsx` (`434–448, 2447–2452`)**:
   - Bảo toàn `.rj-tabs`, `.rec-round-badge` kèm `<svg class="rj-icon">`, `.rec-dense-table`, `.rec-hr-candidate-cell`, `.rec-rounds-table`, `.rec-cell-ellipsis`, `.rec-date-cell` bọc `.rec-date-cell-time` và `.rec-date-cell-date`, `title` trên các ô cắt chữ, và mount sẵn cả 3 phân vùng trên Application Detail.
5. **`StaffDataSyncPage.test.tsx` (`1193, 1210, 1260–1330`), `MentorEvaluations.test.tsx` (`1452, 1562, 1959–1986, 2216–2248`), `AiAdmin.test.tsx` (`308–310, 369–383, 436–442`)**:
   - Trên `/staff/data-sync`: giữ tab mặc định `Tất cả`, `.ds-candidate-item`, `"Sửa tay"` từng thẻ bản ghi, `<select>` lọc ứng viên ở Sync Runs, `"Xem chi tiết lỗi lần chạy #77"`, `.ds-dialog`.
   - Trên `/mentor/evaluations/:id`: giữ thứ tự DOM `.me-template-picker` đứng **trước** `.me-candidate-summary` (`compareDocumentPosition` ở dòng `1959–1968`), `.me-candidate-summary` trước `.me-workspace-meta` và `.me-criteria-list` (`1978–1986`), `.me-criterion`, `.me-workspace-grid`, `.me-scoring-panel`, `.rj-unsaved-dialog`.
   - Trên `/admin/ai-logs`: giữ `.ai-logs-summary-bar`, `.ai-usage-chart-wrap`, `svg.ai-usage-chart` (chữ `>= 12px` trên desktop), `.rj-table-wrap > table.rj-data-table`, `.rj-dialog.ai-log-dialog`.

---

## Phần 6. Kết quả Triển khai Wave 2A / 2B & Cập nhật Thực tế

### 6.1 Di trú Token Obsidian & Bề mặt Tối (`design-tokens.css`, Check 9)

Toàn bộ bảng màu Dark Obsidian của `/login` (được phê duyệt trong `auth-login.html`) đã được chuẩn hóa thành **16 token `--rj-obsidian-*`** trong `frontend/src/shared/styles/design-tokens.css` (zero literal `#hex`/`rgb` ngoài `design-tokens.css`, vượt Check 9):

- Nền & bề mặt: `--rj-obsidian-bg` (`linear-gradient(155deg, #0a111e 0%, #182338 65%, #33141c 100%)`), `--rj-obsidian-surface` (`rgba(16, 24, 41, 0.78)`), `--rj-obsidian-surface-solid` (`#101829`), `--rj-obsidian-border` (`#26334d`), `--rj-obsidian-border-interactive` (`#64748b`), `--rj-obsidian-divider` (`rgba(148, 163, 184, 0.2)`).
- Chữ & điểm nhấn: `--rj-obsidian-heading` (`#ffffff`), `--rj-obsidian-text` (`#f1f5f9`), `--rj-obsidian-secondary` (`#cbd5e1`), `--rj-obsidian-muted` (`#94a3b8`), `--rj-obsidian-accent` (`#ff5c62`), `--rj-obsidian-radar-grid` (`#314260`), `--rj-obsidian-focus-halo` (`rgba(255, 92, 98, 0.28)`).
- Huy hiệu: `--rj-obsidian-badge-bg` (`#33141c`), `--rj-obsidian-badge-text` (`#ff7d82`), `--rj-obsidian-badge-border` (`#6b2231`).
- Đồng bộ thêm 5 token `--rj-hero-*` (`--rj-hero-surface-glass`, `--rj-hero-surface-glass-border`, `--rj-hero-card-bg`, `--rj-hero-card-text`, `--rj-hero-card-muted`) và 5 token viền vai trò `--rj-color-role-*-border` (`candidate`, `hr`, `mentor`, `staff`, `admin`) vào `docs/design/DESIGN_SYSTEM.md` và `token-tables.md` (tổng cộng **332 token `--rj-*`** khớp 100%).

### 6.2 Kiểm toán Cập nhật Assertion & Test Bổ sung (Wave 2A & Wave 2B)

- **`RoleHomes.test.tsx`**: Cập nhật các assertion cấu trúc từ bố cục hero chào mừng cũ sang bố cục Console mới cho `HR`, `STAFF`, `MENTOR`, `ADMIN` (`.rj-cmd-header`, `.rj-split-console` thay cho `.rj-cand-grid` / `.rj-cand-next-box`; tiêu đề H1 vai trò mới; kiểm tra 3–4 chỉ số KPI thật; giữ nguyên `.rj-role-async-slot.*` và `.rj-account-card-secondary` kèm link `/change-password`), đồng thời bổ sung test F4/F5 (`#cand-hero-job-search` icon màu `var(--rj-color-text-muted)` và placeholder `"Tìm vị trí, công ty..."`), `.rj-staff-grid` container query `max-width: 1120px`, và kiểm tra không dùng từ `"hàng đầu"` trên `CandidateHomePage`.
- **`ForbiddenPage.test.tsx`, `LoginPage.test.tsx`, `EnterpriseLoginForm.test.tsx`, `ForgotPasswordPage.test.tsx`, `ResetPasswordPage.test.tsx`, `ChangePasswordPage.test.tsx`, `SsoCallbackPage.test.tsx`**: Giữ nguyên toàn bộ test hành vi, role guard, tab LMS/Doanh nghiệp, `CompetencyRadarVisual`, `AuthEditorialLayout` (kèm biến thể `layoutVariant="workflow"` + 3-step `workflowSteps`), và bổ sung test cho `.rj-diagnostic-strip` (`/403`), badge token monospace, tiền tố `"Lỗi:"` nhất quán, và zero jargon (`TTL`, `RBAC`, `ASVS`).
- **`StaffApplicationsPage.test.tsx`, `HrRecruitmentPage.test.tsx`, `ApplicationDetailPage.test.tsx`, `StaffDataSyncPage.test.tsx`**: Giữ nguyên kiểm tra `within(main).getByText('an@rikkeijobs.test')` (không tạo node text ẩn trong `<main>`), bổ sung test cho 8 cột bảng Staff với header `"Tiến độ / Ngày nộp"`, cắt chữ 2 dòng (`.rec-cell-two-line`) và tooltip F10 mở qua portal `document.body` khi hover/focus (`Escape` đóng), dải `.ds-candidate-strip` + `.ds-two-col` trên `/staff/data-sync`, và `MatchScoreBadge` (`92% · Phù hợp cao`).
- **`MentorEvaluations.test.tsx` & `AiAdmin.test.tsx`**: Bảo toàn thứ tự DOM `.me-template-picker` -> `.me-candidate-summary` -> `.me-workspace-meta` -> `.me-criteria-list`, bổ sung test cho `.rj-dialog*` hợp nhất, `AiConfigPage` 2 cột neo 3 phân vùng + sticky bar, và hồi quy `UsageChart` (`.ai-usage-chart-wrap`, chữ SVG `14px` trên desktop `>= 1024px`, `12px` nền, `28px` mobile `< 600px`, zero rule `< 12px`).
- **`GapAnalysisSection.test.tsx`, `JobDetailPanel.test.tsx`, `SkillProfilePage.test.tsx`**: Bổ sung test chọn nhanh vị trí mục tiêu ở trạng thái rỗng `!target`, kiểm tra `.rj-badge.rj-badge-success.gap-readiness` (sửa lỗi thiếu `.rj-badge` trong F9), và cấu trúc `.rj-sp-identity-banner` / `.rj-skill-clusters-grid`.
- **Bảo toàn bất biến**: `accessibility_wcag.test.tsx` (dòng `356–400`, `429–470`, `472–545`) và `SharedAppLayout.test.tsx` (dòng `648–684` + test F8 `>= 44px` tại `<= 1023px`) giữ nguyên hành vi và thông qua hoàn toàn.

### 6.3 Vá lỗi sau `/browser` Part 3 Đợt 1 (`P3-R1-Fixer`)

- **Bảng `/staff` tại `1440px` / `1536px` (`identity.css`, `recruitment.css`)**: Điều chỉnh `.rj-staff-grid` thành tỷ lệ `1.85fr / 1fr`, đặt `.rec-staff-home-table { table-layout: fixed; width: 100%; }` và `.rec-cell-ellipsis` rộng `100%` để bảng 5 hồ sơ gần nhất vừa khít không cuộn ngang nội bộ.
- **Thanh `PublicTopBar` tại `320px` (`publicJobs.css`)**: Bổ sung `@media (max-width: 360px)` ẩn icon của liên kết `"Việc làm"` nhằm giữ nguyên văn nhãn `"Trang cá nhân"` một hàng vừa khít độ rộng `320px`.
- **Tab đăng nhập tại `320px` (`identity.css`)**: Mở rộng cột trái `.rj-auth-login-band` lên `31rem` và bổ sung `@media (max-width: 380px)` cho phép `.rj-tab-btn` xuống dòng an toàn (giữ sàn chữ `>= 12px`) tại `320px`.
- **`TruncatedCellText.tsx` (`F10`)**: Mở portaled `role="tooltip"` trên cả sự kiện hover lẫn keyboard focus bất cứ khi nào có nội dung văn bản (`text.trim().length > 0`) để bảo đảm truy cập đầy đủ bằng bàn phím (`Escape` đóng).
- **Chống tràn chuỗi 200 `"a"` & Khoảng đệm `.ai-config-form` (`components.css`, `aiAdmin.css`)**: Áp dụng `min-width: 0; max-width: 100%; overflow-wrap: anywhere` chống tràn chuỗi 200 ký tự `"a"`, và thêm `padding-bottom: 5.5rem` cho `.ai-config-form` để `.rj-sticky-bar` không che khuất mục `"Bật trợ lý AI"`.

### 6.4 Ghi chú Trung thực về Kích thước Bundle CSS (Quy tắc F9)

- Đo trực tiếp bằng `npm run build --prefix frontend` (`Vite 8.3.7`):
  - **Production CSS bundle (`dist/assets/index-DP0MKLQp.css`)**: **`207.25 kB` thô / `31.29 kB` Vite gzip** (`> 30 kB` — **`NOT MET`** so với ngưỡng mục tiêu `<= 30 kB`). Lý do: tuân thủ đúng chỉ thị `PROMPT_UIREDESIGN_FIX_EN.txt` dòng 28 ("không xóa quy tắc CSS của lớp đang được render để ép chỉ tiêu dung lượng") sau khi khôi phục đầy đủ `.ds-candidate-item` (F1), mở rộng tooltip/responsive F5/F6/F8/F10, bổ sung hệ thống primitive Part 2 và các bản vá Part 3 Đợt 1.
  - **Entry JS (`dist/assets/index-B4XoVpyA.js`)**: **`299.18 kB` thô / `90.19 kB` Vite gzip** (`<= 105 kB` — **`PASS`**).
