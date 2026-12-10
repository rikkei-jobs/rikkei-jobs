# [HS-06] T022EFA: Staff profile review queue, masked preview and self-declared corrections

STAFF can now work the profile publication queue end to end: a PENDING-only queue (oldest
submission first, with class/course filters and rejection counts), a recruiter-identical preview
with contacts always masked, approve/reject with a mandatory reason, and audited corrections of
the candidate-written self-declared fields. After a decision the screen moves to the next
candidate automatically.

This branch is based on DT-02 (`feature/T023D34-lms-course-enrollment`, as recommended to avoid
conflicts) and **carries the HS-05 foundation from PR #32** (`V35`/`V36`, visibility gate,
`profile_reviews`, candidate publish/withdraw/history) because HS-05 is not in `develop` yet.
Merge order: HS-05 (#32) first, then this PR — or merge this branch after #32. `V43`/`V44` are
the next free pair after V41/V42; renumber if another branch lands first.

## Database

- `V35__profile_visibility_hs05.sql` (HS-05): `candidate_profiles.visibility/consent_at/version`,
  `profile_reviews` audit table, queue index.
- `V43__staff_profile_edits_hs06.sql`: `profile_edits(id, user_id, field, old_value, new_value,
  reason, staff_id, created_at)` with HEADLINE/SUMMARY/SELF_SKILL check, plus class/course queue
  indexes on `candidate_profiles`.
- `V44__dev_staff_profile_review_seed.sql` (dev only): candidate1 + candidate3 PENDING
  (candidate1 earliest), candidate3 history includes one REJECT, one sample staff edit.

## API (STAFF)

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/staff/profile-reviews?status=PENDING&q=&classCode=&courseName=&page=&size=` | Pending queue, oldest first, with `rejectedTimes` |
| `GET /api/v1/staff/profiles/{userId}/preview` | Exactly what recruiters see; email/phone/address never in the DTO (UT-03 interim masking) |
| `POST /api/v1/staff/profiles/{userId}/approve` | PENDING → PUBLIC, else 409 |
| `POST /api/v1/staff/profiles/{userId}/reject` | `{reason}` required; PENDING → REJECTED |
| `PUT /api/v1/staff/profiles/{userId}/self-declared` | `{field, value, reason, skillId?}` for HEADLINE/SUMMARY/SELF_SKILL only; writes `profile_edits`; verified fields → 400 |

HS-05 candidate endpoints ride along: `GET /profiles/me/visibility`,
`POST /profiles/me/publish|withdraw`, `GET /profiles/me/review-history`. All carry
`@PreAuthorize("hasRole('STAFF'|'CANDIDATE')")` and `RoutePolicyRegistry` entries; HR/CANDIDATE
on staff URLs → 403, anonymous → 401. OpenAPI: **79 paths / 91 operations** (9 new).

## Frontend

`/staff/profile-reviews` (STAFF-only route + menu item “Duyệt hồ sơ”): dense queue table
(name, class, course, submitted date, rejection count), name/class/course filters, pagination,
recruiter-identical preview (skills with verified vs self-declared, education, certificates,
contact masked), **Duyệt / Trả lại** (reason required) / **Sửa phần tự khai** dialogs, and
automatic advance to the next candidate after a decision. Candidate “Công khai hồ sơ” block
(HS-05) included; the legacy public checkbox is removed.

## Run and data

`docker compose up -d --build`. Login `staff1@rikkeijobs.test` / `Test@123` (enterprise tab) →
**Duyệt hồ sơ**. Queue sample: candidate1 (KS25-CNTT1, submitted earliest), then candidate3
(one prior rejection). Details: [docs/hs06/README.md](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/T022EFA-staff-profile-review/docs/hs06/README.md)
and [verification](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/T022EFA-staff-profile-review/docs/hs06/VERIFICATION.md).

## Screenshots

Live stack (`staff1@rikkeijobs.test`, `/staff/profile-reviews`):

![Staff queue and recruiter preview](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022EFA-staff-profile-review/docs/images/hs-06-staff-queue.png)

![Reject dialog with mandatory reason](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022EFA-staff-profile-review/docs/images/hs-06-staff-reject-dialog.png)

## Acceptance criteria — verified

| Criterion | Result |
|---|---|
| Queue only PENDING, oldest first | `StaffProfileReviewIntegrationTest` over Testcontainers PostgreSQL |
| Preview hides email/phone | DTO has no contact fields; test asserts body contains neither |
| Reject requires reason; approve advances queue | Integration + `StaffProfileReviewPage.test.tsx` (5 tests) |
| SUMMARY edit audits old/new; verified scores read-only | `profile_edits` row asserted; verified-field attempts → 400 |
| HR/CANDIDATE → 403 | Role-boundary integration test (401 anonymous, 403 HR/CANDIDATE/MENTOR/ADMIN) |
| How to run, sample data, screenshots, OpenAPI | This PR + `docs/hs06/` + `/api/docs` (79 paths) |

Verification: backend full suite **1406 tests, 0 failures**; frontend lint/typecheck/build clean,
**711 tests pass**; Spotless/SpotBugs clean; `./check.sh` gates PASS (see VERIFICATION.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
