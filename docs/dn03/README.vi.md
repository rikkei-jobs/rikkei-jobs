# DN-03 (T0232EA) — Giao diện doanh nghiệp: quản lý JD & tìm ứng viên theo JD

> **Phiên bản tiếng Anh**: [`README.md`](./README.md) · **Quyết định kiến trúc**: [`DECISIONS.md`](./DECISIONS.md)

**DN-03 (`T0232EA`)** bổ sung thống kê số đơn ứng tuyển theo trạng thái trên trang **"JD của tôi"**, màn hình **"Tìm ứng viên"** theo điểm khớp `DN-06` (`70/30`) chỉ hiển thị ứng viên `ACTIVE` & `HS-05 PUBLIC` (không lộ `email`/`phone`), quản lý danh sách quan tâm, gửi lời mời ứng tuyển (email bất đồng bộ qua Mailpit + hộp thư `/candidate/invitations`), và nối thật `UT-01 <-> HS-04 CvPort` (Option A).

---

## 1. Kiến trúc & Phạm vi

### 1.1 Cơ sở dữ liệu (`Flyway V79`)

- `backend/src/main/resources/db/migration/V79__shortlists_and_job_invitations.sql`:
  - Bảng `shortlists (id, job_id, user_id, note, created_by, created_at)` với `uq_shortlists_job_user` và `idx_shortlists_job_created`.
  - Bảng `job_invitations (id, job_id, user_id, message, status, created_by, created_at, updated_at)` với `uq_job_invitations_job_user`, `chk_job_invitations_status IN ('SENT', 'APPLIED', 'DECLINED')`, `chk_job_invitations_message_not_blank`, cùng hai chỉ mục `idx_job_invitations_user_created` và `idx_job_invitations_job_status`.
  - Chỉ lưu khóa ID dạng scalar theo Rule 14. Tổng số migration sau `V79`: **`33` production** và **`59` dev**.

### 1.2 Backend Controllers, Tích hợp & Bảo mật

1. **HR Sourcing (`HrJobSourcingController`, `ROLE_HR`, `404` anti-IDOR)**:
   - `GET /api/v1/companies/me/jobs/summary`: trả về các JD của doanh nghiệp HR kèm `statusCounts` (`submitted`, `screening`, `interview`, `offer`, `hired`, `rejected`), `totalApplications` và `shortlistCount` bằng truy vấn gộp `O(1)` (giữ nguyên `/api/v1/companies/me/jobs`).
   - `GET /api/v1/jobs/{id}/candidates?minScore=&skillIds=&page=&size=`: chỉ trả về ứng viên `ACTIVE` đạt chuẩn công khai 2 khóa **HS-05** (`publicProfile && visibility == PUBLIC`), sắp xếp cố định `score DESC, userId ASC`, tuyệt đối không trả `email`/`phone`.
   - `GET /api/v1/jobs/{id}/shortlist`, `POST /api/v1/jobs/{id}/shortlist/{userId}` (`201` tạo mới / `200` cập nhật ghi chú), `DELETE /api/v1/jobs/{id}/shortlist/{userId}` (`204`).
   - `POST /api/v1/jobs/{id}/invite/{userId}`: yêu cầu JD đang `APPROVED`, còn hạn và doanh nghiệp không bị khóa; chặn mời trùng cùng ứng viên vào cùng JD bằng `409 DUPLICATE_JOB_INVITATION`; ẩn hoàn toàn email/SĐT trong JSON trả về và gửi email tiếng Việt bất đồng bộ sau commit qua `JobInvitationNotificationListener` (`AFTER_COMMIT` -> Mailpit).
2. **Lời mời phía Ứng viên (`CandidateInvitationController`, `ROLE_CANDIDATE`) & Option A `CvPort`**:
   - `GET /api/v1/me/invitations`: trả về danh sách lời mời kèm `jobEligibleToApply`.
   - `POST /api/v1/me/invitations/{id}/decline`: khóa `PESSIMISTIC_WRITE` kiểm tra sở hữu (`404` anti-IDOR), chỉ cho phép từ `SENT -> DECLINED` (`409` nếu đã `APPLIED` hoặc `DECLINED`).
   - `ApplicationPersistenceTxService`: tự động chuyển lời mời `SENT -> APPLIED` trong giao dịch `POST /api/v1/jobs/{id}/apply` và bảo toàn trạng thái `DECLINED` trước đó.
   - `RecruitmentCvPortConfig.hs04CvPort` + `CandidatePublicService.getOwnedCvSnapshot`: nối thật adapter lấy bản chụp PDF CV từ `HS-04` (`404` nếu CV không tồn tại hoặc thuộc người khác; không gắn `@Primary` để giữ nguyên test double `@Primary`).
3. **OpenAPI**: **`137` paths / `157` operations** trên `/api/api-docs`; **`4/4`** trên `/api/api-docs/public-jobs`.

### 1.3 Giao diện Frontend (`Direction A`, `0 B` CSS mới)

- **Tách biệt API tránh xung đột**: toàn bộ API mới của `DN-03` nằm trong `frontend/src/features/recruitment/api/jobCandidatesApi.ts`; `recruitmentApi.ts:593-633` chỉ sửa `fetchCandidateCvs` sang `GET /api/v1/cvs`.
- **HR `"JD của tôi"` (`/hr/jobs`, `HrJobsPage.tsx`)**: bổ sung cột trạng thái đơn ứng tuyển (`Mới nộp`, `Sàng lọc`, `Phỏng vấn`, `Offer`, `Trúng tuyển`, `Từ chối`), bộ đếm quan tâm và nút `"Tìm ứng viên"` (`/hr/jobs/:jobId/candidates`), kèm sửa rule preload ở `App.tsx`.
- **HR `"Tìm ứng viên"` (`/hr/jobs/:jobId/candidates`, `HrJobCandidateSearchPage.tsx`)**: hai tab `"Ứng viên phù hợp"` và `"Danh sách quan tâm"`, bộ lọc `minScore` & kỹ năng, thẻ ứng viên (tên, lớp, điểm khớp `DN-06`, kỹ năng đạt/thiếu, không PII), nút `"Quan tâm"` và hộp thoại `.rj-dialog` `"Mời ứng tuyển"`.
- **Ứng viên `"Lời mời ứng tuyển"` (`/candidate/invitations`, `CandidateInvitationsPage.tsx`)**: gắn vào menu điều hướng (`ROLE_MENU_CONFIG`), hiển thị thông tin JD/lời nhắn/trạng thái (`SENT` / `APPLIED` / `DECLINED`), mở `<ApplyDialog />` khi `jobEligibleToApply === true` (tự khóa nút kèm gợi ý khi JD đóng/hết hạn), và hộp thoại `.rj-dialog` xác nhận từ chối.
- **Ngân sách CSS**: **`0 B` CSS mới** (`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9` <= `31,744 B`).

---

## 2. Hướng dẫn chạy & Dữ liệu mẫu

```powershell
# Khởi chạy stack đầy đủ
docker compose --env-file .env.example up -d --build --wait

# Chạy kiểm thử Backend DN-03
mvn -f backend/pom.xml test -Dtest=HrSourcingServiceImplTest,CandidateInvitationServiceImplTest,HrJobSourcingControllerIntegrationTest

# Chạy kiểm thử Frontend & build
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

- **Tài khoản mẫu**: Xem [Tài khoản mẫu mặc định (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) (không lưu mật khẩu dạng plain text trong tài liệu):
  - `hr2@rikkeijobs.test` (Công ty 2, sở hữu `V12 Job #2` `APPROVED` & `Job #8` `APPROVED`) -> tài khoản khuyến nghị để kiểm thử `/hr/jobs` và `/hr/jobs/2/candidates` (giữ nguyên `hr1@rikkeijobs.test` với `must_change_password = TRUE`).
  - `candidate2@rikkeijobs.test` (`userId = 2`, `HS-05` `PUBLIC`, `classCode = KS25-CNTT2`, sở hữu `cvId = 3` trong `V52`) -> xuất hiện trong `/jobs/2/candidates`, nhận email Mailpit tại `http://127.0.0.1:8025` và phản hồi tại `/candidate/invitations`.
  - `candidate1@rikkeijobs.test` (`PRIVATE`) và `candidate3@rikkeijobs.test` (`REJECTED`) -> bị loại khỏi `/jobs/{id}/candidates` và `/shortlist`.

---

## 3. Trạng thái kiểm chứng

Xem [`VERIFICATION.md`](./VERIFICATION.md) để tra cứu toàn bộ bằng chứng **ALL GATES VERIFIED PASS** (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,050/2,050`, SpotBugs `0/0`, Real LSP `70/70 0/0`, Vitest `97/97` x3 `1,103/1,103` `0 act()`, CSS `31,692 B` Node / `31,557 B` GNU, Contrast `149/149`, Fresh Docker E2E `50/50` suites, Gate 2 `0` defects, và `/browser` Batch 1 & Batch 2 **PASS 100%**).
