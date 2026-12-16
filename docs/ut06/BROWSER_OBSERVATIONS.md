# `UT-06` (`T0236BB`) — Báo cáo Kiểm chứng Trình duyệt Thực tế (`/browser`)

- **Mã nhiệm vụ / PR**: `T0236BB` (`UT-06`, `` `[9/11]` `` `PR #35`: Lịch phỏng vấn và đánh giá vòng)
- **Nhánh làm việc**: `feature/UT-06-interview-schedule` (`00d27fe`, hợp nhất trên nền `origin/develop` `a58c2d9`, chưa commit)
- **Môi trường kiểm thử**: Stack Docker Compose sạch (`http://127.0.0.1:3000` Nginx proxy -> `http://127.0.0.1:8080` Spring Boot backend, PostgreSQL `18.6-alpine`, Mock LMS/Meet `:9000`, Mailpit `http://127.0.0.1:8025`)
- **Công cụ thực thi**: Antigravity built-in `/browser` qua **3 batches liên tiếp** (`f4bc25c1`, `e28f153b`, `e1113e92`)
- **Kết quả tổng thể**: **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`**
  - **Runtime Telemetry (cả 3 batches)**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.

---

## 1. Bảng Tóm tắt 3 Batches Kiểm chứng (`/browser`)

| Batch | ID | Phạm vi kiểm thử chính | Kết quả | Telemetry |
|---|---|---|---|---|
| **Batch 1** | `f4bc25c1` | Auth guard `/candidate/interviews` & `/hr/interviews` -> `/login`; Direction A (`142` `.rj-*`, `0` `.rj-rec-*`, `0` emoji); dữ liệu seed `V66` `round_id = 2` (`candidate1`) chọn khung giờ -> `200` (`meetUrl`), 2 khung còn lại `Đã hủy`, nút `"Vào phòng họp"`; Mailpit `2` email tới `candidate1@rikkeijobs.test` & `mentor1@rikkeijobs.test` kèm `interview-invite.ics` (`803 B`, `text/calendar`); ma trận `16/16` `/candidate/interviews` (`0` tràn ngang, `0` chồng lấn) | **PASS** | `0 console.error`, `0 pageerror`, `0 429`, `0 5xx` |
| **Batch 2** | `e28f153b` | `hr2` `/hr/applications/2` -> `INTERVIEW` -> `roundId = 7`; `ProposeSlotsModal` `.rj-dialog` focus trap & `Escape`, chặn `< 30m` & quá khứ, đề xuất 2 khung -> `201`; `candidate1` chọn khung -> `200` (`meetUrl1`); `hr2` `/hr/interviews` lưới tuần + detail `.rj-dialog` + ma trận `16/16` (`1024x768`, `1280x800`, `320..1920`, zoom `200%`, Light/Dark: `0` tràn ngang, `0` tràn `.rec-week-item`/`.rec-status-badge`, `0` chồng lấn); `hr2` `"Đổi lịch"` -> `201` + Mailpit 2 email + `candidate1` chọn khung mới -> `200` (`meetUrl2 != meetUrl1`) | **PASS** | `0 console.error`, `0 pageerror`, `0 429`, `0 5xx` |
| **Batch 3** | `e1113e92` | `hr2` `/hr/applications/1` tại `768x900` (`position: static`, `0` đè nav); hồi quy `candidate1` (`/candidate/profile`, `/candidate/skills`, `/candidate/offers`, `/candidate/cvs`, `/candidate/learning`) & `staff1` (`/staff/applications/4`); Swagger UI `/api/docs` (`109` paths / `126` ops + `4/4` `public-jobs`) | **PASS** | `0 console.error`, `0 pageerror`, `0 429`, `0 5xx` |

---

## 2. Chi tiết Quan sát Từng Batch

### 2.1. Batch 1 (`f4bc25c1`) — Auth Guard, Direction A, Dữ liệu Seed `V66` & Ma trận Responsive `/candidate/interviews`

1. **Auth Guard**: Truy cập `/candidate/interviews` và `/hr/interviews` khi chưa đăng nhập đều chuyển hướng sạch về `/login` mà không phát sinh lỗi mạng ngoài ý muốn.
2. **Tuân thủ Direction A & Anti-Slop**:
   - Giao diện `/candidate/interviews` dựng hoàn toàn trên lớp `.rj-*` dùng chung (`142` lớp `.rj-*`, `0` lớp legacy `.rj-rec-*`, `0` emoji).
   - Ngân sách Production CSS `gzip -9` giữ nguyên mức **`31,743 B <= 31,744 B`** (Node `zlib`) / **`31,606 B`** (GNU `gzip -9`).
3. **Dữ liệu Seed `V66` & Chọn Khung giờ (`candidate1@rikkeijobs.test`, `round_id = 2`)**:
   - `/candidate/interviews` hiển thị lời mời phỏng vấn vòng `#2` (`round_id = 2`) cùng 3 khung giờ `OPEN`.
   - Bấm `"Chọn khung giờ"` và xác nhận trên `PickSlotConfirmModal` -> `POST /api/v1/me/interviews/2/pick` trả về `HTTP 200` kèm `meetUrl` từ mock Rikkei Meet.
   - 2 khung giờ còn lại tự động chuyển trạng thái `Đã hủy`, khối `.rj-alert-success` hiển thị thời gian đã chốt kèm nút `"Vào phòng họp"`.
4. **Mailpit (`http://127.0.0.1:8025`)**:
   - Xác nhận nhận đủ **`2` email tiếng Việt** gửi tới `candidate1@rikkeijobs.test` và `mentor1@rikkeijobs.test`, mỗi email đều đính kèm tệp lịch **`interview-invite.ics`** (`803 B`, `Content-Type: text/calendar`).
5. **Ma trận Responsive & Giao diện Sáng/Tối (`/candidate/interviews`)**:
   - **`16/16` PASS** qua các mốc `320px`, `375px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px` và zoom `200%` ở cả Light và Dark mode: **`0` tràn ngang (`scrollWidth <= innerWidth`), `0` chồng lấn**.

### 2.2. Batch 2 (`e28f153b`) — Đề xuất Khung giờ, Lịch tuần HR (`/hr/interviews`), Đổi lịch & Ma trận `16/16`

1. **Thiết lập Vòng Phỏng vấn & `ProposeSlotsModal` (`hr2@rikkeijobs.test`, `/hr/applications/2`)**:
   - `hr2` chuyển đơn `#2` sang `INTERVIEW` và tạo vòng mới (`roundId = 7`).
   - Mở `ProposeSlotsModal` qua `createPortal(..., document.body)` với `.rj-dialog`: kiểm tra focus trap (`Tab` / `Shift+Tab`) và nhấn `Escape` đóng modal trả focus đúng về trigger.
   - Kiểm tra validation client-side: chặn khung giờ `< 30` phút và khung giờ trong quá khứ bằng thông báo lỗi inline tiếng Việt.
   - Gửi 2 khung giờ hợp lệ -> `POST /api/v1/rounds/7/slots` trả về `HTTP 201`.
2. **Ứng viên Chọn Khung & Lưới Tuần HR (`/hr/interviews`)**:
   - `candidate1` vào `/candidate/interviews`, chọn 1 khung giờ của vòng `#7` -> `HTTP 200` trả về `meetUrl1`.
   - `hr2` mở `/hr/interviews`: lưới tuần 7 ngày (`Thứ 2` .. `Chủ nhật` theo `Asia/Ho_Chi_Minh`) hiển thị buổi hẹn mới với đầy đủ giờ, tên ứng viên, vị trí, vòng `#7` và badge `Đã lên lịch`.
   - Bấm vào thẻ buổi hẹn mở hộp thoại chi tiết `.rj-dialog` (`ScheduleDetailDialog`) hiển thị đầy đủ metadata, link phòng họp Rikkei Meet và nút `"Xem đơn & đổi lịch"`.
   - **Ma trận `16/16` PASS** trên `/hr/interviews` (`1024x768` 4 cột, `1280x800` 4 cột, `1440px` / `1920px` 7 cột, `320px`..`768px` và zoom `200%` ở cả Light và Dark mode): **`0` tràn ngang, `0` tràn thẻ `.rec-week-item` / `.rec-status-badge`, `0` chồng lấn**.
3. **Đổi lịch Phỏng vấn (`"Đổi lịch"` -> `POST /api/v1/rounds/7/reschedule`)**:
   - `hr2` bấm `"Đổi lịch"` trên vòng `#7` và đề xuất khung giờ mới -> `HTTP 201`, hủy lịch cũ & khung cũ.
   - Mailpit xác nhận gửi đủ **`2` email thông báo đổi lịch** cho cả ứng viên và người phỏng vấn.
   - `candidate1` mở `/candidate/interviews`, chọn khung giờ mới -> `HTTP 200` trả về `meetUrl2` (`meetUrl2 != meetUrl1`).

### 2.3. Batch 3 (`e1113e92`) — Responsive Sticky Header, Hồi quy Đa vai trò & Swagger UI

1. **Sticky Header & Breakpoint `<= 1023px` (`hr2` tại `/hr/applications/1`, `768x900`)**:
   - Xác nhận `.rec-detail-cmd-header` ở `768x900` áp dụng `position: static`, **`0` đè lên thanh điều hướng / sidebar**.
2. **Kiểm tra Hồi quy Đa vai trò (`candidate1` & `staff1`)**:
   - `candidate1` duyệt qua `/candidate/profile`, `/candidate/skills`, `/candidate/offers`, `/candidate/cvs`, `/candidate/learning`: hiển thị đúng dữ liệu thực, không lỗi console hoặc HTTP `>= 429`.
   - `staff1` mở `/staff/applications/4`: hiển thị đầy đủ chi tiết hồ sơ ở chế độ chỉ đọc.
3. **Swagger UI (`/api/docs`)**:
   - Hiển thị đầy đủ **`109` paths / `126` operations** trên định nghĩa mặc định `/api/api-docs` cùng **`4/4` paths/operations** trên nhóm `public-jobs` (`/api/api-docs/public-jobs`).
