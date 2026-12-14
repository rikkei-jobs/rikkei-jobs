# Rikkei Jobs — Opaque-Box E2E Integration Test Suite

This directory contains the automated end-to-end (E2E) integration test suite for the Rikkei Jobs platform.

## Architecture & Philosophy

- **Zero External Test Dependencies**: Built entirely using Node.js native test runner (`node:test`) and assertion engine (`node:assert/strict`). No third-party test frameworks or packages required.
- **Opaque-Box Verification**: Tests interact strictly via public HTTP network interfaces against live running services (Frontend: 3000, Backend: 8080, Mock: 9000, Mailpit: 8025).

## Test Tiers Overview

1. **Tier 1 — Feature Coverage (`tier1-features/`)**: Verifies the 11 external mock endpoints, 5 mock testing tools (including `POST /mock/cloudinary/fail-next`) and `/cloudinary/*` contract, backend health status, error responses, frontend serving, authentication features, DG-01 Mentor Evaluation templates, happy-path submission, OpenAPI `/api-docs` exposure (`test_evaluation_features.test.mjs`), DN-01 Company Profile & HR Accounts happy paths, Mailpit Vietnamese onboarding email, forced password change, PNG/JPEG logo upload to Cloudinary CDN with direct lossless delivery verification, removal of `GET /api/v1/companies/me/logo` (`405`), OpenAPI 5 DN-01 operations, and 6-caller RBAC matrix (`test_company_features.test.mjs`), NT-02 OpenAPI `/api/docs` & `/api/api-docs` rendering, Swagger UI assets on `:8080` and `:3000`, 97-path / 114-operation contract (plus 4-path / 4-operation `/api/api-docs/public-jobs`), DG-03, DT-03, DT-02, AI-02, HS-06, HS-05 & HS-04 endpoint/schema spot-checks, `@Hidden` exclusion of `TestErrorController`, legacy redirects, and `hr1` allow-list (`test_openapi_docs.test.mjs`), DG-03 composite 3-source skill score (`JAVA = 80.33`), `OverallCompetency` (`POSITION 1`), `score_weights` recompute, `IOC_COMPLETED` & `JAVA_MASTER` grant/revoke history, Admin `PUT` (1st & 2nd) / `DELETE` + 0-evidence `DOCKER` cleanup, `400`/`404` boundaries, and HS-05 Two-Key Door on `/competency` & `/badges` (`test_composite_competency_badges.test.mjs`), candidate self-assessment & skill comparison (`test_self_assessment.test.mjs`), HS-05 consent-based profile visibility, staff review queue, approve/reject/withdraw transitions, HR two-key isolation without PII leakage, and `V50` seed preservation (`test_profile_visibility.test.mjs`), HS-04 CV builder CRUD, section selection, PDF export (`application/pdf` + `%PDF-`), public QR profile Two-Key gate, cross-candidate 404 IDOR, and 5-CV `409 CV_LIMIT_REACHED` cap (`test_cv_builder.test.mjs`), AI-02 verified-data CV draft generation under `AI_PROVIDER=mock`, anti-fabrication warnings (`UNSUPPORTED_CLAIM: Kubernetes`, `NUMERIC_CLAIM: 30`), self-declared exclusion, `accept` (`SUMMARY`/`PROJECT`) & `discard` (`409 AI_DRAFT_ALREADY_RESOLVED` replay guard), closed/draft JD `404` (`jobId=11`/`12`) vs open JD `jobId=4`, paginated history with `V56` seed preservation, 5-role RBAC & IDOR `404`, and `after()` state restoration (`test_ai_cv_drafts.test.mjs`), HS-06 staff review queue ordering and server-side filters (`q`, `classCode`, `courseName`), `UT-03` contact-masked preview, self-declared edits (`HEADLINE`, `SUMMARY`, `SELF_SKILL`) keeping `verifiedScore` intact, approve/reject transitions with immediate HR visibility, and 5-role RBAC matrix (`test_staff_profile_review.test.mjs`), DT-02 supplementary LMS course suggestions from DT-01 missing skills, LMS outage `503` isolation, duplicate enrollment `409 ALREADY_ENROLLED`, unmapped pair `400 VALIDATION_ERROR`, `IN_PROGRESS`/`COMPLETED` refresh -> `LMS` evidence -> verified skill score -> gap reduction, and `after()` mock + Postgres restoration (`test_learning_enrollment.test.mjs`), DT-03 supplementary learning path generation ordered by mandatory-first & descending gap, `V60` seed preservation (`candidate2` `DONE` / `readinessAtStart=14`, `candidate1` `PENDING` + `ARCHIVED` history), `404` when target/path missing, `DT-02` completion -> `DONE` (`doneAt`, `%` & `currentReadiness` rise), auto-archive into `history` on `PUT /me/target`, `401/403` RBAC, concurrent `POST /me/learning-path` serialization, and `after()` restoration (`test_learning_path.test.mjs`), plus internships (`test_internships.test.mjs`), job applications (`test_applications.test.mjs`), recruitment process (`test_recruitment_process.test.mjs`), and external data synchronization (`test_data_sync.test.mjs`).
2. **Tier 2 — Boundaries & Security (`tier2-boundaries/`)**: Tests unauthorized access (401), forbidden role calls (403), invalid payload validation (400), business conflicts (409), IDOR protections (404), simultaneous submit concurrency (`test_evaluation_boundaries.test.mjs`), DN-01 `taxCode` format/concurrency boundaries, duplicate HR email across roles, CR/LF injection, `taxCode`/`status` immutability, required `@Version` optimistic locking (400 missing / 409 stale), uniform `405 METHOD_NOT_ALLOWED` on `PUT /api/v1/companies/{id}` (own/other/missing) + cross-tenant `GET /api/v1/companies/{id}` 404, exact `2,097,152` vs `2,097,153` byte logo limits and bounded `max-swallow-size: 5MB` (`413 PAYLOAD_TOO_LARGE` / 20 MB rejection) on `:8080` and `:3000/api/`, header-first `4,096x4,096` image bounds without OOM, invalid/traversal file payloads, `405` on removed `GET /api/v1/companies/me/logo`, and forced `502 LOGO_STORAGE_UNAVAILABLE` boundary + recovery (`test_company_boundaries.test.mjs`), NT-02 5-role RBAC matrix & ownership guards across `GET/PUT /companies/{id}`, `/me` endpoints (including DT-02, DT-03, and DG-03 routes on `:8080` and `:3000`), `/me/job-recommendations`, `/profiles/{userId}/skills`, `/profiles/{userId}/competency`, `/profiles/{userId}/badges`, `/profiles/{userId}/evaluations`, `/admin/users/{id}/skills/{skillId}/score`, `/evaluation-templates`, `/evaluations*`, `/target-positions`, `/jobs/{jobId}`, `<= 0` ID boundaries, unsupported HTTP methods, `.anyRequest().denyAll()` unmapped-route parity, `hr1` `403 MUST_CHANGE_PASSWORD`, and Nginx `:3000/api/v1/` parity (`test_rbac_matrix_boundaries.test.mjs`), plus AI-05 governance RBAC (401/403 on all 4 `/api/v1/admin/ai-*` endpoints), 400 query parameter validation, 409 optimistic locking conflict, A6 blank API key & model path-injection rejection, A3 zero-log disabled recommendations, A2 quota-exhaustion graceful degradation, and UTC summary/logs count agreement (`test_ai_governance_admin.test.mjs`).
3. **Tier 3 — Combinations (`tier3-combinations/`)**: Verifies state mutation lifecycles (enrollment -> progress updates -> mock reset), auth lifecycles, and DN-01 `must_change_password` filtering across company endpoints, multi-HR company sharing, PNG-to-JPEG Cloudinary logo replacement (including `@Version` increment, stale CDN version `404`, and stale-version `409` vs refreshed-version `200` on subsequent `PUT`), `hr1`/`hr2` & Company A/B tenant isolation, and Nginx `:3000/api/` proxy parity without `/cloudinary/` proxying (`test_company_combinations.test.mjs`).
4. **Tier 4 — Real-World Scenarios (`tier4-scenarios/`)**: End-to-end integration flows simulating candidate batch addition, course completion, external service failure resilience (HTTP 503 `EXTERNAL_UNAVAILABLE`), DG-01 evaluation profile visibility (`test_evaluation_scenarios.test.mjs`), and DN-01 enterprise onboarding via Mailpit & Nginx, cross-tenant attack audit, two-HR `@Version` recovery, forced `502 LOGO_STORAGE_UNAVAILABLE` DB invariance + recovery, OpenAPI & optional PostgreSQL security/storage audit (`companies.logo_url`, `companies.logo_public_id`, absence of `company_logos`, 9 seed users) (`test_company_scenarios.test.mjs`).

## Suite Totals

- **Current Baseline**: `40` suites across 4 tiers, `413` test cases, `3460` assertions (`20677` lines; up from prior `39` suites / `406` cases / `3331` assertions).

## Running the Suite

### Prerequisites

The application stack must be running from a clean database volume with `--env-file .env.example` (re-running `test_self_assessment.test.mjs`, `test_profile_visibility.test.mjs`, or `test_staff_profile_review.test.mjs` requires a fresh stack via `down -v` because `candidate1` enters the 7-day cooldown and accumulates `profile_reviews` / `profile_edits` audit rows during the tests):

- **Linux / macOS (Bash)**:

  ```bash
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example down -v
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Windows PowerShell**:

  ```powershell
  $env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
  docker compose -p rikkei-jobs --env-file .env.example down -v
  docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Dev & E2E Rate-Limit Headroom**: `.env.example` sets `APP_SECURITY_RATE_LIMIT_LOGIN_MAX_REQUESTS_PER_IP=400` and `APP_SECURITY_RATE_LIMIT_SSO_MAX_REQUESTS_PER_IP=120` (development and E2E headroom only). A full 40-suite E2E run on a fast host consumes ~193 `POST /api/v1/auth/login` and ~57 `POST /api/v1/auth/sso` requests inside a single 60-second window, which exceeds the `160` login code default if `--env-file .env.example` is omitted. `AuthRateLimitProperties` and `docker-compose.yml` defaults remain `160` / `60`, and **production MUST NOT set these headroom overrides**.

### Execute All Tests

From the repository root:

```bash
node e2e/run-all.mjs
```

### Execute Specific Tier or Test

You can execute individual test files using Node's native test runner:

```bash
node --test e2e/tier1-features/test_mock_11_endpoints.test.mjs
```
