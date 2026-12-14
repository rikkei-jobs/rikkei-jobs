# `DG-04` & `DG-04-FIX` (`T023B5F`) — Báo cáo Kiểm chứng Trình duyệt Thực tế (`/browser`)

**Mã nhiệm vụ**: `T023B5F` (`DG-04` & `DG-04-FIX` — Giao diện Mentor: Danh sách Cần Đánh giá & Nhập Phiếu)
**Nhánh làm việc**: `feature/t023b5f-mentor-assessment` (kiểm chứng trên working tree dựa trên `fdc918f`, trước khi commit)
**Môi trường kiểm thử**: Stack Docker Compose (`http://127.0.0.1:3000` Nginx proxy -> `http://127.0.0.1:8080` Spring Boot backend, PostgreSQL `18.6-alpine`, Mock LMS `:9000`, Mailpit `:8025`)
**Công cụ thực thi**: Antigravity `/browser` (không dùng script injection) qua 4 lượt kiểm thử (**Run 1**, **Run 2**, **Run 3** cho `DG-04`; **Run 4** cho `DG-04-FIX` trên stack khởi động sạch) với kiểm tra trực quan từng ảnh chụp màn hình
**Thư mục ảnh chính thức (git-ignored qua `.gitignore`)**: `docs/dg04/pr-screenshots/` (**66** tệp PNG hợp lệ: **21** ảnh mới `dg04_fix_*`, **22** ảnh chụp lại sau sửa `F1–F7`, và **23** ảnh danh sách/trang chủ/trạng thái rỗng/lỗi/đăng nhập không bị ảnh hưởng; đã xóa **22** ảnh cũ/hỏng/bị thay thế từ Run 1–3)

---

## 1. Tổng quan Kết quả 4 Lượt `/browser` (Run 1 -> Run 4)

| Hạng mục | Run 1–3 (`DG-04`) | Run 4 (`DG-04-FIX` — ĐẠT) |
|---|---|---|
| **Lỗi Console** | `0` | **`0`** |
| **Request HTTP `>= 400`** | Run 3: chỉ `GET /api/v1/evaluations/4 -> 404` của `mentor2` (anti-IDOR) | **Chỉ `GET /api/v1/me/target -> 404` kỳ vọng trên `/candidate` khi chưa chọn vị trí mục tiêu** |
| **`F1` (Xóa điểm về `null`, tải lại, chặn gửi, ký tự không hợp lệ)** | Phát hiện lỗi ở review sau DG-04 | **PASS** (`80` -> xóa trống -> `"Chưa chấm"` -> `"Đã lưu lúc hh:mm"` -> reload/relogin giữ trống -> chặn gửi `400`/banner; nhập `-` / `e` giữ nguyên giá trị cũ sau reload) |
| **`F2` (Walkthrough UI mục `4.1` trên stack sạch)** | Tài liệu cũ chỉ dẫn sai `/candidate/skills` & thiếu nút `Tạo phiếu` | **PASS** (đăng nhập `Tài khoản doanh nghiệp` trên `:3000`, đồng bộ qua `Thực tập IOC`, đủ 3 trạng thái + `Chi tiết phiếu đánh giá` + cô lập `mentor2`) |
| **`F3` (Nhãn tiêu chí ngắn gọn + tên truy cập đầy đủ)** | Mỗi thẻ lặp câu tiêu chí 3 lần | **PASS** (tiêu đề hiển thị 1 lần, nhãn ngắn `Điểm` / `Nhận xét`, giữ đủ tên truy cập trên slider, ô số, textarea) |
| **`F4` (Ẩn badge `"Không xác định"` khi `level: null`)** | Hiện badge `"Không xác định"` cho kỹ năng tự đánh giá | **PASS** (ẩn badge khi `level: null`, giữ `"Xác thực: Chưa có"`) |
| **`F5` (`Chọn mẫu đánh giá` hiển thị trước khi cuộn)** | Bị đẩy xuống `y ~ 1427` sau Tóm tắt ứng viên | **PASS** (`1440x900`: `y=273.30..487.20 <= 900`; `375x812`: `y=371.50..585.40 <= 812`; DOM + Tab trước Tóm tắt ứng viên) |
| **`F6` (Xử lý `batchId` không tồn tại trên URL)** | Select trắng và danh sách rỗng | **PASS** (xóa `batchId` bằng `replace`, phục hồi `"Tất cả các đợt"` & `Phiếu còn lại = 1`; `batchId` hợp lệ giữ nguyên sau reload/Back) |
| **`F7b` (Dấu câu banner thiếu tiêu chí & độ lệch mobile)** | Nối `.,` / `..` do giữ dấu chấm cuối câu | **PASS** (nối bằng `"; "`, kết thúc một `.`; `375` Light `y=232 >= 161.9`, `375` Dark `y=372.8 >= 161.9`) |
| **`F-A..F-F`, `G1`, `G2` (Hồi quy DG-04)** | PASS tại Run 3 (`F-G` có sẵn trên `origin/develop`) | **PASS** (chụp lại các màn hình form/modal/bảng bị tác động tại `375/768/1024/1440 px` Light & Dark) |

### Quan sát nhỏ không chặn (Non-Blocking Observations)

1. Thời hạn (`deadline`) trong dữ liệu mẫu seed (`V24` / Mock LMS) là các mốc ngày trong quá khứ so với ngày chạy kiểm thử (`30/10/2026`, `27/11/2026`, v.v.); đây chỉ là dữ liệu mẫu kiểm thử.
2. Tại độ rộng `375x812`, đường viền bao quanh thanh trượt/ô nhập và banner thiếu tiêu chí nằm gọn trong khung nhìn dưới header sticky (`height = 161.9px`), không tràn ngang (`html/body = 360 <= 375`).
3. Team Lead sửa ngày `2026-11-29` (sau Run 4): biểu tượng cảnh báo bị bóp hẹp khi thông báo dài xuống dòng (đo được khoảng `2px` ở `375px` và `7px` ở `1440px`), nay giữ đúng `18px`. Các ảnh banner thiếu tiêu chí chụp trước bản sửa này vẫn hiện biểu tượng bị bóp.

---

## 2. Chi tiết Kết quả Kiểm chứng `DG-04-FIX` (Run 4) & Hồi quy (`Run 1–3`)

### 2.1. `F1` — Xóa điểm về `Chưa chấm` (`null`), Tải lại, Chặn gửi & Ký tự không hợp lệ

- **Chấm điểm `80` -> xóa trống -> tải lại**: nhập `80` trên tiêu chí đầu tiên và đợi lưu (`Đã lưu lúc 10:56`, `dg04_fix_f1_01_saved_80_1440.png`); xóa trống ô điểm, giao diện chuyển về `Điểm: Chưa chấm` và lưu `Đã lưu lúc 10:56` (`dg04_fix_f1_02_cleared_saved_1440.png`). Sau khi tải lại trang và đăng nhập lại bằng tab `Tài khoản doanh nghiệp`, ô điểm vẫn là `Chưa chấm` (`dg04_fix_f1_03_after_reload_empty_1440.png`), không bị hồi lại `80`.
- **Chặn gửi khi có tiêu chí trống sau xóa điểm**: bấm `Gửi phiếu`, hệ thống chặn gửi và hiển thị banner cảnh báo thiếu tiêu chí đầy đủ (`dg04_fix_f1_04_submit_blocked_banner_1440.png`).
- **Ký tự không hợp lệ (`-`, `e`)**: nhập các ký tự bị chặn vào ô điểm, rời ô (`onBlur`) và tải lại trang (`dg04_fix_f1_05_invalid_chars_1440.png`); màn hình hiển thị chính xác trạng thái đã lưu trước đó.

### 2.2. `F2` — Quy trình Trình diễn UI Walkthrough (`docs/dg04/README.md` Mục `4.1`) trên Stack Sạch

- **Đăng nhập trên Docker Compose (`:3000`)**: vì Docker Compose phục vụ bản build production của Vite (`import.meta.env.DEV === false`), mục `Công cụ kiểm thử nhanh (Dev)` không xuất hiện; đăng nhập qua tab **`Tài khoản doanh nghiệp`** (`Test@123`) cho `candidate1@rikkeijobs.test`, `mentor1@rikkeijobs.test` và `mentor2@rikkeijobs.test`.
- **9 bước UI tuần tự**:
  1. `candidate1` đăng nhập (`dg04_fix_f2_01_login_candidate1_1440.png`).
  2. Mở **`Thực tập IOC`** (`/candidate/internships`): hiển thị `Đợt thực tập` = `1`, `Hạng mục nghiệm thu` = `3`, `IOC Java Backend 09/2026` (`IOC-JB-2026-09`), đề tài `Hệ thống đặt lịch phòng họp`, `Nhóm 2`, mentor `mentor1@rikkeijobs.test`, thời gian `07/09/2026 – 30/10/2026`, `Điểm cuối kỳ` `8.50/10` (`dg04_fix_f2_02_candidate_internships_1440.png`).
  3. `mentor1` mở tab `Thực tập` thấy `Nguyễn Văn An` (`IOC Java Backend 09/2026`, `30/10/2026`, `Chưa làm`, `Phiếu còn lại = 1`, `dg04_fix_f2_03_mentor1_internship_list_1440.png`).
  4. `mentor1` mở tab `Phỏng vấn` thấy đủ 3 vòng `Chưa làm`, `Phiếu còn lại = 3` (`dg04_fix_f2_04_mentor1_interview_list_1440.png`).
  5. Bấm nút biểu tượng `Tạo phiếu` ở Vòng 1 -> màn hình `/mentor/evaluations/new` hiển thị `Chọn mẫu đánh giá` ngay đầu trang (`dg04_fix_f2_05_create_form_1440.png`).
  6. Chọn mẫu `Phỏng vấn kỹ thuật chung` -> bấm `Tạo phiếu` -> mở phiếu nháp `/mentor/evaluations/:id` với thứ tự `Tóm tắt ứng viên` ở đầu (`dg04_fix_f2_06_draft_created_1440.png`).
  7. Tạo & gửi Vòng 2 (`85` điểm cả 5 tiêu chí -> xác nhận gửi): chuyển sang `Đã gửi`, trang xem lại hiển thị `Chi tiết phiếu đánh giá` ở chế độ chỉ đọc (`dg04_fix_f2_07_round2_submitted_1440.png`).
  8. Tab `Phỏng vấn` của `mentor1` hiển thị đồng thời cả 3 trạng thái (`Nháp`, `Đã gửi`, `Chưa làm`), `Phiếu còn lại = 2` (`dg04_fix_f2_08_mentor1_3statuses_1440.png`).
  9. `mentor2` đăng nhập qua `Tài khoản doanh nghiệp`: tab `Phỏng vấn` chỉ thấy duy nhất `Vòng 2: Phỏng vấn quản lý kỹ thuật` (`Phiếu còn lại = 1`, `dg04_fix_f2_09_mentor2_isolation_1440.png`), tab `Thực tập` rỗng.

### 2.3. `F3`, `F4`, `F5` — Thẻ Tiêu chí, Badge Kỹ năng & Vị trí `Chọn mẫu đánh giá`

- **`F3` (Chống lặp văn bản tiêu chí)**: chụp lại toàn bộ ảnh form (`dg04_form_zero_vs_unscored_1440.png`, `dg04_form_autosave_continuous_1440.png`, `dg04_internship_form_filled2_1440.png`, `dg04_internship_form_375.png`, `dg04_dark_formbottom_1440.png`, `dg04_dark_formbottom_375.png`, `dg04_keyboard_focus_ring_1440.png`). Mỗi thẻ tiêu chí chỉ hiển thị mô tả một lần ở tiêu đề; nhãn hiển thị ngắn gọn (`Điểm`, `Nhận xét`) trong khi tên truy cập của slider, ô số và textarea vẫn giữ đầy đủ mô tả tiêu chí.
- **`F4` (Ẩn badge `"Không xác định"`)**: chụp lại phần đầu form và tóm tắt ứng viên (`dg04_internship_summary_1440.png`, `dg04_internship_summary_375.png`, `dg04_r2_formtop_1440_collapsed.png`, `dg04_r2_formtop_1024_open.png`, `dg04_r2_formtop_768_collapsed.png`, `dg04_r3_dark_formtop_1440.png`). Các kỹ năng có `level: null` không còn badge `"Không xác định"` mà chỉ giữ `"Xác thực: Chưa có"`.
- **`F5` (Đặt `Chọn mẫu đánh giá` lên trước `Tóm tắt ứng viên` ở chế độ tạo mới)**:
  - `1440x900` Light (`dg04_fix_f5_create_above_fold_1440.png`): tiêu đề `"Chọn mẫu đánh giá"` tại `y = 273.30`, select `Mẫu đánh giá` tại `y = 338.40..382.40`, nút `"Tạo phiếu"` tại `y = 443.20..487.20` (`<= 900`), `"Tóm tắt ứng viên"` bắt đầu tại `y = 528.00`.
  - `375x812` Light (`dg04_fix_f5_create_above_fold_375.png`): tiêu đề `"Chọn mẫu đánh giá"` tại `y = 371.50`, select tại `y = 436.60..480.60`, nút `"Tạo phiếu"` tại `y = 541.40..585.40` (`<= 812`), `"Tóm tắt ứng viên"` bắt đầu tại `y = 682.20`, `html/body = 360 <= 375`.
  - `375x812` Dark (`dg04_fix_f5_create_dark_375.png`) và bàn phím (`dg04_fix_f5_keyboard_focus_1440.png`): thứ tự Tab đi qua `Mẫu đánh giá` và nút thao tác trước `Tóm tắt ứng viên`.
  - Phiếu đã tạo (`DRAFT`/`SUBMITTED`) giữ nguyên thứ tự `Tóm tắt ứng viên` trước tiêu chí (`dg04_fix_f2_06_draft_created_1440.png`).

### 2.4. `F6` — Xử lý `batchId` Không Tồn tại & Giữ Bộ lọc Hợp lệ

- Truy cập `/mentor/evaluations?context=INTERNSHIP&batchId=DOES-NOT-EXIST` ở `1440px` (`dg04_fix_f6_unknown_batch_replaced_1440.png`) và `375px` (`dg04_fix_f6_unknown_batch_replaced_375.png`): sau khi danh sách đợt tải thành công, `batchId` không hợp lệ tự động bị xóa khỏi URL bằng `replace` (không thêm mục lịch sử), ô chọn hiển thị `"Tất cả các đợt"`, danh sách đầy đủ và `Phiếu còn lại = 1`.
- Chọn đợt hợp lệ `batchId=IOC-JB-2026-09`: bộ lọc tồn tại qua tải lại trang (về đúng URL sau đăng nhập), mở phiếu và quay lại danh sách (`dg04_fix_f6_valid_batch_persists_1440.png`).

### 2.5. `F7b` & Hồi quy Giao diện (`375 / 768 / 1024 / 1440 px`, Light & Dark, Modal & Chỉ đọc)

- **Banner thiếu tiêu chí (`F7b`, `G2`)**: nội dung thực tế hiển thị chuẩn: `"Vui lòng chấm điểm các tiêu chí còn thiếu trước khi gửi: Đánh giá kiến thức Java Core và khả năng áp dụng vào thực tế; Đánh giá khả năng hiểu và áp dụng các nguyên lý lập trình hướng đối tượng; Đánh giá kiến thức cấu trúc dữ liệu và giải thuật; Đánh giá khả năng truy vấn, JOIN và xử lý dữ liệu SQL; Đánh giá kiến thức thiết kế RESTful API, HTTP methods và tích hợp API."`.
  - `1440px` chuột & bàn phím (`dg04_r2_missing_banner_1440.png`, `dg04_r2_missing_banner_keyboard_1440.png`, `dg04_fix_f1_04_submit_blocked_banner_1440.png`).
  - `375x812` Light (`dg04_r3_missing_banner_375.png`): `bannerBox.y = 232 >= headerBox.height = 161.9`.
  - `375x812` Dark (`dg04_r3_dark_missing_banner_375.png`): `bannerBox.y = 372.8 >= headerBox.height = 161.9`.
- **Modal & Chỉ đọc (chụp lại trên DG-04-FIX)**: portal modal xác nhận gửi (`dg04_r3_submit_modal_1440.png`, `dg04_r3_dark_submitmodal_375.png`), modal cảnh báo rời trang chế độ tối (`dg04_r3_dark_leavemodal_375.png`), phiếu đã gửi chỉ đọc (`dg04_r3_submitted_readonly_1440.png`, `dg04_submitted_readonly_bottom_1440.png`).
- **Danh sách, Trang chủ & Trạng thái Lỗi/Rỗng (Run 1 & Run 3 không bị ảnh hưởng bởi F1–F7)**:
  - Responsive danh sách `375/768/1024/1440 px` sidebar mở & thu gọn, chế độ sáng & tối (`dg04_r3_list_*`, `dg04_r3_dark_list_*`, `dg04_list_mentor1_internship_1440.png`, `dg04_internship_list_*`).
  - Cô lập `mentor2` (`dg04_r3_mentor2_*`), Trang chủ Mentor (`dg04_home_mentor1_1440.png`, `dg04_dark_home_*`), trạng thái lỗi `502` khi dừng backend (`dg04_state_error_list_*`, `dg04_state_login_backend_down_375.png`).

---

## 3. Hạng mục `NOT VERIFIED` (Khai báo Trung thực)

- `NOT VERIFIED`: **(1) Trạng thái đang tải (skeleton) bằng độ trễ giả lập** và **(2) Hết phiên giữa chừng bằng 401 thật** — sandbox `/browser` không hỗ trợ `page.route`; thay bằng:
  - Mất token khi tải lại trang -> chuyển về `/login` -> đăng nhập lại quay đúng URL phiếu đánh giá (`dg04_fix_f1_03_after_reload_empty_1440.png`, `dg04_fix_f6_valid_batch_persists_1440.png`).
  - Dừng backend -> lỗi danh sách `502` và lỗi đăng nhập `502` hiển thị đúng (`dg04_state_error_list_1440.png`, `dg04_state_error_list_375.png`, `dg04_state_login_backend_down_375.png`); nhánh lỗi lưu nháp + backoff và các nhánh `loading` / `401` được phủ tự động bởi test Vitest với timer/mock trong `MentorEvaluations.test.tsx`.
  - Team Lead verification on 2026-11-29: the loading state and an expired session (simulated 401) were checked in a real browser.

---

## 4. Danh mục 66 Ảnh Chính thức tại `docs/dg04/pr-screenshots/`

Toàn bộ 66 ảnh dưới đây đều tồn tại trên đĩa, dung lượng `> 0 B`, đã kiểm tra trực quan bằng `read_file` không còn nhãn lặp tiền-`F3`, không còn badge `"Không xác định"` tiền-`F4`, không còn bố cục tiền-`F5` hay banner tiền-`F7b`, và không chứa secret/token:

### 4.1. Ảnh mới của `DG-04-FIX` (`dg04_fix_*` — 21 ảnh)

| Tệp ảnh | Nội dung xác minh |
|---|---|
| `dg04_fix_f1_01_saved_80_1440.png` | `F1`: Chấm `80` ở tiêu chí đầu và lưu thành công (`Đã lưu lúc hh:mm`) |
| `dg04_fix_f1_02_cleared_saved_1440.png` | `F1`: Xóa trống ô điểm -> `Điểm: Chưa chấm` -> lưu `score: null` (`Đã lưu lúc hh:mm`) |
| `dg04_fix_f1_03_after_reload_empty_1440.png` | `F1`: Tải lại + đăng nhập lại quay về phiếu, ô điểm giữ nguyên `Chưa chấm` |
| `dg04_fix_f1_04_submit_blocked_banner_1440.png` | `F1`/`F7b`: Gửi phiếu sau khi xóa điểm bị chặn và hiện banner `"; "` kết thúc 1 dấu `.` |
| `dg04_fix_f1_05_invalid_chars_1440.png` | `F1`: Nhập ký tự không hợp lệ (`-`, `e`), rời ô và tải lại giữ nguyên trạng thái đã lưu |
| `dg04_fix_f2_01_login_candidate1_1440.png` | `F2`: Bước 1 — Đăng nhập `candidate1` qua tab `Tài khoản doanh nghiệp` trên `:3000` |
| `dg04_fix_f2_02_candidate_internships_1440.png` | `F2`: Bước 1 — Mở `Thực tập IOC` (`/candidate/internships`) đồng bộ `IOC-JB-2026-09` |
| `dg04_fix_f2_03_mentor1_internship_list_1440.png` | `F2`: Bước 2 — `mentor1` tab `Thực tập` (`IOC Java Backend 09/2026`, `Phiếu còn lại = 1`) |
| `dg04_fix_f2_04_mentor1_interview_list_1440.png` | `F2`: Bước 2 — `mentor1` tab `Phỏng vấn` ban đầu (3 vòng `Chưa làm`, `Phiếu còn lại = 3`) |
| `dg04_fix_f2_05_create_form_1440.png` | `F2`: Bước 2 — Màn hình tạo phiếu mới (`Chọn mẫu đánh giá` ở đầu trang) |
| `dg04_fix_f2_06_draft_created_1440.png` | `F2`: Bước 2 — Phiếu nháp Vòng 1 sau khi tạo (`Tóm tắt ứng viên` ở đầu trang) |
| `dg04_fix_f2_07_round2_submitted_1440.png` | `F2`: Bước 2 — Vòng 2 chuyển `Đã gửi` sau xác nhận gửi |
| `dg04_fix_f2_08_mentor1_3statuses_1440.png` | `F2`: Bước 2 — Tab `Phỏng vấn` của `mentor1` hiển thị đủ `Nháp`, `Đã gửi`, `Chưa làm` |
| `dg04_fix_f2_09_mentor2_isolation_1440.png` | `F2`/`A1`: Bước 3 — `mentor2` chỉ thấy `Vòng 2: Phỏng vấn quản lý kỹ thuật` (`Phiếu còn lại = 1`) |
| `dg04_fix_f5_create_above_fold_1440.png` | `F5`: `Chọn mẫu đánh giá` + `Tạo phiếu` hiển thị trên màn hình đầu tiên tại `1440x900` |
| `dg04_fix_f5_create_above_fold_375.png` | `F5`: `Chọn mẫu đánh giá` + `Tạo phiếu` hiển thị trên màn hình đầu tiên tại `375x812` |
| `dg04_fix_f5_create_dark_375.png` | `F5`/`K25`: Màn hình tạo phiếu chế độ tối tại `375x812` |
| `dg04_fix_f5_keyboard_focus_1440.png` | `F5`/`K27`: Tiêu điểm bàn phím đi tới select `Mẫu đánh giá` trước `Tóm tắt ứng viên` |
| `dg04_fix_f6_unknown_batch_replaced_1440.png` | `F6`: `batchId=DOES-NOT-EXIST` tự xóa bằng `replace`, hiện `Tất cả các đợt` tại `1440px` |
| `dg04_fix_f6_unknown_batch_replaced_375.png` | `F6`: `batchId=DOES-NOT-EXIST` tự xóa bằng `replace`, hiện `Tất cả các đợt` tại `375px` |
| `dg04_fix_f6_valid_batch_persists_1440.png` | `F6`: `batchId=IOC-JB-2026-09` hợp lệ giữ nguyên sau reload và điều hướng quay lại |

### 4.2. Ảnh chụp lại sau sửa `F1–F7` (22 ảnh)

| Tệp ảnh | Nội dung xác minh |
|---|---|
| `dg04_dark_formbottom_1440.png` | `F3`/`K25`: Cuối form chế độ tối `1440px` (nhãn `Điểm` / `Nhận xét` ngắn gọn) |
| `dg04_dark_formbottom_375.png` | `F3`/`K25`: Cuối form chế độ tối `375px` |
| `dg04_form_autosave_continuous_1440.png` | `K18`/`F3`: Tự lưu nháp khi gõ liên tục `> 60s` trên giao diện `DG-04-FIX` |
| `dg04_form_zero_vs_unscored_1440.png` | `K21`/`F3`/`F4`: Phân biệt điểm `0 / 100` và `Chưa chấm`, ẩn `"Không xác định"` |
| `dg04_internship_form_375.png` | `K24`/`F3`: Thẻ tiêu chí thực tập tại `375px` (không lặp câu tiêu chí 3 lần) |
| `dg04_internship_form_filled2_1440.png` | `K26`/`F3`: Form thực tập đã chấm điểm `80/100` và `70/100` |
| `dg04_internship_summary_1440.png` | `K14`/`F4`: Tóm tắt ứng viên thực tập `1440px` (không có badge `"Không xác định"`) |
| `dg04_internship_summary_375.png` | `K14`/`F4`: Tóm tắt ứng viên thực tập `375px` |
| `dg04_keyboard_focus_ring_1440.png` | `K27`/`F3`: Viền focus bàn phím trên ô nhập điểm |
| `dg04_r2_formtop_1024_open.png` | `K22`/`F4`: Đầu form `1024px` sidebar mở |
| `dg04_r2_formtop_1440_collapsed.png` | `K22`/`F4`: Đầu form `1440px` sidebar thu gọn |
| `dg04_r2_formtop_768_collapsed.png` | `K22`/`F4`: Đầu form `768px` sidebar thu gọn |
| `dg04_r2_missing_banner_1440.png` | `F7b`/`K21`: Banner thiếu tiêu chí chuẩn `"; "` + focus ô điểm thiếu tại `1440px` |
| `dg04_r2_missing_banner_keyboard_1440.png` | `F7b`/`K27`: Gửi bằng bàn phím hiện banner thiếu tiêu chí & focus tại `1440px` |
| `dg04_r3_dark_formtop_1440.png` | `K25`/`F4`: Đầu trang chi tiết phiếu đánh giá chế độ tối tại `1440px` |
| `dg04_r3_dark_leavemodal_375.png` | `K20`/`K25`: Modal rời trang chế độ tối tại `375px` |
| `dg04_r3_dark_missing_banner_375.png` | `F7b`/`G2`/`K25`: Banner thiếu tiêu chí chế độ tối tại `375x812` (`y=372.8 >= 161.9`) |
| `dg04_r3_dark_submitmodal_375.png` | `A3`/`K25`: Modal xác nhận gửi chế độ tối tại `375px` |
| `dg04_r3_missing_banner_375.png` | `F7b`/`G2`: Banner thiếu tiêu chí chế độ sáng tại `375x812` (`y=232 >= 161.9`) |
| `dg04_r3_submit_modal_1440.png` | `A3`/`K22`: Portal modal xác nhận gửi `"Gửi xong không sửa được."` tại `1440px` |
| `dg04_r3_submitted_readonly_1440.png` | `A3`: Đầu trang phiếu đã gửi ở chế độ chỉ đọc (`Chi tiết phiếu đánh giá`) |
| `dg04_submitted_readonly_bottom_1440.png` | `A3`/`F3`: Cuối phiếu đã gửi ở chế độ chỉ đọc (chỉ còn nút `Đóng`) |

### 4.3. Ảnh Run 1 & Run 3 không bị ảnh hưởng bởi `F1–F7` (23 ảnh)

| Tệp ảnh | Nội dung xác minh |
|---|---|
| `dg04_home_mentor1_1440.png` | `K28`: Trang chủ Mentor chế độ sáng với liên kết `/mentor/evaluations` & danh sách mẫu |
| `dg04_dark_home_1440.png` | `K25`/`K28`: Trang chủ Mentor chế độ tối `1440px` |
| `dg04_dark_home_375.png` | `K25`/`K28`: Trang chủ Mentor chế độ tối `375px` |
| `dg04_list_mentor1_internship_1440.png` | `K17`/`K26`: Tab Thực tập (`IOC Java Backend 09/2026`, bộ lọc đợt, cột `Hạn`) |
| `dg04_internship_list_after_draft_1440.png` | `K17`: Tab Thực tập sau khi lưu nháp |
| `dg04_internship_list_375.png` | `K24`/`K26`: Tab Thực tập thẻ mobile `375px` |
| `dg04_r3_list_1440_open.png` | `G1`: Danh sách `1440px` sidebar mở, đủ 3 trạng thái, `Phiếu còn lại = 2` |
| `dg04_r3_list_1440_collapsed.png` | `G1`: Danh sách `1440px` sidebar thu gọn, bảng 5 cột không cuộn ngang |
| `dg04_r3_list_1024_open.png` | `G1`: Danh sách `1024px` sidebar mở, tự chuyển thẻ xếp dọc, đủ nút `44x44` |
| `dg04_r3_list_1024_collapsed.png` | `G1`: Danh sách `1024px` sidebar thu gọn, bảng 5 cột, email chỉ ngắt sau `@` |
| `dg04_r3_list_768_open.png` | `G1`: Danh sách `768px` sidebar mở, bố cục thẻ xếp dọc, không tràn |
| `dg04_r3_list_768_collapsed.png` | `G1`: Danh sách `768px` sidebar thu gọn, bố cục thẻ xếp dọc, nút `44x44` gọn |
| `dg04_r3_list_375.png` | `G1`: Danh sách `375x812` mobile, thẻ xếp dọc, không tràn ngang |
| `dg04_r3_dark_list_1440.png` | `K25`: Danh sách chế độ tối tại `1440px` |
| `dg04_r3_dark_list_375.png` | `K25`: Danh sách & ngăn điều hướng di động chế độ tối tại `375px` |
| `dg04_r3_mentor2_internship_empty_1440.png` | `A1`/`K23`: `mentor2` tab Thực tập trạng thái rỗng tại `1440px` |
| `dg04_r3_mentor2_internship_empty_375.png` | `A1`/`K23`: `mentor2` tab Thực tập trạng thái rỗng tại `375px` |
| `dg04_r3_mentor2_interview_1440.png` | `A1`: `mentor2` tab Phỏng vấn chỉ thấy vòng `4` (`Vòng 2: Phỏng vấn quản lý kỹ thuật`) |
| `dg04_r3_mentor2_foreign_evaluation_1440.png` | `A1`/IDOR: `mentor2` truy cập `/mentor/evaluations/4` nhận `404` tại `1440px` |
| `dg04_r3_mentor2_foreign_evaluation_375.png` | `A1`/IDOR: `mentor2` truy cập `/mentor/evaluations/4` nhận `404` tại `375px` |
| `dg04_state_error_list_1440.png` | `K23`: Màn hình lỗi danh sách khi dừng backend (`1440px`) |
| `dg04_state_error_list_375.png` | `K23`: Màn hình lỗi danh sách khi dừng backend (`375px`) |
| `dg04_state_login_backend_down_375.png` | Trạng thái lỗi đăng nhập `502` khi dừng backend (`375px`) |
