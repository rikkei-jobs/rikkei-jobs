# Quyết định thiết kế — Round UIUX-HS (H1–H6)

- **Ngày cập nhật**: `2026-12-07`
- **Nhánh / Điểm gốc**: `feature/uiux-compact-scale` @ `53a144b`
- **Tiền đề**: Thực hiện theo thứ tự ưu tiên `PROMPT_UIREDESIGN_HS_EN.txt` > `PROMPT_UIREDESIGN_FIX2_EN.txt` > `PROMPT_UIREDESIGN_FIX_EN.txt` > `PROMPT_UIREDESIGN_A2_EN.txt` > `PROMPT_UIREDESIGN_EN.txt` > `PROMPT_BASE_RULES_EN.txt` cùng các quy tắc `01–16`.

---

## 1. Khám phá thiết kế & Kiểm duyệt thang độ xám (`Grayscale`, H1)

Bộ prototype HTML/CSS tĩnh được đặt tại `docs/uiux-redesign/prototypes/hs/` (`side-by-side.html`, `candidate-profile.html`, `candidate-portfolio.html`, `hr-portfolio.html`, `hs.css`, `hs.js`) sử dụng font nội bộ `Plus Jakarta Sans`, `Be Vietnam Pro`, `JetBrains Mono` và token `--rj-*` ở cả Light, Dark và Grayscale (`1536x730` & `375x812`).

### 1.1 `/candidate/profile` (Hồ sơ cá nhân, Học vấn, Kỹ năng tự đánh giá & Chứng chỉ)

- **Phương án được chọn — Phương án A: Identity Band + Sticky 36/64 Rail + `.rj-dialog` CRUD**
  - **Cấu trúc**:
    - Trên cùng là Identity Summary Band (`.rj-card-accent-top.hs-profile-band`) hiển thị tên ứng viên, huy hiệu trạng thái hồ sơ (`Công khai` / `Riêng tư`), trạng thái đồng bộ LMS và thanh hoàn thiện hồ sơ tính từ đúng `4` nhóm dữ liệu HS-02 (`Thông tin cơ bản`, `Học vấn`, `Kỹ năng tự đánh giá`, `Chứng chỉ` -> `X/4 mục`).
    - Dưới dải tóm tắt chia 2 cột bất đối xứng `36% / 64%` trên desktop (`1 cột` dưới `1024px`):
      - Cột trái giữ **Thông tin lấy từ LMS** (`.hs-lms-box`, biểu tượng khóa + `Hệ`, `Lớp`, `Khoá`) và bản tóm tắt thông tin liên hệ.
      - Cột phải giữ đủ `4` mục trong DOM để thao tác trực tiếp và giữ nguyên tương thích hành vi/kiểm thử (`Thông tin cá nhân`, `Học vấn`, `Kỹ năng tự đánh giá`, `Chứng chỉ`).
    - Các luồng Thêm/Sửa/Xác nhận xoá cho `Học vấn` và `Chứng chỉ` sử dụng `.rj-dialog` portaled vào `document.body` (`useScrollLock`, bẫy focus `handleDialogTabTrap`, khôi phục focus khi đóng).
  - **Phương án loại bỏ**:
    - *Bố cục hiện tại (`53a144b`)*: `1` cột các card đồng dạng, thiếu phân cấp thị giác trong chế độ xám, form thêm/sửa bung inline làm dài trang và thiếu thử lại khi tải chứng chỉ lỗi.
    - *Phương án B (4-Tab Single Panel)*: Giấu 3 trong 4 mục sau tab tại mỗi thời điểm, làm mất cái nhìn tổng thể hồ sơ của ứng viên và ẩn các vùng DOM đang cần truy cập trực tiếp.

### 1.2 `/candidate/portfolio` (Portfolio dự án & Sắp xếp thứ tự)

- **Phương án được chọn — Phương án A: Filter Tabs (`.rj-tabs`) + Ordered Horizontal Showcase + `.rj-dialog`**
  - **Cấu trúc**:
    - Header + thanh tóm tắt số lượng dự án thật (`Tổng dự án`, `Công khai`, `Đang ẩn`, `Đã xác thực IOC`).
    - Thanh lọc `.rj-tabs` (`Tất cả`, `Công khai`, `Đang ẩn`) với phím mũi tên chuẩn `tablist` / `tab`.
    - Danh sách dọc các hàng trưng bày ngang (`38%` ảnh bìa `16:10` + chip `#1`, `#2` bên trái / `62%` mô tả, vai trò, công nghệ, liên kết và nhóm nút thao tác bên phải). Bố cục `1` chiều giúp kéo thả (`drag & drop`) và sắp xếp bằng bàn phím (`Lên` / `Xuống`) kèm thông báo `aria-live="polite"` hoàn toàn trực quan.
    - Huy hiệu `"Thực tập IOC – đã xác thực"` và khóa nút `"Xoá"` đối với dự án IOC được giữ nguyên; tạo/sửa dự án và xác nhận xoá dự án/ảnh chạy trong `.rj-dialog` portaled.
  - **Phương án loại bỏ**:
    - *Bố cục hiện tại (`53a144b`)*: Lưới thẻ đồng đều, form tạo/sửa bung inline, thiếu tab lọc Công khai/Đang ẩn và thiếu thông báo `aria-live` khi sắp xếp thứ tự.
    - *Phương án B (Lưới Bento 2–3 cột vuông)*: Khó hiểu hướng `Lên` / `Xuống` trong lưới 2 chiều, chật nút cảm ứng `44px` trên tablet/mobile, các thẻ đồng kích thước khi nhìn ở chế độ xám (`grayscale`).

### 1.3 `/hr/applications/:id` — Portfolio công khai của ứng viên cho HR

- **Phương án được chọn — Phương án A: Nhúng Read-Only Portfolio Dossier vào cột chính `.rec-detail-primary`**
  - **Cấu trúc**:
    - Khi `effectiveRole === 'HR'` (`canManage === true`) và có `detail.candidateUserId`, trang gọi `GET /api/v1/profiles/{userId}/portfolio` (tái sử dụng endpoint backend hiện có, không chỉnh backend).
    - Nằm thành một `.rj-docked-panel` tách biệt rõ ràng bên cạnh tiến trình phỏng vấn và cột đối chiếu kỹ năng bên phải (`rj-split-inspector-right`):
      - `PUBLIC` (có dự án): hiển thị chỉ-đọc các dự án công khai với `<AuthenticatedImage>` (kèm Bearer token HR), badge `"Thực tập IOC – đã xác thực"`, vai trò, thời gian, mô tả, công nghệ, và liên kết Demo/Repository an toàn.
      - `PRIVATE` (`HTTP 404 NOT_FOUND`): hiển thị thông báo trung tính `"Ứng viên chưa công khai hồ sơ"` bằng `<EmptyState>`, tuyệt đối không báo lỗi đỏ và không chặn thao tác duyệt đơn.
      - Role `STAFF` (`!canManage`): không gọi endpoint và không hiển thị khối này.
  - **Phương án loại bỏ**:
    - *Bố cục hiện tại (`53a144b`)*: Không hiển thị portfolio của ứng viên trong giao diện HR.
    - *Phương án B (Chỉ gắn nút mở Modal phụ)*: Bắt HR bấm thêm 1 bước chỉ để kiểm tra xem ứng viên có dự án công khai hay đang riêng tư, khó đối chiếu song song với kỹ năng ứng tuyển.

### 1.4 Kết quả kiểm duyệt độc lập Grayscale (H1)

- Lượt 1 (`VERDICT: FAIL`): Reviewer độc lập chỉ ra thiếu khối `"Lấy từ LMS"`, nhãn `"Tự khai"`, huy hiệu IOC trong danh sách portfolio, ngữ cảnh workspace 2 cột HR trong `hr-portfolio.html`, sai lệch giá trị token `--rj-*` / tương phản dark `#ff5c62` trên nền sáng và thiếu `@media (max-width: 1023px)` cho vùng chạm `44px`.
- Lượt 2 (`VERDICT: PASS`): Sau khi chỉnh sửa toàn bộ prototype và `hs.css` khớp token `design-tokens.css` (nút primary `#c8161d` + `#ffffff` đạt `5.85:1`, bỏ toàn bộ dữ liệu ngoài DTO HS-02/HS-03, đồng bộ đếm tab/card, bổ sung `@media` mobile `44px`), reviewer xác nhận `PASS` cả về phân cấp grayscale lẫn tính trung thực dữ liệu.
- Quan sát từ ảnh chụp Stage A (`1536x730`): ở cột trái trang `/candidate/profile`, các cặp nhãn và giá trị cần xếp theo chiều dọc (nhãn ở trên giá trị) hoặc đủ khoảng trống để địa chỉ email, số điện thoại và ngày sinh không bị ngắt chữ giữa chừng trên desktop.

---

## 2. Quyết định kỹ thuật triển khai (H2–H6)

1. **Ngân sách CSS một tệp (`<= 30,720 B` gzip level 9)**:
   - Tại `53a144b`, bundle CSS chính là `30,494 B` gzip L9 (còn `226 B` dư địa), trong khi `profile.css` (`1,177 B` gzip) và `portfolio.css` (`1,257 B` gzip) đang bị tách chunk.
   - Bỏ import CSS cục bộ trong `CandidateProfilePage.tsx` và `PortfolioPage.tsx`, chuyển sang `frontend/src/features/candidate/styles/candidateProfilePortfolio.css` được import duy nhất trong `frontend/src/main.tsx`, đồng thời tái sử dụng tối đa `.rj-*` có sẵn từ `components.css`. Số liệu gzip L9 thực tế sau build sẽ được đo và báo cáo trung thực (hoặc ghi rõ `NOT MET` nếu vượt ngưỡng mà không xóa rule đang render).
2. **Sửa lỗi xác thực ngày sinh theo ngày local (H3)**:
   - Backend `UpdateProfileRequest.java` dùng `@Past LocalDate dob`, từ chối ngày hôm nay. Client thay thế phép so sánh timestamp UTC (`dob.getTime() > Date.now()`, từng bỏ sót ngày hôm nay theo múi giờ `+07:00`) bằng kiểm tra lịch hợp lệ và `form.dob >= getLocalTodayIso()`.
3. **Tải chứng chỉ có tiến trình & thử lại giữ nguyên tệp (H3)**:
   - Lưu `failedUploadFile: File | null` trong state của `CertificateSection`, hiển thị thanh tiến trình khi đang tải lên, liên kết thông báo lỗi bằng `aria-describedby` và cung cấp nút `"Thử tải lại"` cho phép tải lại đúng tệp vừa lỗi mà không cần chọn lại từ đầu.
4. **Menu điều hướng ứng viên (H5)**:
   - Giữ nguyên nhãn và thứ tự trong `roleMenuConfig.ts`. Cập nhật `SharedAppLayout` + `MobileBottomNav` để nút `"Thêm"` có trạng thái active khi người dùng đang ở `/candidate/profile` hoặc `/candidate/portfolio`, đồng thời ghi nhận đề xuất xem xét phân biệt nhãn `"Hồ sơ của tôi"` (`/candidate/profile`) và `"Hồ sơ"` (`/candidate/skills`) vào mục Câu hỏi mở cho Owner (không tự ý đổi nhãn trong Round HS).
5. **Khôi phục test `HealthBadge` (H6)**:
   - Khôi phục đủ `5` kịch bản từ `develop:frontend/src/App.test.tsx` (`HTTP 503` -> `DOWN`, lỗi mạng -> `DOWN`, `CONNECTING...` -> `UP`, nút `"Kiểm tra lại"` gọi fetch lần `2`, fallback `"Không xác định"` khi thiếu `status`) tương thích với DOM/class hiện tại qua `<details className="rj-dev-tools">`.

---

## 3. Câu hỏi mở cho Owner

- **Phân biệt nhãn `"Hồ sơ của tôi"` và `"Hồ sơ"` trên menu Ứng viên (H5)**: `roleMenuConfig.ts` hiện có hai mục cạnh nhau là `"Hồ sơ của tôi"` (`/candidate/profile`) và `"Hồ sơ"` (`/candidate/skills`, tức hồ sơ kỹ năng / năng lực). Hai nhãn gần giống nhau dễ gây nhầm lẫn cho người dùng mới. Đề xuất xem xét đổi `"Hồ sơ"` thành `"Hồ sơ năng lực"` hoặc `"Hồ sơ kỹ năng"` ở vòng sau nếu Owner phê duyệt (trong Round HS giữ nguyên 100% nhãn và thứ tự theo yêu cầu H5).

---

## HS-FIX

- **Ngày cập nhật**: `2026-12-08`
- **Nhánh / Điểm gốc**: `feature/uiux-compact-scale` @ `53a144b`
- **Thứ tự ưu tiên**: `PROMPT_UIREDESIGN_HS_FIX_EN.txt` > `PROMPT_UIREDESIGN_HS_EN.txt` > `PROMPT_BASE_RULES_EN.txt` > `PROMPT_UIREDESIGN_EN.txt` > `PROMPT_UIREDESIGN_A2_EN.txt` > `PROMPT_UIREDESIGN_FIX_EN.txt` > `PROMPT_UIREDESIGN_FIX2_EN.txt` cùng các quy tắc `01–16`.

### 1. Quyết định khắc phục kỹ thuật (F1–F9)

1. **F1 & F7 — Khôi phục focus cho mọi hộp thoại & Hộp thoại xoá ảnh portaled**:
   - Giữ nút `"Thêm dự án"` luôn được mount trong `PageHeader` (`actions` của `PortfolioPage.tsx`), không đặt `aria-hidden` lên `<section>` nền, và đồng bộ hoá thao tác đặt focus ngay khi mount trong `PortfolioModalShell` (loại bỏ `setTimeout` trễ để không phát sinh lỗi console `Blocked aria-hidden on an element because its descendant retained focus`).
   - Chuẩn hoá hàm dùng chung `restoreDialogFocus` (`frontend/src/shared/utils/dialogFocusUtils.ts`) với nhánh kiểm tra lại qua `window.setTimeout(..., 0)` an toàn tranh chấp (chỉ khôi phục khi không có `[role="dialog"]` đang mở và `document.activeElement` đang rơi về gốc trang hoặc chính trigger vừa thoát trạng thái `disabled`), kèm chuỗi fallback tất định sau khi lưu hoặc xoá:
     - **Sửa dự án bị lọc khỏi tab (`PortfolioPage.tsx`)**: Nếu ứng viên đang ở tab `"Công khai"` hoặc `"Đang ẩn"` và đổi trạng thái hiển thị làm thẻ biến mất khỏi danh sách lọc, fallback chuyển focus về nút tab đang chọn (`tabRefs.current[filter]`) hoặc nút `"Thêm dự án"`.
     - **Xoá dự án (`PortfolioPage.tsx`), học vấn (`EducationSection.tsx`), chứng chỉ (`CertificateSection.tsx`)**: Đọc danh sách còn lại sau commit và đưa focus về nút `"Sửa"` / `"Xoá"` của phần tử kế tiếp, phần tử trước đó, hoặc nút `"Thêm ..."` tương ứng; đồng thời bổ sung `tabIndex={-1}` cho `.rj-dialog` ở các dialog học vấn/chứng chỉ và chuyển `HrPortfolioGalleryModal` (`ApplicationDetailPage.tsx`) sang `restoreDialogFocus` + focus đồng bộ khi mount.
     - **DEFECT #1 (phát hiện khi kiểm thử `/browser` Batch 1 trên `EducationSection.tsx` & `CertificateSection.tsx`)**: Khi mở hộp thoại `"Thêm học vấn"`, `"Thêm chứng chỉ"` hoặc `"Sửa"` bằng phím `Enter`, việc focus đồng bộ thẳng vào `<input>` đầu tiên khi mount khiến Chromium kích hoạt implicit `<form>` submission ngay trên sự kiện `Enter` đó (làm hiện lỗi validation trống vừa lúc mở hộp thoại). Đã khắc phục bằng cách đặt focus đồng bộ vào container `dialogRef.current?.focus()` và trì hoãn focus ô nhập liệu (`schoolRef` / `nameRef`) sang `window.setTimeout(..., 0)` (kèm `window.clearTimeout` cleanup khi unmount), đồng thời gắn `clearFieldError` trong `onChange` để xoá lỗi trường ngay khi người dùng nhập liệu.
     - **F7 (`PortfolioImages.tsx`)**: Thay thế nhóm xác nhận xoá ảnh inline (`role="group"`) bằng `ImageDeleteDialog` portaled vào `document.body` theo mẫu `.rj-dialog.rj-unsaved-dialog` (`useScrollLock(true)`, `handleDialogTabTrap`, focus mặc định vào `"Giữ ảnh"`, hỗ trợ `Escape`, nút `X`, click nền backdrop và `"Giữ ảnh"` trả focus về đúng nút `"Xoá ảnh"` đã mở; sau khi xoá thành công chuyển focus sang `"Xoá ảnh"` của ảnh kế tiếp, ảnh trước đó hoặc nút `"Thêm ảnh (...)"`).

2. **F2 — Khôi phục focus sau sắp xếp bằng bàn phím & đặt làm ảnh bìa**:
   - Đăng ký ref theo từng `project.id` (`moveUpRefs`, `moveDownRefs` giữa `PortfolioPage.tsx` và `PortfolioCard.tsx`) và theo từng `image.id` (`coverRefs`, `upRefs`, `downRefs`, `deleteRefs`, cùng `addImageBtnRef` trong `PortfolioImages.tsx`).
   - Sử dụng `useEffect` theo dõi `[busy, projects]` và `[busy, images]` sau khi API hoàn tất (`!busy`): khôi phục focus về đúng nút cùng thao tác (`Lên` / `Xuống`) trên phần tử đã dịch chuyển ở vị trí mới; khi nút đó bị vô hiệu hoá tại biên (`index === 0` hoặc phần tử cuối), tự động chuyển sang nút chiều ngược lại (hoặc `"Xoá ảnh"` / `"Thêm ..."` nếu hết phương án); sau `"Đặt làm ảnh bìa"` (ảnh về vị trí `0`, nút đặt bìa không còn render và `"Lên"` bị vô hiệu hoá), focus chuyển sang `"Xuống"` (hoặc `"Xoá ảnh"`).

3. **F3 — Ngân sách CSS một tệp `<= 30,720 B` Gzip Level 9 (`NOT MET`)**:
   - **Số liệu đo trên `frontend/dist/assets/index-*.css`**:
     - Nền trước M5 (cộng gộp từ gốc `30,494 B` trước Round HS tại `53a144b`): `207,537 B` raw | `30,949 B` GNU `gzip -9 -c` (`+229 B` vượt ngưỡng `30,720 B`) | `31,082 B` Node `zlib.gzipSync({ level: 9 })` (`+362 B`).
     - Mốc tối ưu M5 ban đầu: `204,726 B` raw | `30,850 B` GNU `gzip -9 -c` (`+130 B` vượt ngưỡng) | `30,984 B` Node `zlib.gzipSync({ level: 9 })` (`+264 B` vượt ngưỡng).
     - Bản build cuối cùng (sau khi bổ sung `.hs-checkbox-row` đạt `24.5px` trên desktop `87.5%` / `44px` dưới `< 1024px` hoặc `pointer: coarse` và hoàn thiện `@keyframes hs-upload-indeterminate` `translateX(0)` -> `translateX(65%)`): **`204,854 B` raw** | **`30,880 B`** GNU `gzip -9 -c` (**`+160 B`** vượt ngưỡng `30,720 B`) | **`31,012 B`** Node `zlib.gzipSync({ level: 9 })` (**`+292 B`** vượt ngưỡng `30,720 B`) -> Kết quả: **`NOT MET`**.
   - **Các biện pháp đã thực hiện trong M5**:
     - Tái sử dụng các primitive có sẵn: `.rj-progress-track` / `.rj-progress-fill` thay cho `.hs-completeness-track` / `.hs-completeness-fill`, `.rj-link` cho `.hs-file-link`, `.rj-surface-card--inset` cho khối LMS, `.hs-spec-stack`, `.rj-badge` trên `.hs-order-chip`, và thuộc tính HTML `hidden` trên `<input type="file">` (xoá `.hs-file-input`).
     - Xoá `5` rule `.hs-*` dư thừa không còn sử dụng.
     - Gộp các khối khai báo trùng lặp trong cùng tệp (`components.css` và CSS feature liên quan) cùng việc gộp block dark media query và `::view-transition-old` trong `design-tokens.css` (giữ nguyên toàn bộ token được `DESIGN_SYSTEM.md` và `e2e` kiểm tra).
     - Kiểm tra lại qua `uiux_cssloss.mjs` xác nhận `96/42` giữ nguyên (`0` hồi quy style mới).
   - **Lý do dừng tối ưu tại `+160 B` / `+292 B`**: Tuân thủ F3 và Quy tắc `11` / `09`, không xoá các rule CSS đang render trên giao diện hay các token đã ghi nhận trong `docs/design/DESIGN_SYSTEM.md` chỉ để ép dung lượng xuống dưới `30,720 B`.

4. **F4 — Chỉ báo tải tệp lên vô định (`CertificateSection.tsx`)**:
   - Xoá bỏ hoàn toàn thanh giả lập `65%` (`.hs-upload-progress-fill { width: 65%; }`).
   - Giữ toàn bộ request đi qua `httpClient.ts` duy nhất (không tạo thêm client HTTP thứ hai bên ngoài `fetch()`): dùng `<div className="rj-progress-track hs-upload-progress is-indeterminate" role="progressbar" aria-label="Đang tải tệp chứng chỉ">` **không có** `aria-valuenow` / `aria-valuemin` / `aria-valuemax` và không hiển thị phần trăm giả; giữ nhãn văn bản `"Đang tải tệp lên..."` trong `role="status" aria-live="polite"`.
   - Animation chỉ dùng thuộc tính compositor với `@keyframes hs-upload-indeterminate` (`translateX(0)` -> `translateX(65%)`, `scaleX(0.35)`, `1.6s ease-in-out infinite`) và chuyển sang trạng thái tĩnh (`animation: none; transform: scaleX(1); opacity: 0.75;`) dưới `@media (prefers-reduced-motion: reduce)`.

5. **F5 — Thanh tab không tràn ngang ở `320px`/`375px` & ARIA Tabs đầy đủ (`PortfolioPage.tsx`)**:
   - Bổ sung `.hs-portfolio-tabs` trên khối `role="tablist"` và rule `@media (max-width: 639px)` trong `candidateProfilePortfolio.css` (`flex-wrap: wrap; overflow-x: visible;`, các `.rj-tab` dùng `flex: 1 1 auto` với padding gọn) để cả `3` tab (`Tất cả`, `Công khai`, `Đang ẩn`) hiển thị trọn vẹn từ `320px` trở lên (`scrollWidth <= clientWidth`, `0px` cuộn ngang) trong khi vẫn giữ vùng chạm `>= 44px`.
   - Hoàn thiện mẫu ARIA Tabs: mỗi tab khai báo `aria-controls={panelId}` cùng `id` và `tabIndex` roving (`0` / `-1`), liên kết tới vùng danh sách `<div id={panelId} role="tabpanel" aria-labelledby={...}>`.

6. **F6 — Kiểm tra ngày sinh khớp đồng hồ UTC của server (`ProfileInfoSection.tsx`)**:
   - Bổ sung `getEffectiveMaxPastDateIso()` trong `frontend/src/shared/utils/dateFormat.ts` trả về `min(localTodayIso, utcTodayIso)`.
   - Vì backend chạy múi giờ UTC để kiểm tra `@Past LocalDate dob`, trong khoảng `00:00–07:00 UTC+7` ngày hôm qua theo giờ Việt Nam vẫn trùng ngày hiện tại của server UTC; client từ chối mọi ngày `>= getEffectiveMaxPastDateIso()` và giữ nguyên thông báo `"Ngày sinh phải là ngày trong quá khứ"`.

7. **F8a–e & F9 — Biểu tượng, định dạng `dd/MM/yyyy`, nhãn liên kết, thẻ không ảnh gọn & khối HR Portfolio**:
   - **F8a & F8d**: Bổ sung `arrow-up`, `arrow-down`, `plus` vào `Icon.tsx` (`viewBox="0 0 24 24"`, `strokeWidth="2"`); nút `Lên`/`Xuống` trong `PortfolioCard.tsx` chuyển từ `arrow-left`/`arrow-right` sang `arrow-up`/`arrow-down`; nút `"Thêm dự án"` trong `PortfolioPage.tsx` chuyển từ `sparkles` sang `plus`.
   - **F8b**: Tạo helper dùng chung `formatDisplayDate` / `formatDisplayDateRange` (`frontend/src/shared/utils/dateFormat.ts`) hiển thị `dd/MM/yyyy` (xử lý trực tiếp chuỗi `YYYY-MM-DD` hợp lệ để không lệch múi giờ, trả nguyên chuỗi nếu ngày lịch sai), áp dụng đồng bộ cho tóm tắt hồ sơ, học vấn, chứng chỉ (giữ guard `Certificate.issuedAt === null` để không hiển thị `"Chưa cập nhật"` dư), thẻ portfolio ứng viên và khối HR; giữ nguyên `<input type="date">` bản địa.
   - **F8c**: Thống nhất cặp nhãn liên kết dự án trên cả `PortfolioCard.tsx` và `ApplicationDetailPage.tsx` thành `"Mã nguồn"` và `"Xem demo"`.
   - **F8e**: Khi dự án chưa có ảnh (`0` ảnh), gắn `.hs-portfolio-card--no-cover` (`grid-template-columns: minmax(0, 1fr)`), bỏ khung `16:10` rỗng khổ lớn và hiển thị dải huy hiệu gọn `#N` + `"Chưa có ảnh"` trên cả giao diện ứng viên và HR (giữ nguyên khung `16:10` khi có ảnh bìa).
   - **F9**: Khối `"Portfolio công khai của ứng viên"` trên `/hr/applications/:id` đạt cùng chuẩn chất lượng (khôi phục focus modal ảnh qua `restoreDialogFocus`, định dạng `dd/MM/yyyy`, nhãn `"Mã nguồn"` / `"Xem demo"`, trạng thái gọn `"Chưa có ảnh"`, không tràn ngang `320..1920`, và giữ kiểm thử xác nhận `STAFF` không gọi `getCandidatePortfolio`). **Lưu ý: Owner vẫn có thể quyết định gỡ bỏ khối Portfolio công khai của ứng viên trên `/hr/applications/:id` ở vòng sau (`F9`).**

### 2. Đính chính trung thực các nhận định chưa chính xác ở Round HS trước (F10)

- **Khôi phục focus hộp thoại**: Báo cáo Round HS từng nhận định mọi dialog đều khôi phục focus về phần tử kích hoạt — **không đúng trên stack thực tế**: nút `"Thêm dự án"` bị unmount khi `editing !== null` khiến focus rơi về `document.body` khi nhấn `Escape`/đóng; các dialog xác nhận xoá cũng làm rơi focus về `BODY` khi phần tử bị xoá khỏi DOM; xác nhận `"Xoá ảnh"` trong `PortfolioImages.tsx` dùng nhóm inline `role="group"` thay vì `.rj-dialog` portaled.
- **Sắp xếp bằng bàn phím**: Nút `Lên`, `Xuống` và `"Đặt làm ảnh bìa"` bị `disabled` trong lúc `busy`, làm mất focus về `BODY` sau khi danh sách render lại.
- **Thanh tiến trình chứng chỉ**: Giao diện từng dùng giá trị giả lập cứng `width: 65%` (`.hs-upload-progress-fill { width: 65%; }`) thay cho tiến trình vô định trung thực.
- **Tab lọc tại `375px` & ARIA Tabs**: Thanh `.rj-tabs` trên `/candidate/portfolio` từng tràn ngang ở `375px` (cắt chữ `"Đang ẩn (0)"`) và thiếu `aria-controls` cùng vùng `role="tabpanel"`.
- **Kiểm tra ngày sinh**: Từng chỉ đối chiếu với ngày local, gây lệch với đồng hồ UTC của backend trong khung `00:00–07:00 UTC+7`.
- **Tính nhất quán giao diện**: Từng lệch nhãn liên kết (`"Xem demo"` ở ứng viên vs `"Xem Demo"` ở HR), nút sắp xếp dọc dùng icon trái/phải (`arrow-left`/`arrow-right`), nút `"Thêm dự án"` dùng icon `sparkles`, và dự án `0` ảnh hiển thị khung rỗng `16:10` quá khổ.

### 3. Câu hỏi mở giữ lại cho Owner

- **Phân biệt nhãn `"Hồ sơ của tôi"` và `"Hồ sơ"` trên menu Ứng viên (H5)**: Giữ nguyên chưa đổi nhãn trong `roleMenuConfig.ts` theo quy định H5 và HS-FIX để Owner xem xét quyết định ở vòng sau.
- **Giữ hay gỡ khối `"Portfolio công khai của ứng viên"` trên `/hr/applications/:id` (F9)**: Hiện đã đạt chuẩn F1/F8/RBAC và được giữ tạm theo HS-FIX; Owner có toàn quyền quyết định giữ lại hoặc gỡ bỏ ở quyết định tiếp theo.

### 4. Quyết định của Owner sau review Round HS-FIX (2026-12-10)

- **Ngân sách CSS (F3)**: Owner chấp thuận nâng mục tiêu gzip của gói CSS từ `30,720 B` lên `31.5 kB`. Số đo của Team Lead trên bản build cuối: `30,880 B` (`gzip -9 -c`), nằm trong ngưỡng mới. Ba tệp nguồn `agent-config/rules/08-frontend-engineering.md`, `agent-config/rules/09-frontend-design-bar.md` và `agent-config/skills/frontend-visual-design/SKILL.md` đã cập nhật và đồng bộ sang `.claude/` và `.gemini/`. Các dòng số đo lịch sử trong `docs/design/DESIGN_SYSTEM.md` giữ nguyên vì là bản ghi tại thời điểm đo.
