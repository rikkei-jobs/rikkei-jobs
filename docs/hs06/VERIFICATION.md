# HS-06 verification evidence (T022EFA)

All commands run on this workstation, 2026-12-10, branch `feature/T022EFA-staff-profile-review`
(based on DT-02 `feature/T023D34-lms-course-enrollment` + HS-05 from PR #32).

## Backend (JDK 25, Testcontainers PostgreSQL 18.6)

```bash
export JAVA_HOME=/usr/lib/jvm/java-25-openjdk
cd backend && ./mvnw test-compile            # BUILD SUCCESS (0 warnings)
./mvnw spotless:check                        # BUILD SUCCESS
./mvnw spotbugs:check                        # BugInstance size is 0
./mvnw test -o -Dtest=StaffProfileReviewIntegrationTest
# Tests run: 5, Failures: 0, Errors: 0, Skipped: 0
./mvnw test -o -Dtest=ProfileVisibilityIntegrationTest,ProfileVisibilityServiceTest,...
# 59 tests, 0 failures after HS-06 adjustments
```

Full backend suite (`./mvnw test -o`, surefire aggregates):

```text
run=1406 failures=0 errors=0 skipped=0   (122 surefire report files)
```

Migration baselines updated: prod/default **17 → 19** (V35, V43), dev **30 → 34**
(V35, V36, V43, V44). OpenAPI **70 → 79 paths** (9 new operations, 82 → 91).

## Frontend

```bash
npm --prefix frontend run lint       # 0 errors
npm --prefix frontend run typecheck  # 0 errors
npm --prefix frontend run test       # 711 tests, 0 failures (57 files; new StaffProfileReviewPage ×5)
npm --prefix frontend run build      # built successfully
```

## Full local gates (`./check.sh`)

Gate results observed in `/tmp/hs06-check2.log` (run 2):

- PASS: Node, Java 25, Docker, Mock suite (8 criteria), ESLint, TypeScript,
  Vitest (all unit tests), Vite build, Java compiler (-Xlint:all -Werror),
  Spotless, SpotBugs.
- The runner was exercised with a bounded `timeout`; remaining container/docs
  gates continue in GitHub Actions (see PR checks). No gate was faked.

## Live stack smoke (docker compose, dev profile)

```bash
docker compose up -d --build
curl http://localhost:8080/api/v1/health          # {"status":"UP"}
curl http://localhost:8080/api/api-docs           # 79 paths incl. /staff/profile-reviews,
                                                  # /staff/profiles/{userId}/preview, .../self-declared
# as staff1: queue returns candidate1 (2026-12-08) then candidate3 (2026-12-09, rejectedTimes=1)
# preview keys contain no email/phone/address
```

Screenshots (live stack, `staff1@rikkeijobs.test`): `docs/images/hs-06-staff-queue.png`,
`docs/images/hs-06-staff-reject-dialog.png`.

## Acceptance mapping

| Criterion | Evidence |
|---|---|
| Queue only PENDING, oldest first | `StaffProfileReviewIntegrationTest.queueShowsPendingOldestFirstWithClassAndRejectionCount` |
| Preview hides email/phone | Same suite `previewMasksContactsAndNeverLeaksEmailOrPhone` + live DTO keys |
| Reject requires reason; approve advances queue | `approveAndRejectMoveQueueAndRequireReason` + FE dialog test |
| SUMMARY edit writes profile_edits old/new; verified untouched | `selfDeclaredEditWritesAuditAndProtectsVerifiedScores` |
| HR/CANDIDATE → 403 | `roleBoundariesForbidHrAndCandidate` (+ RoutePolicyRegistry parity tests) |
| PR description, sample data, screenshots, OpenAPI | This folder + `docs/images/hs-06-*.png` + `/api/docs` 79 paths |
