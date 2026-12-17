# DN-03 (T0232EA) — Verification Evidence

> **Status**: **ALL GATES VERIFIED PASS** — Final Gate 1 (`.\check.ps1`, `./check.sh`, Backend Maven/Spotless/SpotBugs/LSP, Frontend Vitest/Build/Budgets/Contrast, Fresh Docker Compose E2E), Final Gate 2 (`Reviewer` + `Challenger`, `0` defects), and Host `/browser` Verification (`Batch 1` & `Batch 2`) **ALL PASSED 100%**.

---

## 1. Final Gate 1 — Repository CI & Build Evidence

| Gate | Command / Tool | Outcome | Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Windows Gate Runner | `.\check.ps1` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `18m13s`). |
| POSIX Gate Runner | `./check.sh` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `17m44s`, Git Bash without `MSYS_NO_PATHCONV`). |
| Backend Maven Suite | `.\mvnw.cmd spotless:check clean test-compile spotbugs:check test` | **PASS** | **`2,050/2,050`** Maven tests passed (`Failures: 0, Errors: 0, Skipped: 0`); `SpotBugs` **`0/0`**; Spotless **`848` files clean**; `-Xlint:all -Werror` `0` warnings. |
| Real Java LSP | `redhat.java` + `vmware.vscode-spring-boot` | **PASS** | **`70/70`** Java files verified with **`0/0`** errors/warnings and **`0` Eclipse debris**. |
| SQL Lint | `sqlfluff lint backend/src/main/resources/db/migration/V79__shortlists_and_job_invitations.sql --dialect postgres` | **PASS** | **`0`** SQLFluff violations. |
| Frontend Vitest (x3) | `npm --prefix frontend run test -- --run` (3 consecutive runs) | **PASS** | **`97/97`** test files, **`1,103/1,103`** tests passed x3, **`0 act()`** warnings. |
| CSS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.css`) | **PASS** | **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`, **`0 B` net new CSS**). |
| Entry JS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.js`) | **PASS** | **`91,926 B`** (`<= 105,000 B`). |
| Contrast Audit | `node scripts/compute-contrast.mjs` | **PASS** | **`149/149`** color pairs, `0` violations. |
| OpenAPI Contract | `/api/api-docs` & `/api/api-docs/public-jobs` | **PASS** | **`137` paths / `157` operations** (`+7/+8` from `130/149`); `public-jobs` remains **`4/4`**. |
| Docs & Config Lint | `markdownlint-cli2`, `cspell`, agent-config validators | **PASS** | `docs/dn03/*.md` verified with **`0`** lint, spelling, or config errors. |

---

## 2. Fresh Docker Compose & E2E Evidence

- **Clean Run 1 (`docker compose --env-file .env.example up -d --build --wait` -> `node e2e/run-all.mjs`)**: **`50/50` suites PASS**, **`480` cases**, **`4,645` assertions** (`112.50s`).
- **Repeat Run 2 on live stack (without DB reset)**: `test_dn03_hr_sourcing`, `test_applications` (cleaning `id > 9` while preserving V70 `applications 1..9`), `test_internship_placements`, and `test_openapi_docs` all **PASS** (`46/50` total — the 4 failures in Run 2 are legacy pre-`DN-03` suites leaving stateful rows from Run 1).
- Post-run hygiene: `mock/data.json` = `0` diff; after `docker compose down -v`, `0/0/0` `rikkei*` containers/volumes/networks.

---

## 3. Final Gate 2 — Independent Review Evidence

- **Reviewer (`70ff8d06`) + Challenger (`3ecf808e`)**: **PASS — `0` defects remaining** (verified after scoping cleanup to `id > 9` preserving V70 `applications 1..9` in `test_dn03_hr_sourcing.test.mjs:164-172` and `test_applications.test.mjs:533`, plus updating the `"137 paths / 157 operations"` assertion label in `test_openapi_docs.test.mjs:424`).

---

## 4. Host `/browser` Verification (`PASS 100%`)

Executed live against the Docker Compose stack (`http://127.0.0.1:3000`, `0` `console.error`, `0` `pageerror`, `0` HTTP `429`, `0` HTTP `>= 500`):

- **Batch 1 (`194180f6`) — PASS 100%**:
  - [x] `hr2` `/hr/jobs`: Direction A (`163` `.rj-*` classes, `0` emoji), all 6 `statusCounts` + `Quan tâm` badge rendered accurately, JD status filtering PASS.
  - [x] `hr2` `/hr/jobs/2/candidates`: shows `Trần Thị Bình` (`PUBLIC`, `77%` match), strictly excludes `PRIVATE`/`REJECTED` candidates, **`0` email/phone/`@` PII** exposed, `minScore` and `skillIds` filters PASS.
  - [x] Shortlist toggle persists across reload; Invite `.rj-dialog` (`Escape` closes cleanly, `POST .../invite -> 201`); expired `Job #12` returns `409` with clear user-facing error copy.
  - [x] Mailpit (`:8025`): verified 2 Vietnamese HTML+text emails with full diacritics delivered to `candidate2`, containing `/candidate/invitations` CTA link and `0` third-party PII.
  - [x] `candidate2` `/candidate/invitations`: **`13`** nav items in candidate shell; applying to `Job #2` via `<ApplyDialog>` loads real CVs (`GET /api/v1/cvs -> 200`) and submits (`POST .../apply -> 201`), transitioning invitation **`SENT -> APPLIED`**; declining `Job #8` transitions to **`DECLINED`**, and subsequent direct apply on `/candidate/jobs/8` preserves **`DECLINED`** history; `hr2` `/hr/jobs` reflects `Job #2` `SUBMITTED` increment (`1 -> 2`) and `Job #8` `SUBMITTED` increment (`0 -> 1`).
- **Batch 2 (`1bc207aa`) — PASS 100%**:
  - [x] `16/16` responsive viewport matrix (`320..1920` + `640x450`, Light & Dark) across `/hr/jobs`, `/hr/jobs/2/candidates` (including `"Danh sách quan tâm"` tab), and `/candidate/invitations`: **`0` horizontal overflow**, **`0` element overlaps**.
  - [x] Keyboard accessibility & regression flows (`DN-02`, `DN-06`, `<MatchScoreCard>`) PASS.
  - [x] Swagger UI (`/api/docs`) verified all **`8/8`** `DN-03` endpoints (`137/157`) & `public-jobs` (`4/4`).
- **Pre-existing observation transferred to `NT-11_BACKLOG.md`**: The `"Ứng tuyển"` CTA on `/candidate/jobs/:id` remaining enabled after applying is pre-existing `UT-01` behavior (`git diff origin/develop -- frontend/src/features/candidate/components/JobDetailPanel.tsx` = `0` changes), logged in `NT-11_BACKLOG.md`.
