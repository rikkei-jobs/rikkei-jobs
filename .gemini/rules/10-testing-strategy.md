# 10 — Testing Strategy and Quality Assurance

## 1. Core Principles

Maintain comprehensive automated test coverage across all application tiers.
Adopt Test-Driven Development (TDD) as the default engineering workflow.
Ensure all tests are hermetic, deterministic, and isolated from external dependencies.

## 2. Test Pyramid Distribution & Baselines

Structure automated testing across three distinct pyramid tiers adhering to established baselines:

- Unit Tests (~70% of total test suite):
  - Scope: Test pure business logic, domain models, validations, state transitions, and utility functions in complete isolation.
  - Backend: JUnit 5 with Mockito for service and domain layer tests (baseline 1939 tests across 160 classes).
  - Frontend: Vitest 5.1.0 with @testing-library/react for component and hook testing (baseline 1047 tests across 86 files).
- Integration Tests (~20% of total test suite):
  - Scope: Verify component interactions, database operations, security filters, and HTTP error boundaries.
  - Backend: Spring Boot @SpringBootTest combined with Testcontainers 2.0.5 for PostgreSQL integration tests (28 prod / 52 dev Flyway migrations through V69/V70).
  - Mock Server: Standalone integration suite in mock/test-runner.js verifying 11 business endpoints + Cloudinary mock namespace and 5 testing tools.
- End-to-End Tests (~10% of total test suite):
  - Scope: Validate full-stack user journeys and contracts using opaque-box testing across 4 Tiers via e2e/run-all.mjs (44 suites, 443 test cases, 4016 assertions; including `e2e/tier1-features/test_cv_builder.test.mjs`, `e2e/tier1-features/test_staff_profile_review.test.mjs`, `e2e/tier1-features/test_ai_cv_drafts.test.mjs`, `e2e/tier1-features/test_learning_enrollment.test.mjs`, `e2e/tier1-features/test_learning_path.test.mjs`, `e2e/tier1-features/test_composite_competency_badges.test.mjs`, `e2e/tier1-features/test_offer_onboarding.test.mjs`, `e2e/tier1-features/test_interview_schedule.test.mjs`, `e2e/tier1-features/test_recruitment_board.test.mjs`, and `e2e/tier1-features/test_internship_placements.test.mjs`; `TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).

## 3. Test-Driven Development (TDD) Default

Follow the Red-Green-Refactor discipline when writing code:

1. Red: Write a focused, automated test that reproduces the defect or specifies the new requirement. Confirm that the test fails as expected.
2. Green: Implement the minimal production code necessary to satisfy the test assertions.
3. Refactor: Optimize code structure, remove duplication, and enhance readability while keeping all tests passing.
4. Never complete a development task or submit a pull request without accompanying automated test coverage.

## 4. Hermetic and Isolated Test Discipline

Enforce hermetic test environments across all test suites:

- Dynamic Port Allocation: Never bind fixed host ports (e.g. 5432 or 8080) in integration tests. Testcontainers must allocate ephemeral random ports via postgres.getJdbcUrl().
- No External Network Calls: Disallow external internet or third-party service communication during test runs. Direct external calls through the local mock server.
- Database State Isolation: Maintain clean database state between tests. Never permit development seed data from V2__dev_seed.sql to pollute production integration test suites.
- API Documentation Dev-Only: OpenAPI specs (`/api/api-docs` exposing 115 paths / 133 operations plus 4 paths / 4 operations on `/api/api-docs/public-jobs`, and legacy `/api-docs`) and Swagger UI (`/api/docs` and legacy `/swagger-ui.html`) are enabled exclusively in the dev profile and disabled in production.

## 5. Flaky Test Zero-Tolerance Policy

Treat any intermittent or non-deterministic test failure as a critical severity defect:

- Prohibition of Static Delays: Never use Thread.sleep() in Java or arbitrary setTimeout() in TypeScript. Use dynamic polling utilities such as await waitFor(...) or explicit polling assertions.
- No Retries for Passing CI: Prohibit retrying failed test jobs to achieve a passing CI run.
- Quarantine Policy: When a test is identified as flaky, diagnose its root cause immediately or quarantine the test behind an explicit issue ticket.

## 6. Verification Commands

Execute the verified testing commands locally:

```bash
# Run backend unit and Testcontainers integration tests (1939 tests across 160 classes)
./mvnw test

# Run frontend Vitest unit test suite (1047 tests across 86 files)
npm run test --prefix frontend

# Run external mock server integration test suite
node mock/test-runner.js

# Execute complete opaque-box 4-tier E2E test suite (44 suites, 443 test cases, 4016 assertions; TC-T1-UT01-15 skipped awaiting Phase 2 CvPort adapter)
node e2e/run-all.mjs
```
