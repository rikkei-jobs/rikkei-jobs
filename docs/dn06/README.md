# DN-06 (T0231EE) — Candidate-to-JD Skill Match Score

> **Vietnamese version**: [`README.vi.md`](./README.vi.md) · **Canonical Formula**: [`../matching.md`](../matching.md)

**DN-06 (`T0231EE`)** implements the shared `70/30` verified-skill match engine, PostgreSQL read-through cache with synchronous invalidation (`match_scores`), candidate & recruiter/staff APIs, and the reusable Direction A `<MatchScoreCard />` UI component (`0 B` net new CSS).

---

## 1. Architecture & Deliverables

### 1.1 Database (`Flyway V77`)

- `backend/src/main/resources/db/migration/V77__match_scores.sql`:
  - Creates `match_scores(job_id, user_id, score, detail JSONB, stale, computed_at)` inside module `recruitment` with `PRIMARY KEY (job_id, user_id)`, scalar IDs (Rule 14), `chk_match_scores_score CHECK (score BETWEEN 0 AND 100)`, and partial indexes `idx_match_scores_user_stale` and `idx_match_scores_job_stale` (`WHERE stale = FALSE`).
  - Migration totals after `V77`: **`32` production migrations** and **`58` dev migrations**.

### 1.2 Backend APIs, Caching & Security (`Spring Boot`)

- **Shared Formula & Service**:
  - `MatchScoreFormula` (`70/30` verified-score-only formula, `100 * avg(required)` fallback, `belowMinimum`, exact `50%` check). See [`../matching.md`](../matching.md) for all edge cases and 4 hand-calculated examples.
  - `JobMatchPublicService.getOrComputeMatch(Long jobId, Long userId)` reusable by downstream modules (`DN-03`, `DN-04`, etc.).
  - `JobMatchTxService` + `MatchScoreLockHelper` (`pg_advisory_xact_lock` ordered namespaces `0x4D534A42` / `0x4D535553`) + `MatchScoreInvalidationListener` (`JobSkillsChangedEvent`, `CandidateSkillsChangedEvent`).
- **REST Endpoints (`JobMatchController`)**:
  1. **`GET /api/v1/jobs/{id}/match/me`** (`ROLE_CANDIDATE`):
     - Uses `JobQueryService.getOpenPublicJob(jobId)` (`APPROVED`, non-expired, and `company.status <> LOCKED`), returning `404 NOT_FOUND` if missing, unpublished, expired, or locked.
     - Returns `400 VALIDATION_ERROR` for `id <= 0`.
  2. **`GET /api/v1/jobs/{id}/match/{userId}`** (`ROLE_HR`, `ROLE_STAFF`):
     - For `HR`: requires job ownership by `principal.getCompanyId()`, target user must be `CANDIDATE`, and satisfies **HS-05** privacy (`isProfilePublic || applicationRepository.existsByJobIdAndUserId(id, userId)`), otherwise `404 NOT_FOUND`.
     - For `STAFF`: verifies job exists and target user is `CANDIDATE`.
     - Returns `400 VALIDATION_ERROR` for `id <= 0` or `userId <= 0`.
- **Route Policy & OpenAPI**:
  - `RoutePolicyRegistry` registers `/api/v1/jobs/{id}/match/me` before `/api/v1/jobs/{id}/match/{userId}`.
  - OpenAPI spec `/api/api-docs`: **`130` paths / `149` operations**; `/api/api-docs/public-jobs`: **`4/4`**.

### 1.3 Frontend UI (`Direction A`, `0 B` new CSS)

- **Shared API & Component**:
  - `frontend/src/shared/api/jobMatch.ts` (`getMyJobMatch`, `getCandidateJobMatch`, typed `JobMatchResponse` & `JobMatchSkillItem`; corresponding to OpenAPI `JobMatchResponse` & `JobMatchSkillItemDto`).
  - `frontend/src/shared/components/MatchScoreCard.tsx`: inline SVG circular `%` ring using `--rj-*` CSS variables, `belowMinimum` warning banner (`.rj-alert-warning`), green `met` chips, red `missing` chips (`"Thiếu {gap} điểm ({candidateScore}/{minScore})"`), plus loading (`ListSkeleton`), error (`ErrorState`), and empty states (`"JD này chưa cấu hình kỹ năng yêu cầu."`).
- **Screen Integrations (main/primary column, `0 B` new CSS)**:
  - `PublicJobDetailPage.tsx` (`/jobs/:jobId`): fetches `/match/me` only when authenticated as `CANDIDATE`.
  - `JobDetailPanel.tsx` (`/candidate/jobs/:jobId`): parallel non-blocking fetch with inline error fallback.
  - `ApplicationDetailPage.tsx` (`/hr/applications/:id`, `/staff/applications/:id`): renders `<MatchScoreCard headingLevel={2} />` in `.rec-detail-primary` (`"Phân tích khớp kỹ năng JD (70/30)"`) while keeping `<MatchScoreBadge />` in the inspector rail.

---

## 2. How to Run & Sample Dev Data

```powershell
# Full stack
docker compose --env-file .env.example up -d --build --wait

# Backend formula & integration tests
mvn -f backend/pom.xml test -Dtest=MatchScoreFormulaTest,JobMatchServiceTest,JobMatchControllerIntegrationTest

# Frontend unit tests & build
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

- **Sample Accounts**: See [Default Sample Accounts (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) (no plaintext passwords are stored in documentation).
  - `candidate1@rikkeijobs.test` (`userId = 1`, private profile, applied to jobs) against `V12 Job #1` (`JAVA 75`, `SPRING_BOOT 70`, `SQL 60` required; `REST_API 70`, `DOCKER 60` preferred) -> **`85%`**, `belowMinimum = false`, `4` met (`JAVA`, `SPRING_BOOT`, `SQL`, `REST_API`), `1` missing (`DOCKER`, thiếu `60` điểm).
  - `hr1@rikkeijobs.test` (Company 1, owns `Job #1`) / `staff1@rikkeijobs.test` (`STAFF`) -> inspects `GET /api/v1/jobs/1/match/1` and `/hr/applications/:id`.

---

## 3. Verification Status

See [`VERIFICATION.md`](./VERIFICATION.md) for Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,030/2,030`, Real LSP `42/42` `0/0`, Vitest `95/95` x3, CSS `31,692 B` Node / `31,557 B` GNU, Docker E2E `49/49`), Final Gate 2 (`0` defects), and Host `/browser` verification (`PASS CÓ ĐIỀU KIỆN` with pre-existing header issues transferred to `NT-11`).
