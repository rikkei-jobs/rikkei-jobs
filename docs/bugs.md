# Backlog lỗi (lập trong NT-08, xử lý ở NT-11)

Tái hiện ngày 23/12/2026 trên nhánh `develop` sau NT-16, dữ liệu mẫu profile dev. Mật khẩu tài khoản mẫu xem trong `e2e/helpers/company-fixtures.mjs`.

| Mã | Mức độ | Module | Người phụ trách | Trạng thái |
| --- | --- | --- | --- | --- |
| B01 | Cao | recruitment (giao diện ứng viên) | Trần Văn Mạnh | Mở |
| B02 | Trung bình | recruitment | Trần Văn Mạnh | Mở |
| B03 | Trung bình | recruitment (giao diện HR) | Trần Văn Mạnh | Mở |
| B04 | Trung bình | company | Trần Văn Mạnh | Mở |
| B05 | Trung bình | company (cơ sở dữ liệu) | Trần Văn Mạnh | Mở |
| B06 | Thấp | recruitment (Kanban) | Trần Văn Mạnh | Mở |
| B07 | Thấp | recruitment (Kanban) | Trần Văn Mạnh | Mở |
| B08 | Thấp | candidate | Trần Văn Mạnh | Mở |
| B09 | Thấp | candidate (giao diện nhân viên) | Trần Văn Mạnh | Mở |
| B10 | Thấp | recruitment (kiểm thử) | Trần Văn Mạnh | Mở |
| B11 | Thấp | tài liệu | Trần Văn Mạnh | Mở |

## B01. Tiêu đề tin tuyển dụng xếp mỗi chữ một dòng trên điện thoại

- Bước: đăng nhập `candidate1`, mở `/candidate/jobs/2` ở bề rộng 375px.
- Mong đợi: tiêu đề hiển thị ngang, hai nút nằm dưới tiêu đề.
- Thực tế: thẻ `h1` rộng 0px, cao hơn 500px; hai nút chiếm chỗ của tiêu đề.
- Ảnh: [B01](nt08/screenshots/B01-job-detail-375.jpg).

## B02. Vẫn mời "Ứng tuyển" khi đã nộp đơn

- Bước: đăng nhập `candidate1` (đã nộp đơn vào tin 2), mở `/candidate/jobs/2`.
- Mong đợi: nút hiển thị trạng thái "Đã ứng tuyển" và không bấm được.
- Thực tế: nút "Ứng tuyển" vẫn bật; máy chủ chỉ chặn khi gửi (409).

## B03. Tên ứng viên bị bóp hẹp ở trang chi tiết đơn

- Bước: đăng nhập `hr2`, mở `/hr/applications/1` ở bề rộng 1024px.
- Mong đợi: tên nằm trên một dòng, cụm nút xuống dòng khi thiếu chỗ.
- Thực tế: tiêu đề chỉ rộng 69px, tên và công ty bị ngắt giữa từ.
- Ảnh: [B03](nt08/screenshots/B03-application-detail-1024.jpg).

## B04. Form tạo tin cho sang bước 2 khi bước 1 còn trống

- Bước: đăng nhập `hr2`, mở `/hr/jobs/new`, không nhập gì, bấm thẻ "2. Kỹ năng yêu cầu".
- Mong đợi: ở lại bước 1 và chỉ ra trường thiếu.
- Thực tế: chuyển sang bước 2, không có thông báo. Nút lưu và gửi vẫn chặn đúng.

## B05. `job_skills` không có khoá ngoại tới `jobs`

- Bước: xem ràng buộc của bảng (`\d job_skills` trong `psql`).
- Mong đợi: khoá ngoại `job_id` tới `jobs(id)` vì hai bảng cùng module.
- Thực tế: không có khoá ngoại, cơ sở dữ liệu nhận cả dòng mồ côi.

## B06. Email trên thẻ Kanban bị ngắt giữa chừng

- Bước: đăng nhập `hr2`, mở `/hr/board`, chọn tin "Fresher Java Developer" ở bề rộng 1280px.
- Mong đợi: email ngắt tại `@` hoặc được cắt bằng dấu ba chấm.
- Thực tế: hiển thị `candidate1@rikkeijobs.tes` rồi `t` ở dòng sau.
- Ảnh: [B06](nt08/screenshots/B06-kanban-email-1280.jpg).

## B07. Bảng Kanban mặc định mở tin đã hết hạn

- Bước: đăng nhập `hr2`, mở `/hr/board`.
- Mong đợi: mở tin đang tuyển có đơn.
- Thực tế: chọn sẵn tin #12 đã hết hạn, sáu cột đều trống.

## B08. Lưu hồ sơ không có thông báo thành công

- Bước: đăng nhập `candidate1`, mở `/candidate/profile`, bấm "Lưu thông tin".
- Mong đợi: thông báo đã lưu.
- Thực tế: không có vùng trạng thái nào báo kết quả.

## B09. Nhật ký sửa hồ sơ không có tên người sửa

- Bước: đăng nhập `staff1`, sửa một hồ sơ trong hàng chờ rồi xem lịch sử.
- Mong đợi: tên cán bộ đã sửa.
- Thực tế: API chỉ trả `staffId` (`ProfileEditResponse`), giao diện không có tên để hiển thị. Xác nhận từ mã nguồn.

## B10. Ca kiểm thử UT-01 còn bị bỏ qua dù phụ thuộc đã có

- Bước: chạy `node e2e/run-all.mjs`, xem `TC-T1-UT01-15`.
- Mong đợi: ca chạy, vì bộ chuyển CV của HS-04 đã có trong `develop`.
- Thực tế: ca vẫn đánh dấu `skip` với lý do cũ.

## B11. Số liệu kiểm thử trong quy tắc dự án đã cũ

- Bước: so `.claude/rules/10-testing-strategy.md` với kết quả chạy.
- Mong đợi: số ca khớp thực tế.
- Thực tế: tài liệu ghi 1939 ca backend và 44 bộ e2e; thực chạy hơn 2100 ca và 58 bộ.
