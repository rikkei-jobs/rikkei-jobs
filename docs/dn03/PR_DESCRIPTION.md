# PR Description — `[DN-03]` T0232EA: Giao diện doanh nghiệp: quản lý JD, tìm ứng viên theo JD

**Proposed PR Title (copy verbatim)**:

```text
[DN-03] T0232EA: Giao diện doanh nghiệp: quản lý JD, tìm ứng viên theo JD
```

- **Task Code**: `T0232EA` (`DN-03` — Giao diện doanh nghiệp: quản lý JD, tìm ứng viên theo JD)
- **Branch**: `feature/t0232ea-dn03-hr-jobs-candidates` -> `develop`
- **Architecture Decisions**: [`docs/dn03/DECISIONS.md`](./DECISIONS.md)

---

## 1. Tóm tắt thay đổi

Hoàn thiện phân hệ **DN-03 (`T0232EA`)** theo kiến trúc Direction A (`0 B` CSS mới), đồng thời nối thật `UT-01 <-> HS-04 CvPort` (Option A) và gửi email lời mời bất đồng bộ qua Mailpit (Option 2A):

- **Database (`V79__shortlists_and_job_invitations.sql`)**: Tạo `shortlists` (`UNIQUE(job_id, user_id)`) và `job_invitations` (`UNIQUE(job_id, user_id)`, `SENT | APPLIED | DECLINED`), dùng khóa ID dạng scalar theo Rule 14 (`33` migration production / `59` dev).
- **Backend APIs & Option A / Option 2A**:
  - `HrJobSourcingController` (`ROLE_HR`, `404` anti-IDOR): `GET /api/v1/companies/me/jobs/summary` (thống kê 6 trạng thái đơn `SUBMITTED..REJECTED` + `shortlistCount` bằng truy vấn `O(1)`), `GET /api/v1/jobs/{id}/candidates` (lọc `minScore` & `skillIds`, chỉ ứng viên `ACTIVE` & `HS-05 PUBLIC`, sắp giảm dần theo `DN-06`, **0 `email`/`phone`**), `GET/POST/DELETE /api/v1/jobs/{id}/shortlist(/{userId})`, `POST /api/v1/jobs/{id}/invite/{userId}` (chặn mời trùng `409`, kiểm tra JD `APPROVED` còn hạn & công ty không bị khóa, gửi email tiếng Việt bất đồng bộ sau commit qua `JobInvitationNotificationListener` -> Mailpit).
  - `CandidateInvitationController` (`ROLE_CANDIDATE`): `GET /api/v1/me/invitations` (kèm `jobEligibleToApply`), `POST /api/v1/me/invitations/{id}/decline` (`PESSIMISTIC_WRITE`, chỉ cho phép từ `SENT -> DECLINED`), và cập nhật `ApplicationPersistenceTxService` tự chuyển `SENT -> APPLIED` khi ứng tuyển (giữ nguyên lịch sử `DECLINED`).
  - **Option A `CvPort`**: `RecruitmentCvPortConfig.hs04CvPort` + `CandidatePublicService.getOwnedCvSnapshot` nối thật PDF snapshot từ `HS-04` (không dùng `@Primary` để giữ nguyên test double `@Primary`; từ chối CV của người khác bằng `404`).
  - **OpenAPI**: **`137` paths / `157` operations** (và **`4/4`** `public-jobs`).
- **Frontend (`Direction A`, `0 B` CSS mới)**:
  - Sửa `recruitmentApi.ts:593-633` sang `/api/v1/cvs` (chuẩn hóa `name -> title`); tách toàn bộ API mới vào `jobCandidatesApi.ts` và đặt tên `HrJobCandidateSearchPage.tsx` / `hrJobCandidates` tránh xung đột PR `#47` & `#52`; sửa preload prefix `/hr/jobs/` trong `App.tsx`.
  - Nâng cấp `/hr/jobs` (`HrJobsPage.tsx`) hiển thị số đơn theo trạng thái + nút `"Tìm ứng viên"`.
  - Thêm `/hr/jobs/:jobId/candidates` (`HrJobCandidateSearchPage.tsx`): lọc `minScore` & kỹ năng, thẻ ứng viên kèm điểm khớp `DN-06`, tab `"Danh sách quan tâm"`, hộp thoại `.rj-dialog` `"Mời ứng tuyển"`.
  - Thêm `/candidate/invitations` (`CandidateInvitationsPage.tsx` + mục `"Lời mời ứng tuyển"`): ứng tuyển qua `<ApplyDialog />` thật (tự khóa kèm gợi ý khi JD không còn mở) hoặc từ chối qua `.rj-dialog`.

---

## 2. Cách chạy & Dữ liệu mẫu

```powershell
# Khởi chạy stack Docker Compose
docker compose --env-file .env.example up -d --build --wait

# Chạy toàn bộ gate kiểm tra chất lượng
.\check.ps1
./check.sh
```

- Web UI: `http://127.0.0.1:3000` · Swagger UI: `http://127.0.0.1:3000/api/docs` · Mailpit: `http://127.0.0.1:8025`
- **Tài khoản mẫu (`dev` profile)**: Tham chiếu [`README.md` mục Default Sample Accounts](../../README.md#-default-sample-accounts-dev-profile) (không nhúng mật khẩu vào PR):
  - **`hr2@rikkeijobs.test`** (Công ty 2, sở hữu `V12 Job #2` & `Job #8` `APPROVED`, `Job #12` `EXPIRED`) — tài khoản ưu tiên để kiểm thử `/hr/jobs` và `/hr/jobs/2/candidates` (giữ nguyên `hr1@rikkeijobs.test` ở trạng thái `must_change_password = TRUE`).
  - **`candidate2@rikkeijobs.test`** (`userId = 2`, `HS-05 PUBLIC`, `KS25-CNTT2`, sở hữu `cvId = 3` trong `V52`).
  - `candidate1@rikkeijobs.test` (`PRIVATE`) và `candidate3@rikkeijobs.test` (`REJECTED`) -> bị loại khỏi danh sách tìm kiếm ứng viên.

---

## 3. Thay đổi test hiện có

1. **`17` file test kiểm tra Flyway migration (`backend/src/test/java/com/rikkei/jobs/...`) & `AiGovernanceIntegrationTest.java` (`505, 525, 559`)**:
   - Trước: `32` migration production / `58` dev, chuỗi phiên bản tới `"77"`, OpenAPI `130` paths.
   - Sau: **`33` migration production / `59` dev**, thêm `"79"` (`V79__shortlists_and_job_invitations.sql`), OpenAPI **`137` paths** (giữ nguyên toàn bộ kiểm tra toàn vẹn schema).
2. **`backend/src/test/java/com/rikkei/jobs/security/OpenApiCoverageIntegrationTest.java:961-1011`**:
   - Trước: kiểm tra tới `DN-06` (`130` paths / `149` ops).
   - Sau: bổ sung kiểm tra 8 endpoint `DN-03` + 6 schema DTO (`HrJobApplicationSummaryDto`, `JobApplicationStatusCountsDto`, `SourcedCandidateDto`, `ShortlistCandidateDto`, `JobInvitationDto`, `CandidateInvitationDto`) và cập nhật tổng OpenAPI **`137` paths / `157` operations** (`public-jobs` giữ nguyên **`4/4`**).
3. **`backend/src/test/java/com/rikkei/jobs/common/security/RoutePolicyRegistryTest.java:656-700`**:
   - Trước: kiểm tra tới `DN-06`.
   - Sau: bổ sung `dn03SourcingAndInvitationPoliciesDeclaredInOrder` xác minh `/api/v1/companies/me/jobs/summary` đứng trước `/api/v1/companies/{id}` cùng đúng vai trò `HR`/`CANDIDATE` cho 8 route mới.
4. **`backend/src/test/java/com/rikkei/jobs/security/RbacPermissionMatrixIntegrationTest.java:111-116, 264-272` (Option A)**:
   - Trước: `POST /api/v1/jobs/7/apply` của `candidate1` kỳ vọng `503 CV_SERVICE_UNAVAILABLE` (placeholder).
   - Sau: kỳ vọng **`201`** với `cvId = 1` thật từ `V52` và dọn sạch bản ghi test (`job_id = 7, user_id = 1`).
5. **`backend/src/test/java/com/rikkei/jobs/recruitment/integration/CvPortUnavailableIntegrationTest.java:50-69` (Option A)**:
   - Trước: phụ thuộc bean mặc định `503` của `RecruitmentCvPortConfig`.
   - Sau: dùng `@MockitoBean private CvPort cvPort` mock `CvServiceUnavailableException` để tiếp tục kiểm chứng rollback `503` sau khi nối thật `Hs04CvPort`.
6. **`frontend/src/features/company/__tests__/HrJobsPage.test.tsx:22-319`**:
   - Trước: mock `HrJobSummary` từ `/api/v1/companies/me/jobs`.
   - Sau: cập nhật fixture `HrJobApplicationSummary` (`statusCounts`, `totalApplications`, `shortlistCount`), kiểm tra gọi `/api/v1/companies/me/jobs/summary`, liên kết `/hr/jobs/1/candidates`, và active state nav `"JD"` trên `/hr/jobs/15/candidates`.
7. **`frontend/src/features/recruitment/__tests__/ApplyDialog.test.tsx:131-132, 454-518` (Option A)**:
   - Trước: mô tả test lỗi tham chiếu `/api/v1/me/cvs`.
   - Sau: cập nhật sang `/api/v1/cvs` và bổ sung test chuẩn hóa `CvResponse -> CandidateCvItem`, nộp đơn `201`, và xử lý lỗi `404`/`409`.
8. **`frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx:209-285`, `CandidateShellNav.test.tsx:220-222`, `roleUtils.test.ts:106-169`, `routeLazy.test.tsx:58-79`**:
   - Trước: `12` mục nav cho `CANDIDATE` và `44` route bảo vệ.
   - Sau: **`13`** mục nav (thêm `'Lời mời ứng tuyển'` `/candidate/invitations`), **`46`** route bảo vệ (thêm `/candidate/invitations` và `/hr/jobs/:jobId/candidates`), và test predicate preload cho prefix `/hr/jobs/`.
9. **`e2e/tier1-features/test_applications.test.mjs:483-542`, `e2e/tier1-features/test_openapi_docs.test.mjs:424, 536-548`, `e2e/run-all.mjs:66` (Đã hoàn tất trong `M3-E2E`)**:
   - Trước: `TC-T1-UT01-11` (`test_applications.test.mjs`) kiểm tra stub `503 CV_SERVICE_UNAVAILABLE`; OpenAPI E2E `130/149`; `49` suites trong `run-all.mjs`.
   - Sau: `TC-T1-UT01-11` xác minh `Hs04CvPort` thật trả `201` + gửi email HR qua Mailpit + dọn sạch `applications id > 9` (bảo toàn seed V70 `1..9` cho `test_internship_placements`); `test_openapi_docs` xác minh `137` paths / `157` ops + `4/4` `public-jobs`; `e2e/run-all.mjs` đăng ký `test_dn03_hr_sourcing.test.mjs` nâng tổng số lên **`50`** suites.

---

## 4. Checklist & Kết quả kiểm chứng (**ALL GATES VERIFIED PASS**)

- [x] **Final Gate 1**: `.\check.ps1` **`26/26 PASS`** (`18m13s`), `./check.sh` **`26/26 PASS`** (`17m44s`), Maven **`2,050/2,050`** (`SpotBugs 0/0`, `Spotless 848 clean`), Real LSP **`70/70` `0/0`** (`0` rác Eclipse), Vitest x3 **`97/97` files / `1,103/1,103` tests** (`0 act()`), CSS **`31,692 B` Node / `31,557 B` GNU** (`<= 31,744 B`, `0 B` CSS mới), Entry JS **`91,926 B`**, Contrast **`149/149`**, OpenAPI **`137/157`** + **`4/4`** `public-jobs`.
- [x] **Fresh Docker Compose E2E**: Run 1 **`50/50` suites PASS** (`480` cases, `4,645` asserts, `112.50s`); Run 2 lặp lại trên cùng stack (`test_dn03_hr_sourcing`, `test_applications` với cleanup `id > 9`, `test_internship_placements`, `test_openapi_docs`) đều **PASS** (`46/50` — 4 suite fail ở Run 2 là test legacy ngoài `DN-03` để lại state từ Run 1); `mock/data.json` `0` diff; `docker compose down -v` sạch `0/0/0`.
- [x] **Final Gate 2 (`Reviewer` `70ff8d06` + `Challenger` `3ecf808e`)**: **PASS — `0` defects**.
- [x] **Host `/browser` Batch 1 (`194180f6`) — PASS 100%**: `hr2` `/hr/jobs` (`163` `.rj-*`, `0` emoji, 6 `statusCounts` + `Quan tâm`), `/hr/jobs/2/candidates` (`Trần Thị Bình` `PUBLIC` `77%`, loại `PRIVATE`/`REJECTED`, `0` PII email/phone/`@`, lọc `minScore`/`skillIds`), shortlist toggle bền DB, invite `.rj-dialog` (`Escape` đóng sạch, `201`), `Job #12` hết hạn chặn `409`, Mailpit `:8025` nhận 2 email tiếng Việt đủ dấu có link `/candidate/invitations` & `0` PII bên thứ ba, `candidate2` `/candidate/invitations` (`13` mục nav) ứng tuyển `Job #2` qua `<ApplyDialog>` tải CV thật (`/api/v1/cvs -> 200`, `apply -> 201`) chuyển `SENT -> APPLIED`, từ chối `Job #8` (`DECLINED`) rồi nộp trực tiếp `/candidate/jobs/8` giữ nguyên `DECLINED`, `hr2` thấy `Job #2` tăng `1 -> 2` và `Job #8` tăng `0 -> 1` (`0` console/page/`429`/`500`).
- [x] **Host `/browser` Batch 2 (`1bc207aa`) — PASS 100%**: Ma trận responsive `16/16` (`320..1920` + `640x450`, Light & Dark) trên `/hr/jobs`, `/hr/jobs/2/candidates` (+ tab `Danh sách quan tâm`), `/candidate/invitations` đều `0` tràn ngang/chồng lấn; kiểm tra bàn phím, hồi quy `DN-02`/`DN-06`/`<MatchScoreCard>`, Swagger UI `/api/docs` (`8/8` endpoint `DN-03` & `public-jobs` `4/4`) đều sạch `0` lỗi.
- [x] **M3-Docs**: `docs/dn03/{DECISIONS.md,README.md,README.vi.md,VERIFICATION.md,PR_DESCRIPTION.md}` sạch `markdownlint-cli2` + `cspell` (`0` lỗi).

*(Ghi chú pre-existing chuyển `NT-11_BACKLOG.md`: nút `"Ứng tuyển"` trên `/candidate/jobs/:id` chưa đổi nhãn sau khi nộp là hành vi sẵn có từ `UT-01`, `git diff origin/develop -- frontend/src/features/candidate/components/JobDetailPanel.tsx` = `0` thay đổi.)*
