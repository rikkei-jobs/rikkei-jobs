# `UT-07` (`T02364F`) — Báo cáo Kiểm chứng Trình duyệt Thực tế (`/browser`)

- **Mã nhiệm vụ / PR**: `T02364F` (`UT-07`, `` `[8/11]` `` `PR #34`: Offer và nhận việc)
- **Nhánh làm việc**: `feature/UT-07-offer-onboarding` (`38167dd`, hợp nhất trên nền `origin/develop` `6874c88`, chưa commit)
- **Môi trường kiểm thử**: Stack Docker Compose sạch (`http://127.0.0.1:3000` Nginx proxy -> `http://127.0.0.1:8080` Spring Boot backend, PostgreSQL `18.6-alpine`, Mock LMS `:9000`, Mailpit `http://127.0.0.1:8025`)
- **Công cụ thực thi**: Antigravity built-in `/browser` qua **3 batches liên tiếp** (`2c585fe9`, `bbd88847`, `c2f17580`)
- **Kết quả tổng thể**: **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`**
  - **Runtime Telemetry (cả 3 batches)**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.

---

## 1. Bảng Tóm tắt 3 Batches Kiểm chứng (`/browser`)

| Batch | ID | Phạm vi kiểm thử chính | Kết quả | Telemetry |
|---|---|---|---|---|
| **Batch 1** | `2c585fe9` | Auth guard `/login`, Direction A (`36` `.rj-*`, `0` `.rj-rec-*`, `0` emoji), dữ liệu seed `V64` (`Offer #1` `SENT` + live `OfferCountdown`, `Offer #2` `ACCEPTED`), `/candidate/profile`, ma trận `16/16` `/candidate/offers` (`320..1920` + zoom `200%` Light/Dark) & `4/4` `/candidate/profile` (`320/375px`) | **PASS** | `0 console.error`, `0 pageerror`, `0 429`, `0 5xx` |
| **Batch 2** | `bbd88847` | Luồng `hr2` `/hr/applications/2` guard nút gửi Offer (`SCREENING`/`INTERVIEW` chưa `PASS` -> disabled; vòng `PASS` -> enabled), `SendOfferModal` `.rj-dialog` focus trap & `Escape` restore focus, `POST /offer -> 201`, Mailpit email tiếng Việt + link `/candidate/offers`, `candidate1` `DeclineOfferModal` chặn blank/whitespace -> decline hợp lệ `200 DECLINED`, `hr2` thấy `REJECTED` + `Đã từ chối` + `.rj-alert-danger` hiển thị lý do | **PASS** | `0 console.error`, `0 pageerror`, `0 429`, `0 5xx` |
| **Batch 3** | `c2f17580` | Luồng `hr2` `/hr/applications/1` -> `PASS` -> `offer id=4` -> `candidate1` `"Nhận Offer"` -> `200` (`role="status"` nhận focus, `Đơn #4` giữ nguyên), `/candidate/profile` `"Kinh nghiệm: Fresher Java Developer tại FPT Software"`, `hr2` `"Xác nhận đã đi làm"` -> `200` (đúng `1` banner success cấp trang + thời gian xác nhận), `/candidate/profile` cập nhật `"Đã xác nhận đi làm"` + `14/12/2026`, `staff1` `/staff/applications/4` chỉ đọc (`0` nút mutate), hồi quy các trang ứng tuyển/hồ sơ & Swagger UI `/api/docs` (`104` paths / `121` ops + `4/4` `public-jobs`) | **PASS** | `0 console.error`, `0 pageerror`, `0 429`, `0 5xx` |

---

## 2. Chi tiết Quan sát Từng Batch

### 2.1. Batch 1 (`2c585fe9`) — Auth Guard, Direction A, Dữ liệu Seed `V64` & Ma trận Responsive

1. **Auth Guard**: Truy cập `/candidate/offers` khi chưa đăng nhập chuyển hướng sạch về `/login` mà không phát sinh lỗi mạng ngoài ý muốn.
2. **Tuân thủ Direction A & Anti-Slop**:
   - Giao diện `/candidate/offers` dựng hoàn toàn trên lớp `.rj-*` dùng chung (`36` lớp `.rj-*`, `0` lớp legacy `.rj-rec-*`, `0` emoji).
   - Giữ nguyên ngân sách Production CSS `gzip -9 = 31,737 B <= 31,744 B` (`+0 B`).
3. **Dữ liệu Seed `V64` (`candidate1@rikkeijobs.test`)**:
   - `/candidate/offers` hiển thị đầy đủ:
     - `Offer #1`: trạng thái `SENT` (`Đang chờ phản hồi`) kèm bộ đếm ngược sống `OfferCountdown` (`role="timer"`).
     - `Offer #2`: trạng thái `ACCEPTED` (`Đã nhận Offer`).
   - `/candidate/profile` mục **Kinh nghiệm làm việc** hiển thị chính xác bản ghi `employment_records #1`: `"Kinh nghiệm: Frontend Developer (ReactJS) tại CMC Global"` cùng nhãn `"Đã nhận Offer (Chờ HR xác nhận đi làm)"`.
4. **Ma trận Responsive & Giao diện Sáng/Tối (`Light` & `Dark`)**:
   - **`16/16` PASS** trên `/candidate/offers`: phủ các mốc `320px`, `375px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px` và zoom `200%` (`640x450`) ở cả Light và Dark mode (bao gồm kiểm tra thanh điều hướng Candidate 11 mục / `"Thêm..."`, `MobileBottomNav`, `MobileDrawer`, `OfferCountdown` và badge gọn `<= 20` ký tự tại `320/375px`).
   - **`4/4` PASS** trên `/candidate/profile` tại `320px` và `375px` (Light & Dark).
   - Kết quả đo thực tế: **`0` tràn ngang (`scrollWidth <= innerWidth`), `0` chồng lấn** giữa thanh điều hướng, `<h1>` và các thẻ nội dung.

### 2.2. Batch 2 (`bbd88847`) — Gửi Offer, Email Mailpit & Từ chối Offer Có Lý do

1. **Guard điều kiện gửi Offer phía HR (`hr2@rikkeijobs.test`, `/hr/applications/2`)**:
   - Ở trạng thái `SCREENING` và `INTERVIEW` khi chưa có vòng cuối `PASS`: nút `"Gửi Offer cho ứng viên"` ở trạng thái `disabled`.
   - Sau khi cập nhật vòng phỏng vấn cuối đạt `PASS`: nút `"Gửi Offer cho ứng viên"` tự động chuyển `enabled`.
2. **Hộp thoại `SendOfferModal` & `POST /api/v1/applications/2/offer`**:
   - Mở modal qua `createPortal(..., document.body)` với `.rj-dialog`: kiểm tra focus trap (`Tab` / `Shift+Tab`) và nhấn `Escape` đóng modal trả focus đúng về nút `"Gửi Offer cho ứng viên"`.
   - Gửi biểu mẫu Offer hợp lệ trả về `HTTP 201`, cập nhật đơn `#2` sang `OFFER` và hiển thị thông tin Offer trong `HrOfferSection`.
3. **Mailpit (`http://127.0.0.1:8025`)**:
   - Xác nhận nhận được email tiếng Việt sau commit cho Offer mới tạo, hiển thị đầy đủ mức lương, ngày bắt đầu, địa điểm, hạn phản hồi theo `GMT+7` và nút/liên kết CTA trỏ tới `/candidate/offers`.
4. **Từ chối Offer Có Lý do (`candidate1` -> `hr2`)**:
   - Mở `DeclineOfferModal` trên `/candidate/offers`: kiểm tra gửi rỗng / toàn khoảng trắng (`"   "`) bị chặn ngay với thông báo lỗi inline tiếng Việt (`aria-invalid="true"`).
   - Nhập lý do từ chối hợp lệ và xác nhận -> `POST /api/v1/me/offers/{id}/decline` trả về `HTTP 200` với trạng thái `DECLINED`.
   - Quay lại góc nhìn HR (`hr2` tại `/hr/applications/2`): hồ sơ hiển thị trạng thái `REJECTED`, Offer hiển thị badge `Đã từ chối` và khối `.rj-alert.rj-alert-danger` hiển thị nguyên văn lý do ứng viên đã từ chối.

### 2.3. Batch 3 (`c2f17580`) — Nhận Offer, Xác nhận Đi làm, STAFF Chỉ đọc & OpenAPI

1. **Luồng Nhận Offer & Hồ sơ Kinh nghiệm (`hr2` -> `candidate1`)**:
   - `hr2` chấm `PASS` vòng phỏng vấn trên `/hr/applications/1` và gửi `offer id = 4`.
   - `candidate1` mở `/candidate/offers` và bấm `"Nhận Offer"` -> `POST /api/v1/me/offers/4/accept` trả về `HTTP 200`.
   - Banner thành công `.rj-alert.rj-alert-success` (`role="status"`) tự động nhận focus kèm đường dẫn sang `/candidate/profile`; các đơn khác của ứng viên (bao gồm `Đơn #4`) giữ nguyên trạng thái.
   - Mở `/candidate/profile`: mục Kinh nghiệm làm việc hiển thị ngay bản ghi mới `"Kinh nghiệm: Fresher Java Developer tại FPT Software"`.
2. **Xác nhận Đi làm (`hr2` -> `candidate1`)**:
   - `hr2` mở `/hr/applications/1` và bấm `"Xác nhận đã đi làm"` -> `POST /api/v1/applications/1/offer/confirm-onboard` trả về `HTTP 200`.
   - Giao diện hiển thị **duy nhất `1` banner thành công cấp trang** kèm mốc thời gian xác nhận (không bị lặp banner sau bản sửa khử trùng `confirmOnboard`).
   - `candidate1` mở lại `/candidate/profile`: nhãn trạng thái cập nhật thành **`"Đã xác nhận đi làm"`** kèm ngày **`14/12/2026`**.
3. **Chế độ Chỉ đọc `STAFF`, Hồi quy & Swagger UI (`/api/docs`)**:
   - `staff1` mở `/staff/applications/4`: hiển thị đầy đủ thông tin Offer và xác nhận đi làm ở chế độ chỉ đọc với **`0` nút mutate** (`Gửi Offer`, `Xác nhận đã đi làm` hoàn toàn vắng mặt).
   - Kiểm tra hồi quy các tuyến `/candidate/applications`, `/candidate/profile`, `/hr/recruitment`, `/staff/applications`: sạch lỗi.
   - Swagger UI `/api/docs`: hiển thị đầy đủ **`104` paths / `121` operations** cùng nhóm `public-jobs` **`4/4`**.
