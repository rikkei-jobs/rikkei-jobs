# HS-04 verification

## Local environment

Run date: 2026-12-05. Linux, OpenJDK 25 (Temurin), Node.js 26.5.1. Docker daemon available:
the full stack (`rikkei-postgres`, `rikkei-mock`, `rikkei-mailpit`, `rikkei-backend`,
`rikkei-frontend`) was started with `docker compose` and every container reported healthy.
The backend image was rebuilt from the working tree (`docker compose build backend`).
A scratch database `rikkeijobs_hs04` was created inside the existing Postgres container so the
dev seeds could be exercised from an empty schema.

## Targeted backend verification

With `JAVA_HOME=/usr/lib/jvm/java-25-openjdk` (the default `java` on this host is 21, which cannot
load Java 25 class files):

```bash
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw test -Dtest='CvServiceTest,CvControllerIntegrationTest'
```

```text
[INFO] Tests run: 8, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 20.10 s -- in com.rikkei.jobs.candidate.CvControllerIntegrationTest
[INFO] Tests run: 11, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.521 s -- in com.rikkei.jobs.candidate.CvServiceTest
[INFO] Tests run: 19, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

The integration test runs against Testcontainers PostgreSQL 18.6 with real JWT authentication and
covers: CRUD, the 6th CV → 409 `CV_LIMIT_REACHED`, owner scoping (foreign id → 404, HR → 403),
preview of verified vs `Tự khai` skills, PDF `Cache-Control`/`X-Content-Type-Options`/attachment
headers, extracted Vietnamese text including the level band (`Thành thạo`), QR decoding to the
public URL, live profile edits reflected in the next PDF, section selection mirrored in the
preview, and the public page gate (PRIVATE → `publicVisible=false`; PUBLIC → skills + 1 internship;
unknown token → 404).

## Full backend suite

```bash
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw test
```

```text
[INFO] Tests run: 1579, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

The first run failed 2 assertions in `AiGovernanceIntegrationTest` because the new V37/V38 pair
grows the migration inventory and the live OpenAPI contract; both hardcoded expectations were
updated (migration list now ends `..., 35, 36, 37, 38`; OpenAPI paths `72 → 79`). That test class
was re-run green on its own (`Tests run: 17, Failures: 0`) before the full rerun.

```bash
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw spotless:check   # exit 0
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw spotbugs:check   # BugInstance size is 0, BUILD SUCCESS
```

Note: an identical edit to the V38 dev seed was reverted after observing that Flyway
`validate-on-migrate` rejects a changed checksum on any database where V38 had already run; the
committed seed is byte-identical to the one that was applied and verified.

## Frontend gates

```bash
cd frontend && npm run lint && npm run typecheck && npm run test && npm run build
```

```text
npm notice run eslint .        -> exit 0
npm notice run tsc --noEmit    -> exit 0
Test Files  57 passed (57)
     Tests  698 passed (698)
npm notice run tsc -b && vite build -> exit 0
```

## Repository gates (non-Docker)

```text
node scripts/check-version-drift.mjs
[PASS] All 34 monitored manifest versions match docs/03-version-table.md cleanly ... (PDFBox 3.0.8, ZXing 3.5.4 added)

node scripts/check-gate-sync.mjs
[PASS] Quality Gates are 100% synchronized ... 29 gate definitions ... 23 CI checks ... 25 Docker CI harness gates

node scripts/sync-agent-config.mjs --check
Zero missing, zero drift, zero orphans.

node scripts/validate-agent-config.mjs
Checks 1 through 10: ALL GREEN.

node scripts/compute-contrast.mjs
[PASS] All 120 color pairs and surface invariants ... compliant

npx markdownlint-cli2@0.24.0 docs/hs04/README.md
Summary: 0 issues in 0 files

npx --package cspell@10.4.1 --package @cspell/dict-vi-vn@3.0.7 cspell <new files>
Files checked: 147, Issues found: 0 in 0 files.
```

## E2E OpenAPI contract (live stack)

```bash
node --test e2e/tier1-features/test_openapi_docs.test.mjs
```

```text
TC-T1-DOCS-01 ... TC-T1-DOCS-06 all passed
tests 6
pass 6
fail 0
```

The suite now expects 79 paths / 93 operations (previous 72/86), including all seven `/api/v1/cvs*`
paths and `/api/v1/public/profiles/{publicToken}` as a public (no-bearer) operation.

## Live behaviour against the running containers

Authenticated as `candidate1` through `POST /api/v1/auth/login`:

```text
GET /api/v1/cvs                                  -> 2 CVs (seed)
POST /api/v1/cvs x3                              -> 201 201 201
POST /api/v1/cvs (6th)                           -> 409 {"code":"CV_LIMIT_REACHED","message":"Mỗi ứng viên chỉ được tạo tối đa 5 CV"}
DELETE /api/v1/cvs/{created ids}                 -> 204 204 204
GET /api/v1/public/profiles/hs04-dev-cand1-backend-token-01 -> {"publicVisible":false, ...nulls/[]}
GET /api/v1/public/profiles/hs04-dev-cand2-react-token-03   -> {"publicVisible":true,"fullName":"Trần Thị Bình", ...7 verified skills}
GET /api/v1/public/profiles/khong-ton-tai-token-000000      -> 404 NOT_FOUND
GET /api/v1/cvs with an HR token                            -> 403
```

## Exported PDFs (downloaded from the real backend, then inspected)

```text
pdftotext "CV-CV Java Backend.pdf"
Nguyễn Văn An / Java Backend Fresher / candidate1@rikkeijobs.test · 0901234567 · Hà Nội
KỸ NĂNG ... 80 · Thành thạo ... 90 · Chuyên gia

pdftotext "CV-CV Frontend ReactJS.pdf"
HTML_CSS / JAVASCRIPT only, 70 · Thành thạo, no certificates, no internship section

zbarimg -q "CV-CV Java Backend.pdf"
QR-Code:http://localhost:3000/p/hs04-dev-cand1-backend-token-01

zbarimg -q "CV-CV Frontend ReactJS.pdf"
QR-Code:http://localhost:3000/p/hs04-dev-cand1-frontend-token-02
```

The first skill-row regression (verified tag overlapping the score column) was found this way and
fixed before the screenshots in the README were captured; a page-2 render of the backend CV was
also checked for the certificate and internship sections.
