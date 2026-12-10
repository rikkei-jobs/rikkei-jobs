# T022E38 — HS-02: Hồ sơ của tôi

Branch: `feature/t022e38-ho-so-cua-toi`. PR target: `develop`.

## English

### Behaviour

`GET /api/v1/profiles/me` creates the profile on first read from the mock LMS
(`GET /lms/students/{lmsUserId}`): full name, email, program, class code and course name. Those
five fields are owned by the LMS and are returned read-only. When the LMS is unreachable a local
profile is still created with empty LMS fields so the screen keeps working.

`PUT /api/v1/profiles/me` accepts only the personal fields (name, date of birth, gender, phone,
email, address, avatar, headline, summary, visibility). The update payload has no `program`,
`classCode` or `courseName`, so a caller sending them cannot change them; they are ignored.

Visibility reuses the pre-existing `candidate_profiles.is_public` column from V3
(`PRIVATE` = `false`, default) so HS-01, HS-04 and the public profile page keep a single source of
truth.

Educations and certificates are owned rows (`educations`, `certificates`) with full CRUD, always
scoped to the authenticated candidate: another user's id yields `404 NOT_FOUND` rather than `403`
so ids are not enumerable.

`PUT /api/v1/profiles/me/self-skills` replaces the candidate's self-declared skills and recomputes
scores. Rows are written to `skill_evidences` with `source = SELF`, `verified = false` (HS-01
table), which is what makes the Skill Profile render the `"Tự khai"` label. Verified evidence is
never touched.

`POST /api/v1/files` accepts PDF, JPG or PNG up to 5 MB and decides the real type from the content
(magic bytes, plus a full ImageIO decode for images), never from the extension alone. A file that
is renamed from `.exe` to `.pdf` is rejected. `GET /api/v1/files/{id}` serves the file back to its
owner only.

### Run

Use the repository's existing development setup in
[local development](../02-local-development-troubleshooting.md). No dependency versions changed.
Flyway applies the new V31 production DDL; existing migrations remain unchanged, and V32 is a dev
seed. The candidate module owns `candidate_profiles` (extended), `educations`, `certificates` and
`candidate_files`. No cross-module foreign keys were added: `user_id` stays a plain scalar.

Multipart limits moved from 2 MB/3 MB to 5 MB/6 MB in `application.yml` to match the HS-02
acceptance criteria, and the frontend Nginx proxy (`client_max_body_size 6m`) accepts the same
6 MB request so a 5 MB file also uploads through port 3000.

HR can download a candidate file only when the profile is public and the file is attached to a
visible portfolio project; files of hidden projects and certificates return 404. A profile row
created without LMS data is filled from the LMS on a later read while program, class or course is
still empty (full name and email are filled only if empty).

### API examples

All paths use the common `/api/v1` prefix.

- `GET /profiles/me`: profile with `program`, `classCode`, `courseName` and `publicProfile`.
- `PUT /profiles/me`: validated update, returns the saved profile.
- `GET|POST /profiles/me/educations`, `PUT|DELETE /profiles/me/educations/{id}`
- `GET|POST /profiles/me/certificates`, `PUT|DELETE /profiles/me/certificates/{id}`
- `PUT /profiles/me/self-skills`: `[{"skillId": 1, "selfScore": 75}]`, returns the updated skill
  profile.
- `POST /files`: multipart field `file`, returns `{"id": 1, "url": "/api/v1/files/1", "fileType": "PDF"}`.

Example update:

```json
{
  "fullName": "Nguyễn Văn An",
  "dob": "2003-04-12",
  "gender": "MALE",
  "phone": "0901234567",
  "email": "candidate1@rikkeijobs.test",
  "address": "Hà Nội",
  "headline": "Lập trình viên Backend",
  "summary": "Sinh viên kỹ sư phần mềm.",
  "publicProfile": true
}
```

### Samples and acceptance checks

Dev seed `V32__dev_candidate_profile_seed.sql` fills profiles for `candidate1..3` (candidate2 is
public) plus sample educations and certificates.

Screenshots from a live run against the mock LMS (candidate1, `/candidate/profile`):

![Profile overview with the LMS-locked block](../images/hs-02-profile-overview.png)

![Self-assessed skills in edit mode with verified and self-declared badges](../images/hs-02-self-skills-edit.png)

![Certificate form with the 5 MB attachment field](../images/hs-02-certificate-form.png)

![Client-side phone validation blocking the save](../images/hs-02-validation-errors.png)

Mapping to the acceptance criteria:

- First login for `candidate1` shows program, class and course from the mock LMS.
- `PUT` with `classCode` is ignored because the field is not part of the update model; the stored
  LMS values are unchanged (`CandidateProfileHs02Test.updateDoesNotTouchLmsFields`).
- A 4 MB PDF is accepted; a 6 MB file and an `.exe` renamed to `.pdf` are rejected
  (`CandidateFileValidatorTest`).
- Adding a self-declared skill makes it appear in the Skill Profile with the `"Tự khai"` label.
- Education and certificate create/update/delete are covered end-to-end by the FE tests.

## Tiếng Việt

### Hành vi

`GET /api/v1/profiles/me` tạo hồ sơ ở lần đọc đầu tiên từ mock LMS
(`GET /lms/students/{lmsUserId}`): họ tên, email, hệ, lớp, khoá. Năm trường này thuộc LMS và chỉ
đọc. Khi LMS không phản hồi, hồ sơ cục bộ vẫn được tạo với các trường LMS để trống để màn hình
không bị chặn.

`PUT /api/v1/profiles/me` chỉ nhận các trường cá nhân. Payload cập nhật không có `program`,
`classCode`, `courseName` nên dù client gửi lên cũng không thay đổi được.

Trạng thái công khai dùng lại cột `candidate_profiles.is_public` có từ V3
(`PRIVATE` = `false`, mặc định) để HS-01, HS-04 và trang hồ sơ công khai đọc cùng một nguồn.

Học vấn và chứng chỉ là các bảng riêng (`educations`, `certificates`) với CRUD đầy đủ, luôn giới
hạn theo ứng viên đang đăng nhập: id của người khác trả `404 NOT_FOUND` thay vì `403` để không
liệt kê được id.

`PUT /api/v1/profiles/me/self-skills` thay thế toàn bộ kỹ năng tự khai rồi tính lại điểm. Dữ liệu
ghi vào `skill_evidences` với `source = SELF`, `verified = false` (bảng của HS-01), nhờ đó Hồ sơ
năng lực hiển thị nhãn `"Tự khai"`. Kỹ năng đã xác thực không bị ảnh hưởng.

`POST /api/v1/files` nhận PDF, JPG hoặc PNG tối đa 5 MB và xác định loại thật từ nội dung (magic
bytes, kèm giải mã ImageIO cho ảnh), không chỉ xem phần mở rộng. Tệp `.exe` đổi tên thành `.pdf`
bị từ chối. `GET /api/v1/files/{id}` chỉ chủ sở hữu tải được.

### Chạy

Dùng hướng dẫn phát triển hiện có tại
[local development](../02-local-development-troubleshooting.md). Không thay đổi phiên bản phụ
thuộc. Flyway áp dụng V31 (DDL production) và V32 (seed dev). Module candidate sở hữu
`candidate_profiles` (mở rộng), `educations`, `certificates`, `candidate_files`. Không thêm khóa
ngoại chéo module: `user_id` vẫn là scalar.

Giới hạn multipart tăng từ 2 MB/3 MB lên 5 MB/6 MB trong `application.yml` để khớp tiêu chí
nghiệm thu; proxy Nginx của frontend (`client_max_body_size 6m`) nhận cùng mức 6 MB nên tệp 5 MB
tải lên được qua cổng 3000.

HR chỉ tải được tệp của ứng viên khi hồ sơ công khai và tệp thuộc một dự án portfolio đang hiển
thị; tệp của dự án ẩn và chứng chỉ trả 404. Hồ sơ đã có bản ghi nhưng thiếu dữ liệu LMS sẽ được lấy
lại từ LMS ở lần đọc sau khi hệ, lớp hoặc khoá còn trống (họ tên và email chỉ điền khi đang trống).

### Kiểm chứng

- `cd backend && ./mvnw spotless:check spotbugs:check` — sạch.
- `cd backend && ./mvnw test -Dtest='CandidateProfileHs02Test,CandidateFileValidatorTest'` — 13/13.
- `cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run build` —
  611 test, build thành công.
