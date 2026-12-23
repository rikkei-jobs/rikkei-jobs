# DN-06 (T0231EE) — Verification Evidence

> **Status**: Final Gate 1 (`.\check.ps1`, `./check.sh`, Backend Maven/Spotless/SpotBugs/LSP, Frontend Vitest/Build/Budgets/Contrast, Fresh Docker Compose E2E) and Final Gate 2 (`Reviewer` + `Challenger`, `0` defects) **ALL GREEN**; Host `/browser` Verification **PASS CÓ ĐIỀU KIỆN** (Option A approved — `<MatchScoreCard>` & all `DN-06` flows pass 100%, with 2 pre-existing header layout issues documented and transferred to `NT-11`).

---

## 1. Final Gate 1 — Repository CI & Build Evidence

| Gate | Command / Tool | Outcome | Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Windows Gate Runner | `.\check.ps1` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `17m0s`). |
| POSIX Gate Runner | `./check.sh` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `16m38s`, `346` Markdown docs `0` errors). |
| Backend Maven Suite | `.\mvnw.cmd spotless:check clean test-compile spotbugs:check test` | **PASS** | **`2,030/2,030`** Maven tests passed (`Failures: 0, Errors: 0, Skipped: 0`); `javac` `645` main + `175` test (`0` warnings); Spotless `820` files clean; `SpotBugs` **`0/0`**. |
| Real Java LSP | `redhat.java` + `vmware.vscode-spring-boot` | **PASS** | **`42/42`** Java files verified with **`0/0`** errors/warnings and `0` Eclipse debris. |
| SQL Lint | `sqlfluff lint backend/src/main/resources/db/migration/V77__match_scores.sql --dialect postgres` | **PASS** | **`0`** SQLFluff violations. |
| Frontend Vitest (x3) | `npm --prefix frontend run test -- --run` (3 consecutive runs) | **PASS** | **`95/95`** test files, **`1,094/1,094`** tests passed x3, **`0 act()`** warnings. |
| CSS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.css`) | **PASS** | **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`, **`0 B` net new CSS**). |
| Entry JS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.js`) | **PASS** | **`91,616 B` Node `zlib -9`** / **`91,444 B` GNU `gzip -9`** (`<= 105,000 B`). |
| Contrast Audit | `node scripts/compute-contrast.mjs` | **PASS** | **`149/149`** color pairs, `0` violations. |
| OpenAPI Contract | `/api/api-docs` & `/api/api-docs/public-jobs` | **PASS** | **`130` paths / `149` operations** (`+2/+2` from `128/147`); `public-jobs` remains **`4/4`**. |
| Docs & Config Lint | `markdownlint-cli2`, `cspell`, agent-config validators | **PASS** | `docs/matching.md` and `docs/dn06/*.md` verified with **`0`** lint/spell/config errors. |

---

## 2. Fresh Docker Compose & E2E Evidence

- Clean stack boot (`docker compose --env-file .env.example up -d --build --wait`): all services healthy.
- Full E2E suite (`node e2e/run-all.mjs`): **`49/49` suites PASS**, **`474` cases**, **`4,539` assertions** (`85.63s`).
- `DN-06` E2E (`e2e/tier1-features/test_dn06_job_matching.test.mjs`) & OpenAPI (`test_openapi_docs.test.mjs` `130/149` + `4/4`): all PASS.
- Post-run hygiene: `mock/data.json` `0` diff; after `docker compose down -v`, `0/0/0` `rikkei*` containers/volumes/networks.

---

## 3. Final Gate 2 — Independent Review Evidence

- **Reviewer (`2f331c29`) + Challenger (`d171bccc`)**: **PASS (`0` defects remaining)** across Backend, Frontend, Docs, and E2E (`3` minor doc polish items identified by `Reviewer` resolved in `docs/dn06/*`).

---

## 4. Host `/browser` Verification (`PASS CÓ ĐIỀU KIỆN`)

Executed live against the Docker Compose stack (`http://127.0.0.1:3000`):

- **Batch 1 (`a3ef1a22`) — PASS 100%**:
  - [x] Unauthenticated `/jobs/1` renders JD cleanly with zero `/match/me` leak and zero network/console errors.
  - [x] `candidate1` sees `85%`, `4` met (`JAVA`, `SPRING_BOOT`, `SQL`, `REST_API`), and `DOCKER` missing (`Thiếu 60 điểm`), matching `docs/matching.md` Example 1.
  - [x] `candidate2` exhibits `belowMinimum` warning state and ignores `SELF`-only `COMMUNICATION` (`candidateScore = 0`).
  - [x] `staff1` on `/staff/applications/3` renders `<MatchScoreCard>` cleanly with zero RBAC errors.
  - [x] Live cache invalidation verified: `hr2` updated `JAVA` `min_score` from `60 -> 100`, immediately recomputing candidate match score from `100 -> 95` without serving stale cached scores.
- **Batch 2 (`d6c18ce2`) — PASS on `<MatchScoreCard>` & Regression Flows**:
  - [x] `<MatchScoreCard>` passed across the Light/Dark responsive viewport matrix (`0` horizontal overflow, `0` component overlap).
  - [x] `/jobs/1` passed **`8/8`** responsive checks cleanly.
  - [x] HR & STAFF regression flows passed cleanly.
  - [x] Swagger UI (`/api/docs`) rendered `/api/api-docs` with **`130` paths / `149` operations** and `/api/api-docs/public-jobs` with **`4/4`**.

---

## 5. Pre-existing issues phát hiện khi kiểm thử, chuyển NT-11

Trong quá trình kiểm thử responsive Batch 2 (`d6c18ce2`), hai lỗi bố cục phần đầu trang (header) có sẵn từ trước `DN-06` đã được ghi nhận và **được phê duyệt PASS CÓ ĐIỀU KIỆN (Option A)** sau khi kiểm tra `git diff origin/develop` xác nhận `DN-06` **không sửa bất kỳ markup/CSS header nào** trong `JobDetailPanel.tsx` và `ApplicationDetailPage.tsx` (đã chuyển vào `NT-11_BACKLOG.md`):

1. **`/candidate/jobs/:id` (`JobDetailPanel.tsx`) tại `375x900` (Light & Dark)**: thẻ `<h1>` bị co hẹp trong khi nút `"Ứng tuyển"` và `"Phân tích so với JD này"` chồng lên vùng tiêu đề.
2. **`/staff/applications/:id` & `/hr/applications/:id` (`ApplicationDetailPage.tsx`) tại `1024x900` (Light & Dark)**: thẻ `<h1>` bị bóp còn `27.6px` bề rộng và cụm stepper ở giữa bị chật.
