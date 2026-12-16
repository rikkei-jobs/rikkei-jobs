# Phase 0 Acknowledgement — TT-02 (`T023A49`)

## Files Read

- `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`
- `.claude/rules/01-project-context.md` through `16-backend-integrations.md`
- `.claude/skills/using-rikkei-skills/SKILL.md`
- `.claude/skills/docs-bilingual-update/SKILL.md`
- `.claude/skills/verification-before-completion/SKILL.md`
- `<appDataDir>/brain/78f066ff-a6a7-442b-bf5b-339bf74900c5/scratch/lms_specs/TT-02_T023A49.md`
- `<appDataDir>/brain/843b7da9-f9de-4dba-b1c2-033627add7f6/scratch/.agents/teamwork/orchestrator/SPEC.md`
- `docs/ut04/PHASE0_ACK.md`, `docs/ut04/README.md`, `docs/ut04/VERIFICATION.md`, `docs/ut04/ROUND_REPORT.md`, `docs/ut04/PR_DESCRIPTION.md`

## Concrete Constraints & Verification Plan

### Rules (`01..16`)

- Rule 01 (`01-project-context`): Maintain Modular Monolith domain boundaries (`internship`, `company`, `recruitment`, `identity`, `common`), Java 25, Spring Boot 4.2.0, PostgreSQL 18.6.
- Rule 02 (`02-git-and-delivery`): Keep Git strictly READ-ONLY (never run mutating commit/add/push/reset commands); leave all changes uncommitted on `feature/t023a49-thuc-tap-ioc`.
- Rule 03 (`03-safety-and-secrets`): Zero passwords, tokens, secrets, personal paths, or emojis in any documentation or configuration file. Edit only owned scopes (`docs/**`, `agent-config/**`, `cspell.json`, and synced `.claude/**` / `.gemini/**` via `scripts/sync-agent-config.mjs`).
- Rule 04 (`04-honest-verification`): Report only verified results; mark Final Gate 1 (`check.ps1`, `check.sh`, Docker E2E `44/44`), Final Gate 2 (`Reviewer`, `Challenger`), and Host `/browser` as `PENDING` until those gates execute.
- Rule 05/06/07/13/14/16: Document `V69`/`V70` (`28` prod / `52` dev), Rule 14 cross-module contracts (`JobQueryService`, `RecruitmentPublicService`, `IdentityPublicService`), `Propagation.NOT_SUPPORTED` external PM call safety (`InternshipPlacementTxService`), `O(1)` queries (`<= 5` demands / `<= 6` interns), `4` RBAC endpoints (`115` paths / `133` ops + `4/4` `public-jobs`), and `1,939` backend tests across `160` classes.
- Rule 08/09/10: Document Direction A UI (`internshipPlacement.css` removed, 100% shared `.rj-*` primitives, `38` protected routes, CSS `31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`), `86` frontend test files / `1,043` tests x3 `0 act()`, `149/149` contrast pairs, while keeping E2E baseline at `43` until `M3-E2E` finalizes `44/44`.
- Rule 11/12: Synchronize bilingual English and Vietnamese sections across `docs/tt02/*`, `docs/01-architecture-overview.md`, `docs/conventions.md`, `docs/nt02/permission-matrix.md`, `docs/erd/README.md`, and `agent-config/rules/{05-backend-java,06-database-flyway,10-testing-strategy}.md`; pass `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, and `cspell`.

### Re-read Log

- Re-read: Rules `01`, `02`, `03`, `04`, `05`, `06`, `07`, `08`, `09`, `10`, `11`, `12`, `13`, `14`, `16` and skills `using-rikkei-skills`, `docs-bilingual-update`, `verification-before-completion` before Change Group `M3-Docs` (authoring `docs/tt02/{PHASE0_ACK,README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md`, updating `docs/01-architecture-overview.md`, `docs/conventions.md`, `docs/nt02/permission-matrix.md`, `docs/erd/README.md`, `agent-config/rules/{05-backend-java,06-database-flyway,10-testing-strategy}.md`, running `sync-agent-config.mjs`, updating `cspell.json` if needed, and verifying all doc/config/lint/cspell gates).
- Re-read: Rules `01`, `02`, `03`, `04`, `08`, `09`, `10`, `11`, `12` and skills `using-rikkei-skills`, `docs-bilingual-update`, `verification-before-completion`, `handoff-to-team-lead` before Change Group `M3-Docs-BrowserPass` (updating `agent-config/rules/10-testing-strategy.md` + mirrors to `1,047` FE tests across `86` files and `44` E2E suites / `443` cases / `4,016` assertions including `e2e/tier1-features/test_internship_placements.test.mjs`, replacing all `PENDING` markers across `docs/tt02/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md` with Final Gate 1 `5bc27a31`, Final Gate 2 `2e275196`/`389f4d78`, and Host `/browser` `ed0811e0`/`d836d0b1` `PASS` evidence, and running all 6 doc/config/lint/cspell/git-diff gates).
