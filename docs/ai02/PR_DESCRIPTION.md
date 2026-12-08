# AI-02 (T023DBC) — AI writes CV sections from verified profile data

## What this does

AI writes two free-text CV sections — **SUMMARY** (Giới thiệu) and **PROJECT** (project
description) — using only facts that already exist in the candidate's own profile. The result is a
**draft**: the CV is untouched until the candidate presses **"Dùng bản này"**.

New table `ai_drafts` (owned by the ai module, `V39__ai_cv_drafts.sql`):

```text
ai_drafts(id, user_id, cv_id, section SUMMARY|PROJECT, project_id, target_job_id,
          input_snapshot JSONB, output, warnings JSONB, status DRAFT|ACCEPTED|DISCARDED,
          created_at)
```

Flow:

1. `POST /api/v1/cvs/{id}/ai-write {section, projectId?, jobId?}` — the ai module asks the candidate
   module for an immutable `CvAiSnapshot` through the new `CandidateCvAiService` seam (headline,
   current text, verified + self-declared skills with scores, educations, certificates, IOC
   internships, project under rewrite). With `jobId`, the JD's required skills come from the existing
   company-module `JobQueryService.getOpenJob` (DRAFT/expired → 404) and the prompt emphasizes them.
   The prompt fences every value with `<<< >>>`, strips control characters and forbids invented
   facts; the governed `AiService` gateway applies PII masking, daily quota (429 `RATE_LIMITED`),
   the admin kill switch (409 `AI_DISABLED`) and audit logging.
2. **Anti-fabrication validation** (`AiFabricationValidator`): every known technology token in the
   output must exist in the exact facts sent to the model, and every quantified claim (%, years,
   people, months...) must have its number present in the input. Otherwise the response carries
   `warnings`: `{"kind":"UNSUPPORTED_CLAIM","value":"Kubernetes"}` or
   `{"kind":"NUMERIC_CLAIM","value":"30"}`. Warnings never block the human decision — the UI shows
   them highlighted.
3. `POST /api/v1/ai-drafts/{id}/accept` — the candidate module writes the text into
   `candidate_profiles.summary` (SUMMARY) or `portfolio_projects.description` (PROJECT; only the
   description column changes) and the draft becomes `ACCEPTED`. `POST .../discard` marks it
   `DISCARDED` and changes nothing. Each draft is single-use: resolved → `409
   AI_DRAFT_ALREADY_RESOLVED`.
4. `GET /api/v1/cvs/{id}/ai-drafts?page=1&size=20` — full history, newest first, every status, with
   the `currentText` that was shown side by side when the draft was generated.

Ownership: foreign CV/project/draft → **404** (never 403); HR/MENTOR/STAFF/ADMIN → **403**;
anonymous → **401**.

With `AI_PROVIDER=mock` the provider returns canned Vietnamese text that deliberately contains one
fabricated technology (`Kubernetes`) and one unsourced number (`30%`), so the warning path is
demonstrable without a real LLM. `ai.mock.cv-draft` overrides it.

Frontend: the **"AI viết giúp"** trigger on the Giới thiệu card and on each project row opens
`AiDraftDialog` — a portal dialog with focus trap, Escape, focus restore, the two-column
**Hiện tại | AI đề xuất** compare (warned details highlighted with the warning design tokens), the
warning list, **Dùng bản này / Bỏ / Viết lại**, and the recent draft history. On accept the
catalogue is refetched so the live preview shows the new text.

## Run and data

See [behaviour, sample data and acceptance coverage](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/T023DBC-ai-cv-verified-data/docs/ai02/README.md) and
[verification evidence](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/T023DBC-ai-cv-verified-data/docs/ai02/VERIFICATION.md).

`docker compose up -d --build`. Flyway applies `V39__ai_cv_drafts.sql` (DDL) and
`V40__dev_ai_drafts_seed.sql` (dev seed: one ACCEPTED summary draft with a Kubernetes warning, one
DISCARDED project draft with a numeric warning, both for `candidate1` on
`hs04-dev-cand1-backend-token-01`). No new runtime dependencies. Login
`candidate1@rikkeijobs.test` / `Test@123` (enterprise tab) → **CV của tôi** (`/candidate/cvs`).
OpenAPI at `/api/docs` in dev: **85 paths / 99 operations**, four of them new.

## Screenshots

Captured live from the docker compose stack with `AI_PROVIDER=mock`, `candidate1@rikkeijobs.test`,
**CV của tôi** (`/candidate/cvs`):

### Compare dialog — Kubernetes and 30% highlighted, warning list

![AI compare dialog](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023DBC-ai-cv-verified-data/docs/images/ai02-ai-dialog.png)

### The Giới thiệu card with the **AI viết giúp** trigger

![CV builder](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023DBC-ai-cv-verified-data/docs/images/ai02-cv-builder.png)

### After **Dùng bản này** — the preview shows the accepted summary

![After accept](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023DBC-ai-cv-verified-data/docs/images/ai02-after-accept.png)

A text layout sketch is also checked in at `docs/ai02/README.md`.

## API

| Endpoint | Role | Purpose |
|---|---|---|
| `POST /api/v1/cvs/{id}/ai-write` | CANDIDATE | Generate one draft for SUMMARY or PROJECT (optional `jobId`) |
| `GET /api/v1/cvs/{id}/ai-drafts` | CANDIDATE | Draft history of the CV (1-based, max 100) |
| `POST /api/v1/ai-drafts/{id}/accept` | CANDIDATE | Apply the draft; single-use |
| `POST /api/v1/ai-drafts/{id}/discard` | CANDIDATE | Reject the draft; CV unchanged |

All four carry `@PreAuthorize("hasRole('CANDIDATE')")` and sit in `RoutePolicyRegistry` section 12
(new). `RoutePolicyRegistryTest`, `RbacEndpointPolicyCoverageIntegrationTest` and
`OpenApiCoverageIntegrationTest` enforce policy/OpenAPI parity.

## Acceptance criteria — verified

| Criterion | Result |
|---|---|
| `AI_PROVIDER=mock` works | `AiCvDraftIntegrationTest` (7 tests) with `ai.provider=mock` on Testcontainers PostgreSQL |
| Mock returns a skill absent from the profile → warning | `warnings[0] = {kind: UNSUPPORTED_CLAIM, value: Kubernetes}` asserted over HTTP |
| "Dùng bản này" changes the CV | accept rewrites `candidate_profiles.summary`; CV preview shows the new text |
| "Bỏ" leaves the CV unchanged | discard keeps summary and project description byte-identical |
| History stores all drafts | `GET /cvs/{id}/ai-drafts` returns DRAFT + ACCEPTED + DISCARDED, paginated |
| OpenAPI updated with new endpoints | 85 paths / 99 operations; parity tests + e2e `test_openapi_docs.test.mjs` |

## Verification

- Targeted backend: `AiFabricationValidatorTest` (6), `AiCvPromptBuilderTest` (4),
  `AiCvDraftIntegrationTest` (7) — all pass.
- Regression suites updated for the new migrations: prod/default **18 → 19** schema migrations,
  dev **32 → 34**, AI governance inventory includes `39`/`40`, OpenAPI **81 → 85** paths.
- Full backend suite: **1605 tests, 0 failures, 0 errors** (`./mvnw test`, BUILD SUCCESS).
- Frontend: lint, typecheck, build clean; full Vitest suite **712 tests / 58 files** pass (new:
  `AiDraftDialog.test.tsx` ×6, `MyCvsPage.test.tsx` +1).
- Docs: Markdownlint and CSpell clean (dictionary extended with `kubernetes`, `k8s`, `nextjs`,
  `laravel`, `unsourced`, `btrim`).
- Raw commands and output for every gate are in
  [docs/ai02/VERIFICATION.md](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/T023DBC-ai-cv-verified-data/docs/ai02/VERIFICATION.md).

## Notes for merge

- **Merge order matters.** This branch is stacked on HS-04 (`cfb4cad`, PR #36) and the HS-05
  visibility work (PR #32), neither of which is in `develop` yet — merge those first, or merge this
  branch after them. `V39` / `V40` are the next free pair after their `V35`/`V36`; if any other
  branch lands a migration first, renumber to the next free odd/even pair and re-run the baseline
  tests.
- Module boundaries: `ai_drafts` is ai-owned; all candidate reads/writes go through
  `CandidateCvAiService`; the JD lookup uses the existing `JobQueryService` contract. No cross-module
  FK/JOIN.
- `ai.mock.cv-draft` lives in `application.yml`; the default is safe (no PII) and is what the mock
  acceptance path exercises.

<!-- The pull request body adds the standard "Generated with Claude Code" footer when posted. -->
