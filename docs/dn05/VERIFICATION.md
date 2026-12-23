# DN-05 (T02315B) — Verification Evidence

> **Status**: Final Gate 1 (`check.ps1`, `check.sh`, Backend Maven/Spotless/SpotBugs/LSP, Frontend Vitest/Build/Budgets/Contrast, Fresh Docker Compose E2E), Final Gate 2 (`Reviewer` + `Challenger`, `0` defects), and Host `/browser` Verification (`Batch 1` & `Batch 2`) **ALL PASSED 100%**.

---

## 1. Final Gate 1 — Repository CI & Build Evidence

| Gate | Command / Tool | Outcome | Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Windows Gate Runner | `.\check.ps1` | **PASS** | `26/26` active runtime gates passed (`exit 0`, duration `25m56s`). |
| POSIX Gate Runner | `./check.sh` | **PASS** | `26/26` active runtime gates passed (`exit 0`, duration `20m21s`, Git Bash without `MSYS_NO_PATHCONV`). |
| Backend Maven Suite | `.\mvnw.cmd spotless:check clean test-compile spotbugs:check test` | **PASS** | `2,011/2,011` Surefire tests passed (`Failures: 0, Errors: 0, Skipped: 0`, duration `15:37 min`); `javac` `631` main + `172` test (`0` warnings); Spotless `803` files clean; SpotBugs `BugInstance size is 0, Error size is 0`. |
| Real Java LSP | `redhat.java 1.59.0` + `vmware.vscode-spring-boot 2.5.0` | **PASS** | `42/42` `DN-05` Java files verified with `0` errors, `0` warnings, `ECLIPSE_DEBRIS_COUNT=0`. |
| Frontend Vitest (x3) | `npm run test -- --run` (3 consecutive runs) | **PASS** | `94/94` test files, `1,087/1,087` tests passed x3 (`29.44s / 30.04s / 29.80s`), `0 act()` warnings. |
| Frontend Prod Build | `npm run build` | **PASS** | Built cleanly in `384ms`. |
| CSS Gzip Budget | `dist/assets/index-*.css` (`207,789 B` raw) | **PASS** | **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`, `0 B` new CSS added). |
| Entry JS Gzip Budget | `dist/assets/index-*.js` (`310,453 B` raw) | **PASS** | **`91,604 B` Node `zlib -9`** / **`91,426 B` GNU `gzip -9`** (`<= 105,000 B`). |
| Contrast Audit | `node scripts/compute-contrast.mjs` | **PASS** | `149/149` color pairs, `0` violations (`ALL GREEN (PASS)`). |
| Docs & Config Lint | `markdownlint-cli2`, `cspell`, agent-config validators | **PASS** | `336+` markdown docs `0` errors across `./check.sh` and `.\check.ps1`; `docs/dn05/*.md` verified with `0` lint/spell errors. |
| OpenAPI Contract | `/api/api-docs` & `/api/api-docs/public-jobs` | **PASS** | `128` paths / `147` operations (`+3/+3` from `125/144`); `public-jobs` remains `4/4`. |

---

## 2. Fresh Docker Compose & E2E Evidence

- Clean stack boot (`docker compose --env-file .env.example up -d --build --wait`): `5/5` services healthy (`db`, `backend`, `frontend`, `mock-lms`, `mailpit`).
- Full E2E suite (`node e2e/run-all.mjs`): **`48/48` suites PASS**, **`468` cases**, **`4,438` assertions** (`27,019` output lines, `94.26s`).
- `DN-05` E2E suite (`e2e/tier1-features/test_dn05_company_hr.test.mjs`): `5/5` cases (`TC-T1-DN05-01..05`), `104` assertions — covers:
  - Staff company listing search (`q`), status filtering, `hrCount`/`jobCount`, and company detail view.
  - Staff creating an HR account on a company (`POST /api/v1/staff/companies/{id}/hr-accounts`).
  - Locking an HR account with reason validation (`400` blank/non-HR, `409` duplicate lock), immediate JWT revocation (`401 ACCOUNT_LOCKED`), SSO & password-reset lock preservation.
  - Unlocking the HR account (`409` when not locked) and restoring login access.
  - HR company profile update with multi-line description and candidate-facing read verification.
- OpenAPI E2E suite (`e2e/tier1-features/test_openapi_docs.test.mjs`): `6/6` cases, `237` assertions verifying `128` paths / `147` operations + `4/4` `public-jobs`.
- Post-run hygiene: `mock/data.json` diff = `0` bytes; after `docker compose down -v`, `RIKKEI_CONTAINERS=0`, `RIKKEI_VOLUMES=0`, `RIKKEI_NETWORKS=0`.

---

## 3. Final Gate 2 — Independent Review Evidence

- **Reviewer + Challenger Gate**: **PASS (`0` defects)**.
- Verified `V75__user_lock_audit_columns.sql` constraint & index alignment, backward compatibility of `GET /api/v1/staff/companies` for `UT-04`/`DN-01`, immediate JWT revocation on `LOCKED` accounts across `JwtAuthFilter` and `AuthService`, anti-enumeration/RBAC isolation, zero N+1 queries on company counts, saved-only candidate preview semantics, and `.rj-dialog` focus restoration.

---

## 4. Host `/browser` Verification (`HOST-VERIFIED PASS 100%`)

Executed live against the Docker Compose stack (`visited_origins: http://127.0.0.1:3000`, `blocked_origins: none`, `0` `console.error`, `0` `pageerror`, `0` HTTP `429`, `0` HTTP `>= 500`):

- **Batch 1 (`01cc726e-7197-4461-9964-36239e4af0de`) — PASS 100%**:
  - [x] Unauthenticated redirects (`/hr/company`, `/staff/companies`, `/staff/companies/2` -> `/login`) and RBAC block (`candidate1` -> `/candidate`).
  - [x] `hr2` `/hr/company`: Direction A (`173` `.rj-*` classes, `0` emoji, full Vietnamese diacritics), multi-line description save (`PUT /api/v1/companies/me -> 200`), corrupt PNG rejection (`400`), valid PNG upload (`POST /api/v1/companies/me/logo -> 200`, `data-logo-state="ready"`), `"Xem trước như ứng viên thấy"` matches saved data + logo and persists across reload.
  - [x] `staff1` `/staff/companies` & `/staff/companies/2`: sidebar `"Doanh nghiệp"` unlocked and active on both routes, search by name (`"Đông Dương"`) & tax code (`"0109283746"`), `ACTIVE`/`LOCKED` filtering, temporary HR provisioning (`POST .../hr-accounts -> 201`, invite delivered to Mailpit `:8025`).
  - [x] Lock / unlock lifecycle & immediate JWT revocation: `"Khóa tài khoản"` modal `Escape` restores focus to trigger button, blank reason blocked, lock `hr2` (`200`) -> Tab 1 holding existing JWT immediately receives `401 ACCOUNT_LOCKED`, re-login blocked (`401` `"Tài khoản đã bị khóa bởi quản trị viên."`), unlock (`200`) -> `hr2` re-login `200` PASS.

- **Batch 2 (`05719558-3770-4a47-a218-48c19c66f079`) — PASS 100%** (`0` HTTP `>= 400`):
  - [x] `16/16` responsive viewport matrix (`320..1920` + `640x450`, Light & Dark) across all 3 screens (`/hr/company`, `/staff/companies`, `/staff/companies/2`): **`0/48` horizontal overflow**, **`0/48` element overlaps**; scroll, right-click, `Tab`, and `Shift+Tab` PASS.
  - [x] `8/8` mobile modals (`"Khóa tài khoản"` & `"Thêm tài khoản HR"` at `320` & `375`, Light & Dark): `withinVp=true`, `0` overflow, `0` button overlaps, `Escape` restores focus cleanly (not `BODY`).
  - [x] Regression check: `UT-04` (`/staff/board` loads 2 companies via `GET /api/v1/staff/companies -> 200`), `/staff/internship-placements`, `/hr/jobs`, and `/hr/board` all show `0` overlaps and `0` errors.
  - [x] Swagger UI (`/api/docs`) displays all 4 `DN-05` endpoints; `/api/api-docs` = **`128` paths / `147` ops** and `/api/api-docs/public-jobs` = **`4/4`**.
