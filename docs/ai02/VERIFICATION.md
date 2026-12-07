# AI-02 verification

## Local environment

Run date: 2026-12-07. Linux, OpenJDK 25 (`JAVA_HOME=/usr/lib/jvm/java-25-openjdk`; the default
`java` on this host is 21 and cannot load Java 25 class files), Node.js 24, Testcontainers
PostgreSQL 18.6-alpine.

## Targeted backend verification

```bash
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw test \
  -D "test=AiFabricationValidatorTest,AiCvPromptBuilderTest,AiCvDraftIntegrationTest"
```

```text
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0 -- in com.rikkei.jobs.ai.AiFabricationValidatorTest
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0 -- in com.rikkei.jobs.ai.AiCvPromptBuilderTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0 -- in com.rikkei.jobs.ai.AiCvDraftIntegrationTest
[INFO] BUILD SUCCESS
```

`AiCvDraftIntegrationTest` runs the real HTTP stack (MockMvc + security + real JWT) against
Testcontainers PostgreSQL with `ai.provider=mock` and covers:

- SUMMARY draft: 201, `warnings = [UNSUPPORTED_CLAIM Kubernetes, NUMERIC_CLAIM 30]`,
  `currentText` echoed from the snapshot; the profile summary is unchanged on write.
- `POST /ai-drafts/{id}/accept`: profile summary rewritten, CV preview shows it, second accept →
  `409 AI_DRAFT_ALREADY_RESOLVED`.
- PROJECT draft: discard keeps `portfolio_projects.description` byte-identical; accept rewrites only
  the description (name and tech stack unchanged).
- History: two drafts, newest first, `totalPages` for `size=1`, `page=0` and `size=101` → 400.
- Target JD: open job 4 stored as `targetJobId`; DRAFT job 11 and expired job 12 → 404.
- Validation: `SKILLS` → 400; SUMMARY + projectId → 400; PROJECT without projectId → 400; unknown
  project → 404.
- Ownership/RBAC: foreign CV and draft → 404 (all four routes), HR → 403, anonymous → 401.

## Migration, governance, RBAC and OpenAPI

```bash
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw test \
  -D "test=ProfileSeparationIntegrationTest,DefaultProfileIntegrationTest,SecurityHardeningIntegrationTest,AiGovernanceIntegrationTest,OpenApiCoverageIntegrationTest,RbacEndpointPolicyCoverageIntegrationTest"
```

```text
[INFO] Tests run: 21, Failures: 0, Errors: 0, Skipped: 0 -- AiGovernance + OpenAPI + RBAC
[INFO] Tests run: 11, Failures: 0, Errors: 0, Skipped: 0 -- ProfileSeparation + DefaultProfile
[INFO] Tests run: 55, Failures: 0, Errors: 0, Skipped: 0 -- SecurityHardening + CV + AiService + AiClient
[INFO] BUILD SUCCESS
```

Updated expectations that the new migrations require: prod/default profiles apply **19** schema
migrations (`V1..V39` odd), dev applies **34** (`V1..V40`), the AI governance inventory includes
`39` and `40`, and OpenAPI grows from 81 to **85** paths / 95 to **99** operations (also updated in
`e2e/tier1-features/test_openapi_docs.test.mjs`).

## Frontend

```bash
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
```

```text
Test Files  58 passed (58)
     Tests  712 passed (712)
```

New tests: `AiDraftDialog.test.tsx` (6 cases: two-column compare with `<mark>` highlights and
warning details, accept, discard, regenerate, history labels, quota copy) and one added case in
`MyCvsPage.test.tsx` (trigger in the Giới thiệu card → POST `/cvs/1/ai-write` with
`section=SUMMARY`).

## Migration baseline tests

The new `V39` / `V40` migrations shift the applied-migration counts assumed by the per-module
baseline tests, so their expectations were updated (prod **18 → 19**, dev **32 → 34**, and the
incremental executed counts in `RecruitmentMigrationIntegrationTest`):

```bash
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw test \
  -D "test=RecruitmentMigrationIntegrationTest,CompanyMigrationIntegrationTest,InternshipMigrationIntegrationTest"
```

```text
[INFO] Tests run: 10, Failures: 0, Errors: 0, Skipped: 0 -- RecruitmentMigrationIntegrationTest
[INFO] Tests run: 26, Failures: 0, Errors: 0, Skipped: 0 -- Company + Internship migration tests
[INFO] BUILD SUCCESS
```

## Docs and spelling

```bash
npx markdownlint-cli2 "docs/ai02/*.md"
npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell <touched files>
```

```text
markdownlint-cli2: Summary: 0 issues in 0 files
CSpell: Files checked: 120, Issues found: 0 in 0 files.
```

The CSpell dictionary gained `kubernetes`, `k8s`, `nextjs`, `laravel`, `unsourced`, `btrim`.

## Repository gates

```bash
cd mock && npm test
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw spotless:check spotbugs:check
node scripts/check-version-drift.mjs
node scripts/check-gate-sync.mjs
node scripts/sync-agent-config.mjs --check
docker compose config -q
docker run --rm -v "$PWD:/data" cytopia/yamllint:1-0.14 -c /data/.yamllint.yml /data
docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:1.7.12 .github/workflows/ci.yml
docker run --rm -v "$PWD:/repo" -w /repo sqlfluff/sqlfluff:4.5.0 lint backend/src/main/resources/db/migration/V39__ai_cv_drafts.sql
```

```text
mock: TẤT CẢ CÁC BÀI TEST ĐÃ VƯỢT QUA 100% (8/8 + Cloudinary) | exit 0
spotless:check: exit 0
spotbugs:check: exit 0
version drift: 34 monitored manifest versions match docs/03 | exit 0
gate sync: 29 gate definitions / 23 CI checks / 25 Docker harness gates synchronized | exit 0
agent config: 175 files, zero missing, zero drift, zero orphans | exit 0
docker compose config: exit 0
yamllint: exit 0 (one pre-existing truthy warning at application.yml `OFF`, present at HEAD)
actionlint: exit 0
sqlfluff V39: All Finished!
```

## Full backend suite

```bash
cd backend && JAVA_HOME=/usr/lib/jvm/java-25-openjdk ./mvnw test
```

Result recorded on the full run of this change: see the final line of the run log below.

```text
[INFO] Tests run: 1605, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

The first full run exposed nine stale baseline assertions in
`CompanyMigrationIntegrationTest`, `InternshipMigrationIntegrationTest` and
`RecruitmentMigrationIntegrationTest` (expected 18/32 migrations, incremental executed counts
9/7/16/13). They were updated to 19/34 and 10/8/18/15 respectively; the tables above record the
final green run.

The count is 1596 on the AI-02-only tree (before the upstream HS-03 media work was merged from
`develop`): the 9 tests of that HS-03 work were not part of it, and its `media/order` /
`media/{mediaId}` OpenAPI expectations were excluded (83 paths instead of 85). After merging
`origin/develop` (which now contains HS-03 via #31), the merged branch is the full 1605-test
baseline; the CI **Backend Quality Gates** job on the merged head is the authoritative green run
for this PR.

## End-to-end suite (live docker compose stack)

```bash
docker compose down -v && docker compose up -d --build
node e2e/run-all.mjs
```

```text
32/32 suites, Total Cases: 371, Total Asserts: 2592
ALL E2E TEST SUITES PASSED CLEANLY!
```

(`test_openapi_docs.test.mjs` runs against the live stack with 85 paths / 99 operations.)

Screenshots captured with Playwright against the same stack (mock provider):
`docs/images/ai02-ai-dialog.png`, `docs/images/ai02-cv-builder.png`,
`docs/images/ai02-after-accept.png`.
