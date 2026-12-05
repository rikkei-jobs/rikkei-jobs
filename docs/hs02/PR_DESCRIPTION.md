# HS-02 pull request

Title: `[HS-02] T022E38: add candidate profile with education, certificates and self-skills`

## 1. What changed

### Database (`V25__candidate_profile_hs02.sql`, dev seed `V26`)

- Extends `candidate_profiles` with the HS-02 personal fields (name, date of birth, gender, phone,
  email, address, avatar, headline, summary, program, class code, course name).
- Adds `educations` (school, major, dates, GPA 0–10, note) and `certificates` (name, issuer, dates,
  file URL/type).
- Adds `candidate_files` for validated uploads (BYTEA, content type and size constraints).
- Visibility reuses the V3 `is_public` column rather than adding a second flag, so HS-01/HS-04 read
  one source of truth. V3 stays byte-identical.
- `V26__dev_candidate_profile_seed.sql` seeds three candidate profiles (candidate2 public), three
  educations and three certificates.

### Backend (`candidate` module)

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/profiles/me` | Reads the profile, bootstrapping LMS-owned fields from `GET /lms/students/{id}` on first access |
| `PUT /api/v1/profiles/me` | Updates only editable fields; `program`/`classCode`/`courseName` are not in the model so they cannot change |
| `GET` `POST /api/v1/profiles/me/educations` | List/create education |
| `PUT` `DELETE /api/v1/profiles/me/educations/{id}` | Update/delete an owned education (`404` for other owners) |
| `GET` `POST /api/v1/profiles/me/certificates` | List/create certificate |
| `PUT` `DELETE /api/v1/profiles/me/certificates/{id}` | Update/delete an owned certificate |
| `PUT /api/v1/profiles/me/self-skills` | Declarative replace of `source=SELF, verified=false` evidence, then recompute |
| `POST /api/v1/files` | Validated upload: PDF/JPG/PNG ≤ 5 MB, type decided by magic bytes |
| `GET /api/v1/files/{id}` | Owner-only download |

All 10 new routes are registered in `RoutePolicyRegistry` as `CANDIDATE`-only, literal `/me`
routes before the parameterized `/{userId}` ones.

### Frontend (`features/candidate`)

- New route `/candidate/profile` (`candidateProfile` policy) with a sidebar entry `Hồ sơ của tôi`.
- Four blocks: Thông tin (with a locked "Lấy từ LMS" panel showing hệ/lớp/khoá), Học vấn,
  Kỹ năng tự đánh giá (verified vs. `Tự khai` badges), Chứng chỉ (with file upload).
- Client-side validation for email, Vietnamese 10-digit phone, dates and GPA range.
- Calm Vietnamese error copy mapped from HTTP status; no raw codes reach the UI.

## 2. Acceptance criteria mapping

| Criterion | Evidence |
|---|---|
| `candidate1` first login shows program/class/course from mock LMS | `CandidateProfileHs02Test.firstReadBootstrapsFromLms` |
| `PUT` changing `class_code` is ignored | `CandidateProfileHs02Test.updateDoesNotTouchLmsFields` |
| 4 MB PDF accepted; 6 MB or `.exe`→`.pdf` rejected | `CandidateFileValidatorTest` (4 cases) |
| Self-declared skill appears with `Tự khai` label | `CandidateProfileHs02Test.selfSkillReplaceWritesEvidence`, FE badge test |
| Education/certificate create/update/delete work | 9 FE tests in `CandidateProfilePage.test.tsx` |

## 3. Verification (real command output)

```text
$ cd backend && ./mvnw spotless:check      -> BUILD SUCCESS
$ cd backend && ./mvnw spotbugs:check      -> BugInstance size is 0 / Error size is 0
$ cd backend && ./mvnw test -Dtest='CandidateProfileHs02Test,CandidateFileValidatorTest'
  Tests run: 13, Failures: 0, Errors: 0, Skipped: 0
$ cd frontend && npm run lint              -> 0 problems
$ cd frontend && npm run typecheck         -> 0 errors
$ cd frontend && npm run test -- --run     -> 51 files / 611 tests passed
$ cd frontend && npm run build             -> built in 1.06s (CandidateProfilePage 21.94 kB gzip 5.53 kB)
$ psql apply V1..V25 + dev seeds           -> 0 errors; 3 profiles, 3 educations, 3 certificates
```

Full `./mvnw test` cannot complete in this environment because Testcontainers needs a Docker
daemon that is not running. The same 33 Docker-dependent errors occur on an unmodified
`origin/develop` worktree, so there is no regression from this change.

## 4. Out of scope

- `HS-04` CV builder/PDF export (separate branch `feature/t022fd8-cv-builder-pdf-qr`).
- `HS-03` portfolio. The `PROJECTS` CV section will need it.
- Public profile page `/p/{token}` — owned by HS-04.
