# HS-04 (T022FD8): CV của tôi — dựng CV từ hồ sơ, xuất PDF có mã QR

> **Stacked on #32 (HS-05), which is stacked on #31 (HS-03) and #30 (HS-02).** This branch was cut from `feature/t022e95-profile-visibility` because the QR landing page reuses the two-key visibility gate (`is_public` + `visibility = PUBLIC`) introduced by HS-05. Merge #30 → #31 → #32 first; until then this diff includes those commits.

## What this does

"Câu CV của tôi": the candidate builds a CV from the verified profile and exports it as a Rikkei template PDF carrying a QR code.

A CV row stores **only the selection**, never a copy of the data. `cv_sections.item_ids` picks individual profile rows; an **empty array means "every item of this section"**, so a new CV renders the whole profile without duplicating anything. The content is assembled from the live tables (`candidate_profiles`, `skill_scores`, `educations`, `certificates`, `portfolio_projects`, IOC internships) on every preview and every PDF download — edit the profile and the next download reflects it, with no CV write.

- Max **5 CVs** per candidate; the sixth returns `409 CV_LIMIT_REACHED` (service and HTTP tests).
- Every CV gets a unique URL-safe `public_token` (32 chars); the QR encodes `${app.frontend-url}/p/{token}`.
- All CV routes are owner-scoped: a foreign id is `404`, never `403`; HR is `403`.
- Unknown/duplicated section or non-positive item id is `400`, not `500`.

The PDF is drawn with Apache PDFBox using the embedded Be Vietnam Pro TTF family (same family the frontend self-hosts), so Vietnamese diacritics render correctly and remain extractable: `pdftotext` on a downloaded file reads `Nguyễn Văn An`, `Hà Nội`, `80 · Thành thạo`. Skills show `score · band`; only self-declared skills carry the `Tự khai` tag. The QR decodes back to the public page (`zbarimg` shows exactly `/p/hs04-dev-cand1-backend-token-01`).

The QR landing page `GET /api/v1/public/profiles/{publicToken}` is the **only unauthenticated profile route** and shows verified data only: verified skill scores and synced IOC internships. If the candidate has not published (HS-05 gate), it returns `200 {publicVisible:false}` with every data field absent and the page says "Hồ sơ không công khai".

Candidate module needs internship rows; instead of importing the `internship` module, a `CandidateInternshipProvider` interface is declared in `candidate` and implemented in `internship` — the dependency stays one-way.

## Run and data

See [run instructions, sample data and acceptance coverage](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/T022FD8-cv-builder-pdf-qr/docs/hs04/README.md) and [verification evidence](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/T022FD8-cv-builder-pdf-qr/docs/hs04/VERIFICATION.md).

`docker compose up -d --build`. Flyway applies `V37__candidate_cv_hs04.sql` (DDL) and `V38__dev_candidate_cv_seed.sql` (dev seed). Seeded: two CVs for `candidate1` (backend vs frontend focus, different sections → visibly different PDFs) and one for `candidate2` (approved public profile). Login `candidate1@rikkeijobs.test` / `Test@123` (enterprise tab) → **CV của tôi** (`/candidate/cvs`). OpenAPI at `/api/docs` in dev: 79 paths / 93 operations, ten of them new.

Two new runtime dependencies, pinned in `backend/pom.xml` and in `docs/03-version-table.md`: `org.apache.pdfbox:pdfbox 3.0.8` and `com.google.zxing:core 3.5.4` (both Apache-2.0).

## Screenshots (live run against the docker compose stack, candidate1)

### CV builder — backend selection, sections left / live preview right

![CV builder: Java Backend](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022FD8-cv-builder-pdf-qr/docs/images/hs-04-cv-builder-backend.png)

### Same builder, frontend selection — different skills, education and projects

![CV builder: Frontend ReactJS](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022FD8-cv-builder-pdf-qr/docs/images/hs-04-cv-builder-frontend.png)

### Exported PDFs — two different files, QR top-right, Vietnamese level bands

![PDF: Java Backend](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022FD8-cv-builder-pdf-qr/docs/images/hs-04-pdf-backend.png)

![PDF: Frontend ReactJS](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022FD8-cv-builder-pdf-qr/docs/images/hs-04-pdf-frontend.png)

### QR target — private candidate, then approved public candidate

![Public page: not public](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022FD8-cv-builder-pdf-qr/docs/images/hs-04-public-not-public.png)

![Public page: verified profile](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T022FD8-cv-builder-pdf-qr/docs/images/hs-04-public-verified.png)

## API

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/cvs` | CANDIDATE | Own CVs with section selections |
| `POST /api/v1/cvs` | CANDIDATE | Create; sixth → `409 CV_LIMIT_REACHED` |
| `GET` `PUT` `DELETE /api/v1/cvs/{id}` | CANDIDATE | Read / rename / change position / delete |
| `PUT /api/v1/cvs/{id}/sections` | CANDIDATE | Replace the section selection |
| `GET /api/v1/cvs/{id}/catalog` | CANDIDATE | Profile items available to pick |
| `GET /api/v1/cvs/{id}/preview` | CANDIDATE | Assembled content for the live preview |
| `GET /api/v1/cvs/{id}/pdf` | CANDIDATE | Rikkei template PDF with QR |
| `GET /api/v1/public/profiles/{publicToken}` | public | QR target; verified data or "not public" |

All candidate routes are in `RoutePolicyRegistry` (section 11) and carry `@PreAuthorize("hasRole('CANDIDATE')")`; the public route is in the public whitelist. The RBAC policy-coverage and OpenAPI-coverage integration tests enforce parity.

## Acceptance criteria — verified against the live stack

| Criterion | Result |
|---|---|
| Two CVs, different positions/sections → two different PDFs | seed CV 1 vs CV 2; preview test + screenshots differ; QR URLs differ |
| Vietnamese diacritics correct | `PDFTextStripper` finds `Nguyễn Văn An`; `pdftotext` shows `Hà Nội`, `Thành thạo` |
| QR scan → verified profile page | `decodeQr` in the integration test; `zbarimg` decodes `/p/...token-01` and `/p/...token-02` |
| Unpublish → not-public page | live `GET /public/profiles/{token}` → `{"publicVisible":false,...}`; no data fields |
| Edit profile → next PDF reflects it | `pdfReflectsLiveProfileEdits` mutates the summary and re-reads the PDF |
| Sixth CV blocked | live `POST` → `409 {"code":"CV_LIMIT_REACHED","message":"Mỗi ứng viên chỉ được tạo tối đa 5 CV"}` |

## Verification

- Backend: 1,579 tests, zero failures/errors/skips (Testcontainers PostgreSQL 18.6); Spotless and SpotBugs clean; `-Xlint:all -Werror` compiles.
- New tests: `CvServiceTest` (11) and `CvControllerIntegrationTest` (8, real JWT + Postgres), plus 4 Vitest cases for the builder and 3 for the public page.
- Frontend: lint, typecheck, build clean; 698 Vitest tests pass.
- OpenAPI e2e contract (`test_openapi_docs.test.mjs`) passes live: 6/6, updated to 79 paths / 93 operations.
- Version drift (34 monitored versions, PDFBox/ZXing added), gate sync, agent-config sync/validation, contrast, Markdownlint and CSpell all pass.

## Notes for merge

- Depends on #30 → #31 → #32; merge in that order and review the remaining HS-04 diff into `develop`.
- `V37` / `V38` are new, unmerged migrations; confirm version availability before merge. The dev seed is byte-identical to the one applied during verification (editing an applied seed breaks Flyway `validate-on-migrate`).
- Local `./check.sh`: one gate (mock suite) only failed because the running `rikkei-mock` container owns port 9000; with the container stopped the mock suite passes 8/8. Every other gate passed; CI is the authoritative full run.

<!-- The pull request body adds the standard "Generated with Claude Code" footer when posted. -->
