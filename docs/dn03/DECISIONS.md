# DN-03 (`T0232EA`) — Architecture & Trade-off Decisions

> **Vietnamese summary included** inside each section for team-wide review and Team Lead sign-off.

---

## Decision 1: Option A — Wiring Real `UT-01 <-> HS-04 CvPort` & `/api/v1/cvs`

### Context

- The `DN-03` LMS acceptance criteria require candidates to see invitations at `/candidate/invitations`, click apply (`UT-01`), create a real application (`201 Created`), and transition the invitation status atomically from `SENT` to `APPLIED`.
- On `develop`, `RecruitmentCvPortConfig` still threw `503 CV_SERVICE_UNAVAILABLE` (a pre-`HS-04` placeholder) and `frontend/src/features/recruitment/api/recruitmentApi.ts:593-614` called the nonexistent `/api/v1/me/cvs` path without mapping `CvResponse.name` to `CandidateCvItem.title`.
- Leaving `CvPort` as a `503` stub would block candidates from completing the `UT-01` apply flow either from `/candidate/invitations` or from public/candidate JD pages.

### Chosen Architecture (Option A)

1. **Backend (`RecruitmentCvPortConfig.hs04CvPort` + `CandidatePublicService.getOwnedCvSnapshot`)**:
   - Implemented `CandidatePublicService.getOwnedCvSnapshot(Long cvId, Long candidateUserId)` delegating to read-only `CvService.exportOwnedPdfForApplication(candidateUserId, cvId)` (returning `Optional.empty()` when the CV does not exist or belongs to another user).
   - Wired `Hs04CvPort` inside `RecruitmentCvPortConfig` with `@ConditionalOnMissingBean(CvPort.class)` and **no `@Primary`**, preserving existing `@Primary` `CvPort` test doubles in `ApplicationIntegrationTest` and `ApplicationPersistenceAndAntiNPlusOneIntegrationTest`, as well as existing 8/10/12-argument constructors on `CandidatePublicServiceImpl` and the 5-argument constructor on `ApplicationPersistenceTxService`.
   - Foreign or missing CVs reject cleanly with `404 NOT_FOUND` (`"Không tìm thấy CV thuộc quyền sở hữu của ứng viên."`).
2. **Invitation `SENT -> APPLIED` Semantics (`ApplicationPersistenceTxService.persistApplication`)**:
   - Inside the `@Transactional` application persistence block, executes `jobInvitationRepository.markSentInvitationAsApplied(jobId, candidateUserId, now)` (`UPDATE job_invitations SET status = 'APPLIED', updated_at = :now WHERE job_id = :jobId AND user_id = :userId AND status = 'SENT'`).
   - Preserves `DECLINED` audit history if a candidate previously declined an invitation and later applies directly to the job, while atomically marking `SENT -> APPLIED` whether applied from `/candidate/invitations` or directly from the JD.
3. **Frontend (`frontend/src/features/recruitment/api/recruitmentApi.ts:593-633`)**:
   - Updated `fetchCandidateCvs` from `/api/v1/me/cvs` to `GET /api/v1/cvs` and normalized `CvResponse` fields (`name -> title`, `targetPosition -> fileName`, `createdAt -> updatedAt`) so `<ApplyDialog />` renders candidate CVs without `null` titles.
4. **Exact 4 Placeholder-Test Updates Required by Option A**:
   - `backend/src/test/java/com/rikkei/jobs/security/RbacPermissionMatrixIntegrationTest.java` (`:111-116, 264-272`): updated `POST /api/v1/jobs/7/apply` by `candidate1` (`cvId = 1` from `V52`) from `503 CV_SERVICE_UNAVAILABLE` to `201 Created` (with cleanup of `job_id = 7, user_id = 1` rows).
   - `backend/src/test/java/com/rikkei/jobs/recruitment/integration/CvPortUnavailableIntegrationTest.java` (`:50-69`): added explicit `@MockitoBean private CvPort cvPort` stubbing `CvServiceUnavailableException` so the `503` transaction rollback invariant remains strictly tested after the `503` default placeholder bean was replaced.
   - `frontend/src/features/recruitment/__tests__/ApplyDialog.test.tsx` (`:131-132, 454-518`): updated the unavailable test copy reference from `/api/v1/me/cvs` to `/api/v1/cvs` and added `201` normalization + `404`/`409` apply error tests.
   - `e2e/tier1-features/test_applications.test.mjs` (`:483-542`, `TC-T1-UT01-11`): updated in `M3-E2E` from `503 CV_SERVICE_UNAVAILABLE` placeholder assertions to verifying real `Hs04CvPort` `201` apply + HR Mailpit notification + deterministic cleanup of `applications id > 9` (preserving V70 `applications 1..9` for `test_internship_placements.test.mjs`, and keeping `:545-548` `/api/v1/me/cvs -> 403` and `:587-665` untouched).

**Tóm tắt tiếng Việt**: Nhóm quyết định nối thật `UT-01 <-> HS-04 CvPort` (Option A) qua `RecruitmentCvPortConfig` (`@ConditionalOnMissingBean`, không dùng `@Primary` để bảo toàn test double hiện có), sửa `recruitmentApi.ts:593-633` sang `/api/v1/cvs` có chuẩn hóa `name -> title`, giữ nguyên trạng thái `DECLINED` khi ứng viên đã từ chối trước đó và chỉ chuyển `SENT -> APPLIED` khi nộp hồ sơ, đồng thời cập nhật đúng 4 điểm test trước đây phụ thuộc vào stub `503`.

---

## Decision 2: Option 2A — Notifications & Email Without a Unified `notifications` Table

### Context

- `DN-03` specifies *"gửi thông báo + email cho ứng viên"* when an HR user invokes `POST /api/v1/jobs/{id}/invite/{userId}`.
- The platform does not yet have a dedicated `notifications` table or global notification bell infrastructure (scoped to cross-cutting notification work).

### Chosen Architecture (Option 2A)

1. **Email Delivery (`JobInvitationNotificationListener`)**:
   - `HrSourcingServiceImpl` saves `job_invitations` (`status = SENT`), resolves candidate email internally via `IdentityPublicService.findActiveUserSummary(userId)` (never exposed in HR JSON payloads or logs), and publishes `JobInvitationSentEvent`.
   - `JobInvitationNotificationListener` (`@Async("notificationTaskExecutor")`, `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)`) delivers a localized HTML + plain-text Vietnamese email via Spring Mail / Mailpit (`http://127.0.0.1:8025` in dev) containing a direct link to `/candidate/invitations` and catching `MailException | MessagingException` so transient SMTP errors never roll back committed invitations.
2. **In-App Candidate Inbox (`/candidate/invitations`)**:
   - Added `GET /api/v1/me/invitations`, `POST /api/v1/me/invitations/{id}/decline`, navigation item `'Lời mời ứng tuyển'`, and `CandidateInvitationsPage.tsx` as the candidate's dedicated invitation notification inbox, cleanly deferring any cross-module `notifications` table/bell without blocking `DN-03`.

**Tóm tắt tiếng Việt**: Chọn phương án **Option 2A**: gửi email bất đồng bộ sau commit qua `JobInvitationNotificationListener` tới Mailpit kèm liên kết `/candidate/invitations`, kết hợp trang hộp thư `"Lời mời ứng tuyển"` ngay trong ứng dụng, tránh tạo bảng `notifications` chung ngoài phạm vi task.

---

## Decision 3: Anti-Conflict Isolation (`PR #47` & `PR #52`) & Module DAG Purity

- **Unique Identifiers & File Isolation**:
  - Frontend candidate search page, route policy, and API client are isolated as `HrJobCandidateSearchPage.tsx`, `hrJobCandidates` (`/hr/jobs/:jobId/candidates`), and `jobCandidatesApi.ts` (avoiding `HrCandidatesPage` / `hrCandidates` collisions with open PRs `#47` and `#52`, and leaving `recruitmentApi.ts` untouched outside lines `593-633`).
  - Flyway production migration is odd **`V79__shortlists_and_job_invitations.sql`** (keeping `V1..V77` immutable and avoiding conflicts with `V78`).
- **Rule 14 Acyclic Module DAG**:
  - Because `assessment -> recruitment`, `recruitment` must never import `assessment`. Filtering by `skillIds` delegates through `JobQueryService.resolveSkillCodesByIds(Set<Integer>)` (`company -> assessment`).
  - Shared `@NoControlCharacters` validator was relocated from `company.validation` to `common.validation` so both `company` and `recruitment` reuse it cleanly.
