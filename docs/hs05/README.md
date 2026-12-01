# T022E95 — HS-05: Công khai hồ sơ theo duyệt

Branch: `feature/t022e95-profile-visibility` (stacked on `feature/t022e38-ho-so-cua-toi`).
PR target: `develop`.

## English

### Behaviour

Recruiter visibility is a two-key door. `candidate_profiles.is_public` records the candidate's own
intent from HS-05 consent, and `visibility` records the review gate:

```text
PRIVATE --submit(consent)--> PENDING --approve--> PUBLIC
                                  |--reject--> REJECTED --submit--> PENDING
                                  |--withdraw--> PRIVATE
PUBLIC  --withdraw--> PRIVATE
```

A recruiter sees a profile only when **both** are satisfied, enforced once in
`isVisibleToRecruiters()` and in the shared query
`existsByUserIdAndPublicProfileTrueAndVisibility(userId, PUBLIC)` that DN-03, DN-06 and UT-03 can
reuse.

Submitting for review turns the intent flag on: publishing is itself an explicit opt-in, and without
this a candidate could be approved and still invisible, which contradicts the workflow they just
entered. Withdrawing turns it off, so a later approval cannot silently re-expose the profile.

Withdrawal is immediate: the same request that flips `visibility` to `PRIVATE` also clears the
intent flag, so HR loses access on the very next request.

Every accepted transition writes one `profile_reviews` row with the actor (`SUBMIT`/`WITHDRAW` =
the candidate, `APPROVE`/`REJECT` = the staff user) and the timestamp. Rejected rows carry a
mandatory reason.

Any transition outside the machine returns `409 INVALID_VISIBILITY_TRANSITION`.
Optimistic locking protects both visibility transitions and normal profile edits; a stale write
returns 409 and rolls back its audit row. Legacy public profiles start PRIVATE after V35 because
an old checkbox is not staff approval. HS-02 edits ignore the deprecated `publicProfile` input;
consent can change only through publish/withdraw.

### Run

Use the repository's existing development setup in
[local development](../02-local-development-troubleshooting.md). Flyway applies V35; V36 is a dev
seed that sets candidate2 to `PUBLIC`, candidate3 to `REJECTED` (with a reason) and writes the
matching review history.

### API

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/profiles/me/visibility` | CANDIDATE | Current state plus the last rejection reason |
| `POST /api/v1/profiles/me/publish` | CANDIDATE | `{consent:true}` → PENDING; missing consent → 400 |
| `POST /api/v1/profiles/me/withdraw` | CANDIDATE | → PRIVATE, effective immediately |
| `GET /api/v1/profiles/me/review-history` | CANDIDATE | Every transition with actor and time |
| `GET /api/v1/staff/profile-reviews?status=PENDING` | STAFF | Queue, oldest submission first |
| `POST /api/v1/staff/profiles/{userId}/approve` | STAFF | PENDING → PUBLIC, else 409 |
| `POST /api/v1/staff/profiles/{userId}/reject` | STAFF | `{reason}` required; PENDING → REJECTED |

Both list endpoints accept `page=1`, `size=20` (maximum 100) and return
`{items, page, size, totalItems, totalPages}`. History supports `sort=createdAt,desc` (default) or
`createdAt,asc`; the queue supports `sort=submittedAt,asc` (default) or `submittedAt,desc`.
Ordering includes an ID tie-breaker. Submission time comes from `consent_at`, so editing a pending
profile does not move it to the end of the queue. The UI can navigate every history page.

### Screenshots (supplied with the initial implementation, candidate1)

![Private: consent unchecked, publish disabled, history below](../images/hs-05-visibility-private.png)

![Pending: waiting for staff, withdraw available](../images/hs-05-visibility-pending.png)

![Rejected: the reason is shown in the warning block and in the history](../images/hs-05-visibility-rejected.png)

![Public: visible to recruiters, withdraw available](../images/hs-05-visibility-public.png)

### Acceptance coverage

`ProfileVisibilityIntegrationTest` exercises real PostgreSQL and JWT authentication:

- Missing, null or false consent returns 400; approving PRIVATE returns 409.
- Blank rejection reasons return 400; a valid reason is visible to the candidate; resubmission works.
- HR receives 404 while pending, 200 after approval, and 404 immediately after withdrawal.
- Every accepted transition records the action, actor and timestamp; rejected requests add no rows.
- Queue/history enforce pagination, sorting and role/ownership boundaries.
- HS-02 edits cannot change consent. A stale approval after withdrawal fails and rolls back its audit.
- An isolated upgrade from V25 confirms that legacy public rows become PRIVATE.

See [verification evidence](VERIFICATION.md) for commands and actual results. Historical live-run
claims from the initial implementation are not used as evidence for this revised code.

## Tiếng Việt

### Hành vi

Quyền thấy hồ sơ của nhà tuyển dụng cần hai điều kiện. `candidate_profiles.is_public` ghi ý định
công khai của ứng viên qua HS-05, còn `visibility` là cổng duyệt:

```text
PRIVATE --gửi duyệt (đồng ý)--> PENDING --duyệt--> PUBLIC
                                      |--từ chối--> REJECTED --gửi lại--> PENDING
                                      |--rút--> PRIVATE
PUBLIC  --rút--> PRIVATE
```

Nhà tuyển dụng chỉ thấy hồ sơ khi **cả hai** thoả, được kiểm tra một lần trong
`isVisibleToRecruiters()` và trong truy vấn dùng chung
`existsByUserIdAndPublicProfileTrueAndVisibility(userId, PUBLIC)` để DN-03, DN-06 và UT-03 tái sử
dụng.

Gửi duyệt sẽ bật luôn cờ ý định: bản thân việc gửi duyệt đã là đồng ý công khai. Nếu không bật,
ứng viên có thể được duyệt nhưng vẫn vô hình với nhà tuyển dụng — trái với ý định họ vừa xác nhận.
Rút công khai sẽ tắt cờ này để một lần duyệt về sau không thể tự động công khai lại.

Rút có hiệu lực ngay: cùng một request vừa chuyển `visibility` về `PRIVATE` vừa tắt cờ ý định, nên
HR mất quyền truy cập ngay ở request kế tiếp.

Mỗi lần chuyển hợp lệ ghi một dòng `profile_reviews` kèm người thực hiện (`SUBMIT`/`WITHDRAW` là
ứng viên, `APPROVE`/`REJECT` là cán bộ) và thời điểm. Dòng `REJECT` bắt buộc có lý do.

Mọi chuyển trạng thái sai luật trả `409 INVALID_VISIBILITY_TRANSITION`.

### Dữ liệu mẫu

V36 đặt candidate2 ở `PUBLIC`, candidate3 ở `REJECTED` kèm lý do, và ghi lịch sử duyệt tương ứng.

Hồ sơ cũ được đưa về PRIVATE vì cờ công khai trước đây chưa phải lượt duyệt của cán bộ.
Form thông tin HS-02 không còn thay đổi consent. Version chống ghi đè trạng thái khi các request
chạy đồng thời. Queue và lịch sử phân trang từ 1, mặc định 20, tối đa 100; giao diện có nút chuyển
trang lịch sử. Người duyệt trong seed là staff1 (user 7).

### Kiểm chứng

Xem [kết quả kiểm tra thực tế](VERIFICATION.md). Cách chạy ứng dụng theo
[hướng dẫn local](../02-local-development-troubleshooting.md); OpenAPI ở `/api/docs` trong dev.
Màn hình STAFF thuộc HS-06; HS-05 cung cấp API để cán bộ duyệt và trả lại.
