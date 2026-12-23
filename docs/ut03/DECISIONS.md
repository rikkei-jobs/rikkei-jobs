# UT-03 (`T02372F`) — Architecture & Product Decisions

> **Vietnamese summary included** in every section for Team Lead review and cross-module alignment.

---

## Decision 1: Option A — Dual-Entry Contact Protection Unification (`CandidateContactPanel.tsx`)

### Context

- `origin/develop` (`DN-03`) implemented `HrJobCandidateSearchPage.tsx` (`/hr/jobs/:jobId/candidates`) for per-JD candidate sourcing ranked by the `DN-06` `70/30` match score, with shortlist and invitation actions (`SourcedCandidateDto` and `ShortlistCandidateDto`).
- `PR #47` (`UT-03`) introduced `HrCandidatesPage.tsx` (`/hr/candidates`, HR navigation `"Ứng viên"`) for keyword search across all `HS-05` `PUBLIC` candidates, candidate detail drawer, contact unlock status, `"Xin mở liên hệ"` (`RequestContactModal`), and `"Xem liên hệ"` (`GET /api/v1/candidates/{userId}/contact`).
- LMS `UT-03` specifies *"Hàm `canSeeContact(companyId, userId)` dùng chung cho mọi API trả thông tin ứng viên"* and *"Phụ thuộc: UT-01, DN-03"*.

### Chosen Architecture (Option A)

1. **Shared Direction A Contact Component (`CandidateContactPanel.tsx`)**:
   - Extracted `frontend/src/features/recruitment/components/CandidateContactPanel.tsx` displaying current contact status (`"Liên hệ: đã ẩn"` / unlocked badge), `"Xin mở liên hệ"` (`RequestContactModal` accepting optional `defaultJobId` pre-selection), and `"Xem liên hệ"` (calling `GET /api/v1/candidates/{userId}/contact` and revealing `{email, phone}` while logging `contact_access_logs`).
   - Embedded `<CandidateContactPanel />` into **BOTH**:
     - `DN-03` **`HrJobCandidateSearchPage.tsx`** (`/hr/jobs/:jobId/candidates`, on both `"Ứng viên phù hợp"` and `"Danh sách quan tâm"` cards with `defaultJobId={parsedJobId}`), AND
     - `UT-03` **`HrCandidatesPage.tsx`** (`/hr/candidates`, HR navigation `"Ứng viên"`), keeping `/hr/candidates` as the general HR candidate directory without requiring HR to pick a JD first.
2. **Backend `O(1)` Enrichment (`HrSourcingServiceImpl` + `ContactAccessService`)**:
   - Added `ContactAccessService#getCandidateContactStatuses(Long companyId, Set<Long> userIds)` (`2` batch queries max) to enrich `DN-03`'s `SourcedCandidateDto` and `ShortlistCandidateDto` with `canSeeContact`, `accessVia`, and `latestContactRequest` while preserving zero `email`/`phone` fields on sourcing responses and keeping `HrSourcingServiceImpl`'s existing `8`-arg and `9`-arg constructors intact.

**Tóm tắt tiếng Việt**: Chọn **Option A**: tách component `CandidateContactPanel.tsx` theo chuẩn Direction A dùng chung cho cả màn hình tìm ứng viên theo JD của `DN-03` (`/hr/jobs/:jobId/candidates`, truyền sẵn `defaultJobId`) lẫn màn hình tìm ứng viên chung của `UT-03` (`/hr/candidates`, menu `'Ứng viên'`), đồng thời nạp lô `O(1)` trạng thái `canSeeContact`, `accessVia`, `latestContactRequest` vào `SourcedCandidateDto` / `ShortlistCandidateDto` (tuyệt đối không lộ `email`/`phone`).

---

## Decision 2: `ApplicationStatus.WITHDRAWN` Satisfies Rule `(a) APPLICATION`

- **Rule**: Under `UT-03`, an enterprise can view candidate contact info when **(a)** the candidate has applied to a JD belonging to that company (`via = 'APPLICATION'`) OR **(b)** `STAFF` approved a contact unlock request (`via = 'APPROVED_REQUEST'`).
- **Decision**: `ApplicationRepository#existsByUserIdAndJobIdIn` and `findDistinctUserIdsByUserIdInAndJobIdIn` evaluate **any** persisted `Application` row for `(userId, companyJobs)` — including `WITHDRAWN` alongside `SUBMITTED..HIRED` — as satisfying condition `(a)`.
- **Rationale**: A candidate explicitly consented to sharing their application and contact information with that company when submitting the application. Filtering out `WITHDRAWN` would cause inconsistent UX where HR loses contact visibility for a candidate who previously applied and withdrew, whereas the LMS specification states *"ứng viên đã ứng tuyển JD của công ty"*.

**Tóm tắt tiếng Việt**: Trạng thái `ApplicationStatus.WITHDRAWN` vẫn thỏa điều kiện **(a) `APPLICATION`** (*"ứng viên đã ứng tuyển JD của công ty"*) vì ứng viên đã từng nộp đơn và đồng ý chia sẻ thông tin ứng tuyển với doanh nghiệp đó; hàm `canSeeContact(companyId, userId)` kiểm tra tồn tại bản ghi `Application` thuộc các JD của công ty mà không loại `WITHDRAWN`.

---

## Decision 3: Downstream Flows (`Offer` / `TT-02`) & Seed Account Preservation (`hr1`)

- **Downstream Flows (`UT-07` Offer & `TT-02` / `TT-03` IOC Placement)**: Audited `ListHrApplications`, `JobBoard`, `HrInterviewCalendar`, `OfferController`, and `CompanyIntern` (`TT-02`/`TT-03`): all operate strictly on existing company-owned `Application` rows (`via = 'APPLICATION'`, where `canSeeContact == true` already holds) and `RecruitmentProcessServiceImpl` keeps `canSeeContact` guarding `ApplicationProcessDetailResponse.candidateEmail` while retaining its `12`-arg constructor.
- **Seed Account Hygiene (`hr1@rikkeijobs.test`)**: `V2` seeds `hr1@rikkeijobs.test` (Company 1) with `must_change_password = TRUE`. All tests, E2E suites, and manual walkthroughs preserve `hr1`'s `must_change_password = TRUE` invariant untouched (using `hr2@rikkeijobs.test` for Company 2 or provisioning temporary Company 1 HR accounts via Mailpit when needed).

**Tóm tắt tiếng Việt**: Các luồng hạ nguồn như `Offer` (`UT-07`) và `TT-02` (`InternshipPlacement`) đều đi qua `Application` thuộc công ty nên tự nhiên thỏa điều kiện `(a)`. Tài khoản seed `hr1@rikkeijobs.test` giữ nguyên trạng thái `must_change_password = TRUE`, ưu tiên dùng `hr2@rikkeijobs.test` hoặc tài khoản HR tạm qua Mailpit khi kiểm thử.
