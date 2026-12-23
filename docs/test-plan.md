# Kế hoạch kiểm thử xuyên suốt (NT-08)

## Cách chạy

```powershell
docker compose --env-file .env.example up -d --build --wait
```

```powershell
node e2e/run-all.mjs
```

Chỉ chạy bộ kiểm quyền và bảo mật:

```powershell
node --test e2e/tier4-scenarios/test_security_nt08.test.mjs
```

Ràng buộc cơ sở dữ liệu (cần Docker):

```powershell
cd backend; .\mvnw.cmd test "-Dtest=DatabaseConstraintIntegrationTest"
```

Cần cơ sở dữ liệu mới (dữ liệu mẫu của profile dev). Mỗi bước dưới đây được chạy tự động bằng ca kiểm thử ghi ở cột cuối, qua API thật và cổng web `:3000`.
Cột "Đạt" không thay cho việc xem giao diện; lỗi giao diện được ghi ở [bugs.md](bugs.md).

## Ứng viên

| # | Bước | Kết quả mong đợi | Kết quả | Ca kiểm thử |
| --- | --- | --- | --- | --- |
| 1 | Đăng nhập SSO từ LMS | Nhận JWT vai trò CANDIDATE | Đạt | TC-T1-SSO-01 |
| 2 | Đồng bộ hồ sơ, điểm và thực tập | Không nhân đôi dữ liệu | Đạt | TC-T1-NT05-03, TC-T1-TT01-01 |
| 3 | Tự đánh giá kỹ năng | Lưu và so sánh với điểm xác thực | Đạt | TC-T1-DG02-01 |
| 4 | Tạo và xuất CV | CV cập nhật theo hồ sơ, tải được PDF | Đạt | TC-T1-HS04-03 |
| 5 | Gửi công khai hồ sơ, được duyệt | HR chỉ thấy sau khi duyệt | Đạt | TC-T1-HS05-03, TC-T1-HS05-04 |
| 6 | Tìm việc, xem độ phù hợp | Lọc đúng, có phân tích kỹ năng | Đạt | TC-T1-DN04-01, TC-T1-DN04-03 |
| 7 | Ứng tuyển | Đơn kèm bản chụp CV; không nộp trùng | Đạt | TC-T1-UT01-11, TC-T1-UT01-10 |
| 8 | Chọn lịch phỏng vấn | Tạo phòng họp, gửi email | Đạt | TC-T1-UT06-04 |
| 9 | Nhận offer và đồng ý | Trạng thái HIRED, có hồ sơ việc làm | Đạt | TC-T1-UT07-07 |
| 10 | Học khoá bù kỹ năng | Hoàn thành làm tăng điểm xác thực | Đạt | TC-T1-DT02-05 |
| 11 | Luyện phỏng vấn AI | 5 câu hỏi, chấm điểm và tổng kết | Đạt | TC-T1-AI03-03 |

## Doanh nghiệp (HR)

| # | Bước | Kết quả mong đợi | Kết quả | Ca kiểm thử |
| --- | --- | --- | --- | --- |
| 1 | Đăng nhập lần đầu, đổi mật khẩu | Bị chặn đến khi đổi xong | Đạt | TC-T1-DN01-08, TC-T1-DN01-10 |
| 2 | Cập nhật hồ sơ công ty và logo | Lưu đúng, logo hiển thị | Đạt | TC-T1-DN01-12, TC-T1-DN05-05 |
| 3 | Tạo tin và ma trận kỹ năng | Tin ở trạng thái nháp | Đạt | TC-T1-DN02-02 |
| 4 | Gửi duyệt tin | Chờ duyệt, khoá sửa | Đạt | TC-T1-DN02-05 |
| 5 | Tìm ứng viên theo tin | Chỉ hồ sơ công khai, không lộ liên hệ | Đạt | TC-T1-DN03-02, TC-T1-UT03-01 |
| 6 | Lưu danh sách quan tâm và mời | Gửi email mời, không mời trùng | Đạt | TC-T1-DN03-03, TC-T1-DN03-04 |
| 7 | Xin mở liên hệ | Chỉ xem được sau khi nhân viên duyệt | Đạt | TC-T1-UT03-03 |
| 8 | Xử lý đơn trên bảng Kanban | Chỉ chuyển trạng thái hợp lệ | Đạt | TC-T1-UT04-05, TC-T1-UT04-04 |
| 9 | Đặt vòng phỏng vấn và chấm | Đúng thứ tự vòng | Đạt | TC-T1-UT02-06 |
| 10 | Gửi offer, xác nhận nhận việc | Email offer, xác nhận một lần | Đạt | TC-T1-UT07-05, TC-T1-UT07-07 |
| 11 | Xem báo cáo tuyển dụng | Chỉ số liệu công ty mình | Đạt | TC-T1-UT05-01, TC-T1-UT05-02 |

## Giảng viên (Mentor)

| # | Bước | Kết quả mong đợi | Kết quả | Ca kiểm thử |
| --- | --- | --- | --- | --- |
| 1 | Đăng nhập SSO | Vai trò MENTOR | Đạt | TC-T1-SSO-03 |
| 2 | Mở link đánh giá một lần | Đăng nhập đúng người được gán | Đạt | TC-T1-TT04-04 |
| 3 | Mở link sai hoặc hết hạn | 404 hoặc 410 | Đạt | TC-T1-TT04-03 |
| 4 | Xem việc cần đánh giá | Chỉ việc của mình | Đạt | TC-T1-DG04-01 |
| 5 | Chọn mẫu phiếu | Đúng mẫu theo ngữ cảnh | Đạt | TC-T1-DG01-01, TC-T1-DG01-02 |
| 6 | Lưu nháp | Giữ điểm đã nhập | Đạt | TC-T1-DG04-02 |
| 7 | Nộp phiếu | Sinh bằng chứng điểm xác thực | Đạt | TC-T1-DG01-03 |
| 8 | Sửa phiếu đã nộp | 409, chỉ đọc | Đạt | TC-T1-TT04-05 |
| 9 | Đánh giá người không được gán | Bị từ chối | Đạt | TC-T1-DG04-03 |

## Nhân viên Rikkei (Staff)

| # | Bước | Kết quả mong đợi | Kết quả | Ca kiểm thử |
| --- | --- | --- | --- | --- |
| 1 | Đăng nhập SSO | Vai trò STAFF | Đạt | TC-T1-SSO-04 |
| 2 | Tạo doanh nghiệp và tài khoản HR | Gửi email, không trả mật khẩu | Đạt | TC-T1-DN01-01, TC-T1-DN01-06 |
| 3 | Khoá và mở tài khoản HR | Token cũ mất hiệu lực | Đạt | TC-T1-DN05-04 |
| 4 | Duyệt hoặc từ chối tin | Tin đã duyệt mới hiện công khai | Đạt | TC-T1-DN07-01, TC-T1-DN07-02 |
| 5 | Duyệt hồ sơ công khai | Từ chối bắt buộc có lý do | Đạt | TC-T1-HS06-01, TC-T1-HS06-04 |
| 6 | Duyệt yêu cầu mở liên hệ | Có nhật ký truy cập | Đạt | TC-T1-UT03-04 |
| 7 | Xếp thực tập sinh vào đợt | Đồng bộ sang PM | Đạt | TC-T1-TT02-04 |
| 8 | Theo dõi bồi dưỡng và xuất Excel | Đúng bộ lọc | Đạt | TC-T1-DT04-01, TC-T1-DT04-03 |
| 9 | Xem đơn ứng tuyển toàn hệ thống | Chỉ đọc, không kéo thẻ | Đạt | TC-T1-UT02-09, TC-T1-UT04-06 |

## Quản trị viên (Admin)

| # | Bước | Kết quả mong đợi | Kết quả | Ca kiểm thử |
| --- | --- | --- | --- | --- |
| 1 | Đăng nhập SSO | Vai trò ADMIN | Đạt | TC-T1-SSO-05 |
| 2 | Thêm kỹ năng | Hiện trong danh mục; mã trùng bị 409 | Đạt | TC-T1-NT12-01 |
| 3 | Ngừng dùng và xoá kỹ năng | Không còn trong danh mục | Đạt | TC-T1-NT12-02 |
| 4 | Đổi trọng số nguồn điểm | Tổng khác 100 bị từ chối | Đạt | TC-T1-NT12-03 |
| 5 | Quản lý mẫu phiếu đánh giá | Thêm, sửa, xoá được | Đạt | TC-T1-NT12-04 |
| 6 | Sửa điểm, hồ sơ có lý do | Ghi nhật ký thay đổi | Đạt | TC-T1-NT12-05 |
| 7 | Xử lý báo cáo sai dữ liệu | Ứng viên thấy kết quả | Đạt | TC-T1-NT12-06 |
| 8 | Vai trò khác gọi API quản trị | 403, khách 401 | Đạt | TC-T1-NT12-07 |
