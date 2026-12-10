# T022EFA — HS-06: Giao diện cán bộ duyệt hồ sơ

Nhánh: `feature/T022EFA-staff-profile-review` (dựa trên `feature/T023D34-lms-course-enrollment` của DT-02, kèm phần HS-05 từ PR #32 vì HS-05 chưa vào `develop`). Mục tiêu PR: `develop`.

## English

### Behaviour

STAFF opens **Duyệt hồ sơ** (`/staff/profile-reviews`) and works the PENDING queue oldest-first:

- Queue rows show name, class code, course, submission date and how many times the candidate was
  sent back (`rejectedTimes`, counted from `profile_reviews` REJECT rows). Filters: name search
  (debounced, over the loaded page), class code and course (server-side). Pagination is 1-based,
  default 20, maximum 100.
- The preview shows exactly what recruiters see after approval — headline, summary, skills
  (verified vs self-declared), education, certificates — with **email/phone always masked**
  (UT-03 contact-hiding applied here until UT-03 lands) and address omitted entirely. Neither
  field exists in the preview DTO, so nothing can leak.
- **Duyệt** approves PENDING → PUBLIC; **Trả lại** requires a reason, then REJECTED. After either
  decision the screen automatically moves to the next candidate in the queue.
- **Sửa phần tự khai** lets STAFF correct HEADLINE, SUMMARY or a SELF_SKILL score, always with a
  mandatory reason. Every correction writes one `profile_edits` row (old/new value, reason,
  staff id). Verified scores are never writable here — unknown fields such as `VERIFIED_SCORE`
  or `EMAIL` return 400.

HS-05 foundation (carried from PR #32, still unmerged): `visibility` review gate
(PRIVATE → PENDING → PUBLIC/REJECTED) on `candidate_profiles`, `profile_reviews` audit trail,
candidate publish/withdraw/history endpoints, and the shared recruiter-visibility predicate
(`is_public AND visibility = PUBLIC`) enforced in skills, portfolio, files, evaluations and
`CandidatePublicService`. HS-02 edits can no longer flip `publicProfile` (400 when true).

### Run

Use the repository development setup in [local development](../02-local-development-troubleshooting.md):
`docker compose up -d --build`. Flyway applies V35 (HS-05), V36 (dev seed), V43
(`profile_edits` + queue indexes) and V44 (HS-06 queue seed).

Log in as `staff1@rikkeijobs.test` / `Test@123` → **Duyệt hồ sơ**. Sample queue: candidate1
(PENDING, submitted 2 days ago, class KS25-CNTT1) first, then candidate3 (PENDING, 1 day ago,
previously rejected once in seed history). candidate2 is already PUBLIC. OpenAPI in dev at
`/api/docs`: **79 paths / 91 operations**.

### API

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/staff/profile-reviews?status=PENDING&q=&classCode=&courseName=` | STAFF | PENDING queue, oldest first |
| `GET /api/v1/staff/profiles/{userId}/preview` | STAFF | Recruiter preview; contacts masked |
| `POST /api/v1/staff/profiles/{userId}/approve` | STAFF | PENDING → PUBLIC, else 409 |
| `POST /api/v1/staff/profiles/{userId}/reject` | STAFF | `{reason}` required; PENDING → REJECTED |
| `PUT /api/v1/staff/profiles/{userId}/self-declared` | STAFF | `{field, value, reason, skillId?}` → preview |
| `GET /api/v1/profiles/me/visibility` · `POST .../publish` · `POST .../withdraw` · `GET .../review-history` | CANDIDATE | HS-05 publication controls |

HR/CANDIDATE on any staff URL → 403; anonymous → 401; missing profile → 404. All nine new
operations carry `@PreAuthorize`, `RoutePolicyRegistry` entries and OpenAPI annotations; parity
is enforced by `RbacEndpointPolicyCoverageIntegrationTest`, `OpenApiCoverageIntegrationTest` and
e2e `test_openapi_docs.test.mjs`.

### Acceptance coverage

`StaffProfileReviewIntegrationTest` (Testcontainers PostgreSQL, real JWT):

- Queue returns only PENDING, oldest submission first, with class/course and `rejectedTimes`.
- Preview body contains no email, phone or address.
- Reject without a reason → 400; valid reject/approve remove the row from the queue.
- SUMMARY correction with a reason writes `profile_edits` with old/new values; verified-field
  attempts → 400.
- CANDIDATE/HR/MENTOR/ADMIN → 403 on queue, preview and correction; anonymous → 401.

Frontend `StaffProfileReviewPage.test.tsx` (5 tests): queue rendering without contacts,
mandatory reject reason, approve refreshes to the next candidate, self-declared edit round-trip,
class filter parameters.

## Tiếng Việt

Hàng chờ chỉ chứa hồ sơ `PENDING`, gửi sớm nhất lên đầu, kèm lớp/khoá/ngày gửi và số lần bị trả
lại. Trang xem trước không hiện email/phone (không có trong DTO). Trả lại bắt nhập lý do; duyệt
hoặc trả lại xong tự chuyển sang hồ sơ kế tiếp. Sửa summary có lý do sẽ ghi `profile_edits` giá
trị cũ/mới; không sửa được chỉ số đã xác thực. Tài khoản HR/CANDIDATE mở URL màn này nhận 403.

Chạy: `docker compose up -d --build`, đăng nhập `staff1@rikkeijobs.test` / `Test@123` (tab
doanh nghiệp) → **Duyệt hồ sơ**. Dữ liệu mẫu ở V44: candidate1 chờ duyệt sớm nhất, candidate3
chờ duyệt tiếp theo. Xem bằng chứng kiểm chứng ở [VERIFICATION.md](VERIFICATION.md).
