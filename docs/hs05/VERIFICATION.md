# HS-05 verification

## Local environment

Run date: 2026-11-29. Node.js 26.5.1 and OpenJDK 25.0.4 on Linux.
The project pins Java 25 and Node.js 24 for CI.
Docker CLI is installed, but its daemon socket is absent. Starting the system service requires
sudo authentication, so local container-based results must not be reported as passing.

## Regression reproduction

Before the fix, `CandidateProfileHs02Test` reported:

```text
Tests run: 8, Failures: 2, Errors: 0, Skipped: 0
```

The failures showed that profile edits could grant consent or clear consent set by submission.
The frontend payload regression also failed before removing the old publication checkbox.

## Targeted verification

Command (backend directory, with JDK 25 selected):

```bash
./mvnw test -Dtest=ProfileVisibilityServiceTest,CandidateProfileHs02Test,ProfileEvaluationServiceTest,RoutePolicyRegistryTest
```

```text
Tests run: 46, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

Command (frontend directory):

```bash
npm run test -- src/features/candidate/__tests__/ProfileVisibilitySection.test.tsx src/features/candidate/__tests__/CandidateProfilePage.test.tsx
```

```text
Test Files  2 passed (2)
Tests  19 passed (19)
```

## Full verification

The full `./check.sh` run returned exit 1. Frontend lint, typecheck, build and all 621 tests
passed; backend compilation, Spotless and SpotBugs passed. Agent configuration sync/validation,
CSpell and gate parity passed. PostgreSQL integration tests and the four Docker-backed linters
could not run because `/var/run/docker.sock` is absent. A Markdownlint heading error in the PR
text was then fixed; the targeted rerun reported `Summary: 0 issues in 0 files`.

A fresh full local gate run is performed after that correction. Final CI status is available in
the pull request checks; the PR verification section records the observed run and revision.
Container-based acceptance is covered by `ProfileVisibilityIntegrationTest` in the backend CI job.
