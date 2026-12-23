# `DG-04` (`T023B5F`) — Giao diện Mentor: Danh sách Cần Đánh giá & Nhập Phiếu

**Mã nhiệm vụ**: `T023B5F`
**Phân hệ**: `DG-04` (Mentor Evaluation Tasks & Evaluation Form)
**Nhánh làm việc**: `feature/t023b5f-mentor-assessment` (hợp nhất vào `develop`)
**Phụ thuộc**: `DG-01` (`V7`, `V8`), `TT-01` (`internships`, `internship_tasks`), `UT-02` (`interview_rounds`)

---

## 1. Tổng quan Tính năng & Quyết định Thiết kế (`D1–D6`)

Tính năng `DG-04` hoàn thiện quy trình đánh giá năng lực dành cho vai trò `MENTOR`:

- **Màn hình "Cần đánh giá"** (`/mentor/evaluations`):
  - Hai tab `Thực tập` (`INTERNSHIP`) và `Phỏng vấn` (`INTERVIEW`) theo chuẩn WAI-ARIA `tablist` / `tabpanel` với điều hướng phím mũi tên, `Home`/`End`, và lưu bộ lọc `context` + `batchId` trên URL. Nếu `batchId` trên URL không thuộc danh sách đợt thực tập không lọc tải thành công, giao diện tự xóa `batchId` khỏi URL (`replace`, không tạo mục lịch sử mới) và hiển thị `Tất cả các đợt` cùng danh sách đầy đủ và `remainingCount` tương ứng (không xóa bộ lọc khi yêu cầu lỗi).
  - Bộ lọc theo đợt thực tập (`Select`), cột hiển thị `Ứng viên`, `Đợt / Vòng` (`batchName` hoặc `Vòng {roundNo}: {roundName}`), `Hạn` (`deadline` định dạng `dd/MM/yyyy` hoặc `dd/MM/yyyy HH:mm` theo `Asia/Ho_Chi_Minh`), `Trạng thái` (`Chưa làm`, `Nháp`, `Đã gửi`), bộ đếm `remainingCount` theo ngữ cảnh, và giao diện responsive ở `375 / 768 / 1024 / 1440 px` (Light/Dark 100% `--rj-*` token).
- **Màn hình nhập phiếu riêng** (`/mentor/evaluations/new` và `/mentor/evaluations/:id`, quyết định `D5`):
  - Khi chưa tạo phiếu (`/mentor/evaluations/new`), khối `Chọn mẫu đánh giá` (select `Mẫu đánh giá` + nút `Hủy` / `Tạo phiếu`) đặt trước `Tóm tắt ứng viên` trong DOM để hiển thị ngay trong khung nhìn đầu tiên mà không phải cuộn; khi phiếu đã được tạo (`DRAFT` / `SUBMITTED`), thứ tự giữ nguyên `Tóm tắt ứng viên` -> thông tin phiếu -> danh sách tiêu chí.
  - Hiển thị tóm tắt ứng viên từ `GET /api/v1/mentor/evaluation-tasks/candidate-summary` (điểm xác thực, tự đánh giá, xếp hạng và nhiệm vụ thực tập của đợt tương ứng; không trả PII như email hoặc số điện thoại). Kỹ năng chưa có xếp hạng xác thực (`level: null`) không hiển thị nhãn `"Không xác định"` mà giữ nguyên `"Xác thực: Chưa có"`.
  - Hỗ trợ mở phiếu đã lưu/đã gửi ngay cả khi mẫu đánh giá đã ngừng kích hoạt (`active = false`).
  - Mỗi thẻ tiêu chí chỉ hiển thị câu mô tả tiêu chí một lần ở tiêu đề thẻ, dùng nhãn ngắn gọn (`Điểm`, `Nhận xét`) trong khi vẫn giữ đầy đủ tên truy cập kèm mô tả tiêu chí trên thanh trượt, ô nhập số và ô nhận xét; ô nhập số có thanh trượt `0–100`, chặn ký tự không hợp lệ (`e`, `E`, `+`, `-`, `.`, `,`), phân biệt rõ `Chưa chấm` (`null`) với điểm `0`, cho phép xóa trống để đặt lại `Chưa chấm` (lưu `score: null` theo `D6`), và hiển thị danh sách tiêu chí thiếu nối bằng `"; "` kết thúc bằng một dấu chấm kèm di chuyển tiêu điểm khi gửi.
  - Tự động lưu nháp mỗi `30` giây khi có thay đổi chưa lưu (không bị reset bởi thao tác gõ phím) và khi rời ô (`onBlur`); tuần tự hóa và đánh phiên bản bản lưu (`editVersionRef` / `savedVersionRef`) chống mất dữ liệu khi đang gõ song song với request `PUT`; hiển thị `Đã lưu lúc hh:mm`.
  - Hộp thoại xác nhận gửi dạng portal (`createPortal(..., document.body)`) khóa cuộn, bẫy tiêu điểm, hỗ trợ `Escape`, thông điệp `"Gửi xong không sửa được."`, và cảnh báo rời trang trên mọi ngã thoát trong `BrowserRouter` (`Đóng`, thanh bên, header, đăng xuất, Back/Forward, tải lại/đóng tab).
- **Quyết định kỹ thuật (`D1–D4`, `D6`)**:
  - `D1`: Giữ nguyên từng byte `V7`, `V8`, `V24` theo `origin/develop`; bổ sung migration tiến mới `V25__dg04_mentor_evaluation.sql` (`evaluations.batch_id` -> `VARCHAR(255)`, chỉ mục `idx_evaluations_mentor_id_status`) và `V26__dev_dg04_seed.sql` (`UPDATE`-only có điều kiện `WHERE`).
  - `D2`: Kiểm tra quyền phân công ở máy chủ khi tạo phiếu và xem tóm tắt ứng viên (`400 VALIDATION_ERROR` khi thiếu/mâu thuẫn tham số, `404 NOT_FOUND` đồng nhất khi không tồn tại hoặc không được phân công).
  - `D3`: Mỗi cặp `(mentorId, nhiệm vụ)` chỉ có tối đa `1` phiếu đánh giá bất kể trạng thái, khóa `pg_advisory_xact_lock` khi tạo (`409 CONFLICT` khi trùng) và `PESSIMISTIC_WRITE` (`findByIdForUpdate`) + `@Version` khi sửa/gửi.
  - `D4`: Trả `deadline`, `roundNo`, `roundName`; từ chối `batchId` khi `context=INTERVIEW` (`400 VALIDATION_ERROR`).
  - `D6` (`PUT /api/v1/evaluations/{id}`): Với mỗi phần tử có mặt trong `scores`, `score` là giá trị mới đầy đủ của tiêu chí đó — số nguyên (`0..100`) sẽ lưu điểm, `null` hoặc lược bỏ trường `score` sẽ xóa điểm về chưa chấm (`null`); các tiêu chí không liệt kê trong `scores` được giữ nguyên; `comment` và `overallComment` giữ nguyên hành vi hiện tại (`null` giữ nguyên giá trị cũ, chuỗi rỗng `""` xóa trắng); tạo phiếu (`POST /api/v1/evaluations`) và gửi phiếu (`POST /api/v1/evaluations/{id}/submit`, yêu cầu đủ 100% tiêu chí) không thay đổi.

---

## 2. Cách Chạy Hệ thống & Kiểm thử

### 2.1. Khởi chạy toàn bộ stack bằng Docker Compose

Chạy từ thư mục gốc `rikkei-jobs` (luôn truyền `--env-file .env.example`, không mở hoặc sửa `.env`):

```powershell
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Các cổng dịch vụ sau khi stack ở trạng thái `Healthy`:

- Giao diện web (Nginx proxy): `http://127.0.0.1:3000`
- Backend REST API: `http://127.0.0.1:8080/api/v1/health`
- Swagger UI / OpenAPI (`dev`): `http://127.0.0.1:8080/api/docs` và `http://127.0.0.1:3000/api/docs`
- External Mock Server: `http://127.0.0.1:9000`
- Mailpit Web UI: `http://127.0.0.1:8025`
- PostgreSQL 18.6 (`rikkeijobs`): `127.0.0.1:5433`

Dọn sạch container và volume sau khi kiểm thử:

```powershell
docker compose -p rikkei-jobs --env-file .env.example down -v
```

### 2.2. Chạy kiểm thử và bộ cổng chất lượng

```powershell
# Backend (JDK 25): clean build, Spotless, SpotBugs, 1445 tests / 96 classes
cd backend
.\mvnw.cmd clean test-compile spotless:check spotbugs:check test

# Frontend: lint, typecheck, build (gzip JS 89.56 kB, CSS 14.68 kB), Prettier, 624 tests / 51 files
cd ..\frontend
npm run lint
npm run typecheck
npm run build
npx prettier --check "src/features/assessment/**/*.{ts,tsx,css}"
npx vitest run --reporter=verbose

# E2E (trên stack Docker đang chạy; 31 suites / 364 cases / 2475 assertions, 159 password & 54 SSO sign-ins)
cd ..
node e2e/run-all.mjs

# Toàn bộ 26 cổng chất lượng đồng bộ (Windows và Bash)
.\check.ps1
```

---

## 3. Dữ liệu Mẫu Môi trường `dev` (`V2`, `V8`, `V22`, `V24`, `V26`)

Mật khẩu chung cho toàn bộ tài khoản mẫu `dev`: `Test@123`.

| Tài khoản | Vai trò | Mã LMS | Phân công mặc định sau `V24` + `V26` |
|---|---|---|---|
| `mentor1@rikkeijobs.test` | `MENTOR` (`id = 6`) | `lms-mt-001` | Vòng phỏng vấn `1, 2, 3` (`NOT_STARTED` ban đầu); phụ trách đợt thực tập `IOC-JB-2026-09` (hiển thị sau khi `candidate1` mở `Thực tập IOC` `/candidate/internships` hoặc gọi `GET /api/v1/profiles/me/internships`) |
| `mentor2@rikkeijobs.test` | `MENTOR` (`id = 9`) | `lms-mt-002` | Chỉ vòng phỏng vấn `4` (`Vòng 2: Phỏng vấn quản lý kỹ thuật`, `NOT_STARTED`); không có nhiệm vụ của `mentor1` |
| `candidate1@rikkeijobs.test` | `CANDIDATE` (`id = 1`) | `lms-sv-001` | Có đợt thực tập `IOC-JB-2026-09` trên hệ thống `lms-pm` giả lập với `mentor1@rikkeijobs.test` |
| `fe-lead@cmcglobal.test` / `reviewer@nashtech.test` | Ngoài mentor seed | — | Giữ nguyên vòng `5` và `6` (không hiển thị cho `mentor1` hay `mentor2`) |

Lưu ý: Khi stack vừa khởi tạo sạch từ Flyway, bảng `internships` chưa có dòng nào cho tới khi `candidate1` đồng bộ thực tập qua trang **`Thực tập IOC`** (`/candidate/internships`) hoặc API `GET /api/v1/profiles/me/internships`. Các phiếu mẫu `V8` (`id = 1` ở `batch_id = '1'`, `id = 2` đã được `V26` gỡ `interview_round_id = NULL` do lệch ứng viên, `id = 3` ở `candidate3` được `V26` gán `batch_id = 'IOC-JB-2026-09'` và `candidate3` chưa có dòng `internships`) bảo đảm vẫn tạo được phiếu mới cho `candidate1` trên `IOC-JB-2026-09` mà không dính `409`.

---

## 4. Hướng dẫn Trình diễn K17 & Kiểm chứng `D6` (Không Dùng `psql`)

Tất cả các bước dưới đây chạy trên stack Docker khởi động sạch (`http://127.0.0.1:3000` cho UI và `http://127.0.0.1:8080` cho REST API), tuyệt đối không can thiệp `psql`.

### 4.1. Quy trình thao tác qua Giao diện Web (UI Walkthrough — `/browser`)

Lưu ý đăng nhập trên Docker Compose (`http://127.0.0.1:3000/login`): container `frontend` chạy bản build production của Vite (`import.meta.env.DEV === false`), nên mục **`Công cụ kiểm thử nhanh (Dev)`** không hiển thị trên Docker Compose (mục này chỉ xuất hiện khi chạy cục bộ bằng `npm run dev`). Với stack Docker Compose, thao tác đăng nhập chính cho mọi tài khoản (`candidate1@rikkeijobs.test`, `mentor1@rikkeijobs.test`, `mentor2@rikkeijobs.test` / mật khẩu `Test@123`) thực hiện qua tab **`Tài khoản doanh nghiệp`**.

1. **Bước 1 — Đồng bộ thực tập cho `mentor1` bằng phiên `candidate1`**:
   - Mở `http://127.0.0.1:3000/login` (mặc định mở tab **`Đăng nhập qua LMS`**).
   - Chuyển sang tab **`Tài khoản doanh nghiệp`**, nhập `candidate1@rikkeijobs.test` / `Test@123` và bấm **`Đăng nhập`** (nếu đang chạy cục bộ bằng `npm run dev`, có thể dùng mục **`Công cụ kiểm thử nhanh (Dev)`** -> **`candidate1 (Ứng viên 1)`**).
   - Trên thanh điều hướng bên trái, bấm mục **`Thực tập IOC`** (`/candidate/internships`) — không dùng mục **`Hồ sơ`** (`/candidate/skills`), vì trang đó chỉ tải hồ sơ kỹ năng và không gọi `GET /api/v1/profiles/me/internships`.
   - Trang **`Thực tập IOC`** tự động gọi `GET /api/v1/profiles/me/internships`, đồng bộ và hiển thị **`Đợt thực tập`** `1`, **`Hạng mục nghiệm thu`** `3`, thẻ **`IOC Java Backend 09/2026`** (`IOC-JB-2026-09`) với đề tài **`Hệ thống đặt lịch phòng họp`**, **`Nhóm 2`**, mentor `mentor1@rikkeijobs.test`, thời gian **`07/09/2026 – 30/10/2026`**, **`Điểm cuối kỳ`** **`8.50/10`**, **`Hạng mục nghiệm thu`** **`3 hạng mục`**.
   - Bấm **`Đăng xuất`** ở thanh trên cùng.
2. **Bước 2 — Tạo đủ 3 trạng thái (`Nháp`, `Đã gửi`, `Chưa làm`) & kiểm chứng `D6` dưới tài khoản `mentor1`**:
   - Tại `/login`, chuyển sang tab **`Tài khoản doanh nghiệp`**, nhập `mentor1@rikkeijobs.test` / `Test@123` và bấm **`Đăng nhập`** (hoặc dùng **`mentor1 (Mentor)`** nếu chạy `npm run dev`).
   - Mở mục **`Cần đánh giá`** (`/mentor/evaluations`) trên thanh bên (hoặc bấm nút **`Mở danh sách cần đánh giá`** tại Trang chủ Mentor).
   - Trên tab mặc định **`Thực tập`** (`INTERNSHIP`): thấy **`Nguyễn Văn An`** (`IOC Java Backend 09/2026`, hạn `30/10/2026`, trạng thái **`Chưa làm`**, **`Phiếu còn lại`** = `1`).
   - Chuyển sang tab **`Phỏng vấn`** (`INTERVIEW`): thấy đủ 3 vòng `Vòng 1: Phỏng vấn chuyên môn Java`, `Vòng 2: Phỏng vấn kiến trúc hệ thống`, `Vòng 1: Đánh giá kỹ thuật Backend` (đều **`Chưa làm`**, **`Phiếu còn lại`** = `3`).
   - **Với Vòng 1 (`Vòng 1: Phỏng vấn chuyên môn Java`) — Tạo nháp & kiểm tra xóa điểm `D6`**:
     - Trên hàng Vòng 1, bấm nút biểu tượng **`Tạo phiếu`** ở cột `Thao tác`.
     - Tại `/mentor/evaluations/new`, khối **`Chọn mẫu đánh giá`** hiển thị ngay đầu trang phía trên **`Tóm tắt ứng viên`**. Mở select **`Mẫu đánh giá`**, chọn **`Phỏng vấn kỹ thuật chung`**, rồi bấm nút **`Tạo phiếu`** để tạo bản nháp (`/mentor/evaluations/:id`).
     - Trên phiếu đã tạo: **`Tóm tắt ứng viên`** hiển thị phía trên danh sách tiêu chí (kỹ năng chưa xác thực ẩn badge `"Không xác định"` và giữ `"Xác thực: Chưa có"`); mỗi thẻ tiêu chí hiển thị mô tả một lần ở tiêu đề kèm nhãn **`Điểm`** và **`Nhận xét`**.
     - Nhập `80` vào ô **`Điểm`** của tiêu chí đầu tiên, đợi lưu (`Đã lưu lúc hh:mm`), sau đó xóa trống ô điểm: giao diện hiện **`Chưa chấm`** rồi lưu **`Đã lưu lúc hh:mm`** (`score: null` theo `D6`). Nếu tải lại trang và đăng nhập lại bằng tab **`Tài khoản doanh nghiệp`** (`mentor1@rikkeijobs.test` / `Test@123`), hệ thống quay về đúng phiếu với ô điểm vẫn trống (**`Chưa chấm`**), và bấm **`Gửi phiếu`** sẽ bị chặn kèm cảnh báo tiêu chí thiếu.
     - Nhập `75` cho tiêu chí đầu tiên và nhập **`Nhận xét chung`**, rồi rời ô: bản nháp tự lưu (hiện **`Đã lưu lúc hh:mm`**) và nút **`Lưu nháp`** bị khóa vì không còn thay đổi (nút này chỉ bấm được khi còn thay đổi chưa lưu; ngoài ra hệ thống tự lưu mỗi `30` giây). Sau đó bấm **`Quay lại danh sách`** (hoặc **`Đóng`**). Vòng 1 chuyển sang trạng thái **`Nháp`** (`DRAFT`).
   - **Với Vòng 2 (`Vòng 2: Phỏng vấn kiến trúc hệ thống`) — Gửi phiếu**:
     - Bấm nút biểu tượng **`Tạo phiếu`** -> chọn **`Mẫu đánh giá`**: **`Phỏng vấn kỹ thuật chung`** -> bấm **`Tạo phiếu`**.
     - Nhập điểm `85` cho cả 5 tiêu chí -> bấm **`Gửi phiếu`** -> trong hộp thoại **`Xác nhận gửi phiếu?`** (`"Gửi xong không sửa được."`) bấm **`Xác nhận gửi`**. Vòng 2 chuyển sang trạng thái **`Đã gửi`** (`SUBMITTED`); khi mở xem lại từ biểu tượng mắt, trang hiển thị tiêu đề **`Chi tiết phiếu đánh giá`** ở chế độ chỉ đọc.
   - **Với Vòng 3 (`Vòng 1: Đánh giá kỹ thuật Backend`)**: giữ nguyên trạng thái **`Chưa làm`** (`NOT_STARTED`).
   - Lúc này tab **`Phỏng vấn`** của `mentor1` hiển thị đồng thời cả 3 trạng thái (**`Nháp`**, **`Đã gửi`**, **`Chưa làm`**) với **`Phiếu còn lại`** = `2`, còn tab **`Thực tập`** hiển thị `IOC Java Backend 09/2026` (**`Chưa làm`**, **`Phiếu còn lại`** = `1`).
3. **Bước 3 — Kiểm chứng cô lập dữ liệu với `mentor2` (Tiêu chí `A1`)**:
   - Bấm **`Đăng xuất`**.
   - Tại `/login`, chuyển sang tab **`Tài khoản doanh nghiệp`**, nhập `mentor2@rikkeijobs.test` và `Test@123`, rồi bấm **`Đăng nhập`**.
   - Mở **`Cần đánh giá`** (`/mentor/evaluations` hoặc nút **`Mở danh sách cần đánh giá`**).
   - Tab **`Thực tập`**: hiển thị trạng thái rỗng **`Không có ứng viên cần đánh giá`**, **`Phiếu còn lại`** = `0`.
   - Tab **`Phỏng vấn`**: chỉ thấy duy nhất **`Vòng 2: Phỏng vấn quản lý kỹ thuật`** (trạng thái **`Chưa làm`**, **`Phiếu còn lại`** = `1`); hoàn toàn không thấy vòng `1, 2, 3, 5, 6` hay đợt thực tập `IOC-JB-2026-09` của `mentor1`.

Quy trình UI trên đã được thực thi click-by-click hoàn chỉnh qua `/browser` trên stack Docker Compose khởi động sạch (`http://127.0.0.1:3000`) và lưu bằng chứng 9 bước tại `docs/dg04/pr-screenshots/dg04_fix_f2_01_login_candidate1_1440.png` đến `dg04_fix_f2_09_mentor2_isolation_1440.png`.

### 4.2. Kiểm chứng qua HTTP API (Curl / E2E — Không dùng `psql`)

Kết quả dưới đây được ghi nhận trực tiếp qua HTTP API trên stack Docker mới ở vòng `DG-04` (tách biệt với thao tác UI ở mục `4.1`):

```text
1) candidate1 GET /profiles/me/internships: 200 [{"batchId":"IOC-JB-2026-09","batchName":"IOC Java Backend 09/2026","mentorEmail":"mentor1@rikkeijobs.test"}]
2) INTERVIEW template: 2 Phỏng vấn kỹ thuật chung criteria: 5
3) mentor1 BEFORE INTERVIEW: 200 {"context":"INTERVIEW","batchId":null,"total":3,"remainingCount":3,...}
4) mentor1 POST draft round 1: 201 id= 4 status= DRAFT
5) mentor1 POST+SUBMIT round 2: 201 id= 5 submitStatus= 200
6) mentor1 AFTER INTERNSHIP: 200 {"context":"INTERNSHIP","batchId":null,"total":1,"remainingCount":1,"items":[{"userId":1,"fullName":"Nguyễn Văn An","email":"candidate1@rikkeijobs.test","evaluationId":null,"status":"NOT_STARTED","batchId":"IOC-JB-2026-09","batchName":"IOC Java Backend 09/2026","interviewRoundId":null,"roundNo":null,"roundName":null,"deadline":"2026-10-30"}]}
7) mentor1 AFTER INTERVIEW: 200 {"context":"INTERVIEW","batchId":null,"total":3,"remainingCount":2,"items":[... round 1 DRAFT (id=4), round 2 SUBMITTED (id=5), round 3 NOT_STARTED (id=null) ...]}
8) mentor2 AFTER INTERNSHIP: 200 {"context":"INTERNSHIP","batchId":null,"total":0,"remainingCount":0,"items":[]}
9) mentor2 AFTER INTERVIEW: 200 {"context":"INTERVIEW","batchId":null,"total":1,"remainingCount":1,"items":[{"userId":1,"fullName":"Nguyễn Văn An","email":"candidate1@rikkeijobs.test","evaluationId":null,"status":"NOT_STARTED","batchId":null,"batchName":null,"interviewRoundId":4,"roundNo":2,"roundName":"Vòng 2: Phỏng vấn quản lý kỹ thuật",...}]}
```

Quy tắc `D6` (`PUT /api/v1/evaluations/{id}` xóa điểm khi `score: null` hoặc lược bỏ `score`, giữ nguyên tiêu chí không liệt kê và `comment: null`, chặn `submit -> 400`) được kiểm chứng bằng integration test `MentorEvaluationIntegrationTest` và kịch bản E2E `TC-T1-DG04-02`.

---

## 5. Tài liệu & Bằng chứng Kiểm chứng Trình duyệt (`/browser`)

- **Báo cáo chi tiết 4 lượt `/browser` của `DG-04` & `DG-04-FIX` (Run 1 -> Run 4)**: [`docs/dg04/BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md)
- **Tóm tắt kết quả Run 4 (`DG-04-FIX`)**:
  - Run 4 (`DG-04-FIX`): `0` lỗi console; request `>= 400` duy nhất là `GET /api/v1/me/target -> 404` khi mở `/candidate` lúc chưa chọn vị trí mục tiêu (và ở Run 3 là `GET /api/v1/evaluations/4 -> 404` khi `mentor2` kiểm chứng anti-IDOR). Toàn bộ hạng mục `F1–F7` và walkthrough mục `4.1` đã kiểm chứng xanh trên stack Docker Compose mới; bộ **66** ảnh hợp lệ được cập nhật tại `docs/dg04/pr-screenshots/`.
  - Toàn bộ kiểm thử tự động sau chốt code: Backend `1445 tests / 96 classes`, Frontend `624 tests / 51 files` (20 lượt liên tiếp, `0` `act()` warnings, entry bundle gzip JS `89.56 kB`, CSS `14.68 kB`), E2E `31 suites / 364 cases / 2475 assertions` (`159` password & `54` SSO sign-ins).
- **Hạng mục `NOT VERIFIED`**: `(1)` trạng thái đang tải (skeleton) bằng độ trễ giả lập và `(2)` hết phiên giữa chừng bằng `401` thật do sandbox `/browser` không hỗ trợ `page.route` (được phủ thay thế bằng tải lại mất token -> `/login` -> đăng nhập lại quay đúng URL, dừng backend hiển thị lỗi, và Vitest mock/timer). Team Lead verification on 2026-11-29: the loading state and an expired session (simulated 401) were checked in a real browser.
- **Mô tả PR**: [`docs/dg04/PR_DESCRIPTION.md`](PR_DESCRIPTION.md)
