# Round DG-04 (T023B5F) — Phase 0 Acknowledgment

## 1. Starting Git State and Baseline SHA-256 Inventory

### 1.1 Starting Git State (`D:\GitHub\Rikkei\rikkei-jobs`)

- `git branch --show-current`: `feature/t023b5f-mentor-assessment`
- `HEAD`: `fdc918f2c178c98bd8ae15082fe76cb73c3fda50`
- `origin/develop`: `17b1ae8704d3e0a2cb36053d533c8616b326d5c8`
- `git status --porcelain -uall`: empty (clean working tree before any edits)

### 1.2 Baseline SHA-256 Inventory (40 Branch-Modified Files + Planned Target Files)

| File | Current Working Tree SHA-256 | Current `git hash-object` | `origin/develop` Blob |
|---|---|---|---|
| `backend/pom.xml` | `04fbbd35e77eba5428e938f8a860b869cc4d9e2f971d8a75b870dea44b5e753c` | `adb0d130737e15c4fea0e93e3a7e44cc9b6ae29c` | `cf6f9050ed0367f5aadbfc7ec1a0fc905461731f` |
| `backend/src/main/java/com/rikkei/jobs/assessment/controller/EvaluationController.java` | `248875942e4293d5efa0fb3ef764ecc0bafed42d20cdfceef15447cde570c7e5` | `e289f36048e96eb749b583558379166d77b753dc` | `fe03ab0607ac15b3dd05fe0b34f331a44a8a1f67` |
| `backend/src/main/java/com/rikkei/jobs/assessment/controller/MentorEvaluationController.java` | `eec1ff26e68888639d13aa32b201d914648f6f151ef0edb8280b619504a892eb` | `4bab66e05d06d046e3680e4d072fcb00e479f3b1` | `NEW_ON_BRANCH` |
| `backend/src/main/java/com/rikkei/jobs/assessment/dto/request/CreateEvaluationRequest.java` | `aa5b8b75ed21188e9aecfdee5bd0944247396635f72709e727e90779e07b363a` | `52f510b8c9af0801d179cb9352f958ac4244b0c2` | `c5d08ad82be42bcc7391baca12b086735e575484` |
| `backend/src/main/java/com/rikkei/jobs/assessment/dto/response/EvaluationResponse.java` | `5d29abc5552f262ad693e99827666dc192d0adb24ce012f1671e1cc0dbf46345` | `5923eb74378d962eacf0376ed78023e0ef4c6a5f` | `968f195f15aa2d3c53e0ed257defde9a8116ed87` |
| `backend/src/main/java/com/rikkei/jobs/assessment/dto/response/MentorEvaluationTaskResponse.java` | `5db46913c238842b05f7967f4e78090d992780bf56da37cf8c2a99d955853e30` | `f17734f485a70facb244b720c591c89ec0145df0` | `NEW_ON_BRANCH` |
| `backend/src/main/java/com/rikkei/jobs/assessment/dto/response/MentorEvaluationTaskStatus.java` | `e6e71e9d550d6dbe679e2a60b82b02a9a37e2817751116a8139f245a6b4f233e` | `6e61155ea9aace4cac72b5d5cdfda09bbf61a388` | `NEW_ON_BRANCH` |
| `backend/src/main/java/com/rikkei/jobs/assessment/dto/response/MentorEvaluationTasksResponse.java` | `b4f9e9df164c6b9b6584037a9e90b71259ae097f9f3889cc545affc2405eda68` | `f612bced3d7d51f1beec039735b2ad3876fa94c9` | `NEW_ON_BRANCH` |
| `backend/src/main/java/com/rikkei/jobs/assessment/model/Evaluation.java` | `88d9a805c569fa4e597b1ad3c70cbff7d311a6159599f8a27e1e26586050b330` | `771c43327c5c34da4c6c2e18cc54d25f8588e0d1` | `fdfb1684ed03a6daa9072d698d3c665d0527451d` |
| `backend/src/main/java/com/rikkei/jobs/assessment/repository/EvaluationRepository.java` | `20797505f0e483e01cb18c55b23b724be86991657972338a89da39b9435e509d` | `b599eace87f800d1893a64297635b59d40f0a7fc` | `169294459bc7149903ac6307548fd98f62ef9121` |
| `backend/src/main/java/com/rikkei/jobs/assessment/service/EvaluationService.java` | `d3554788b22bb8ddb4086db6345deb87c4574aad918724ffa53cec0790b92cfe` | `2693072991dbecc9f8511f8333f1e2b3c5d6a3e3` | `aa46b1899095160366224228d549576984757282` |
| `backend/src/main/java/com/rikkei/jobs/assessment/service/MentorEvaluationService.java` | `0bef6c4a182acb5cfa43c3358b55fbba2a2c0b98b5525aaf4120a24f679e2e12` | `d17f40d64b163adc9bc1a4b49126b327161e4073` | `NEW_ON_BRANCH` |
| `backend/src/main/java/com/rikkei/jobs/assessment/service/impl/EvaluationServiceImpl.java` | `6305772f3b760daf4cd4ef6c8a353756335a7e121610db88e037a6f3d3f9f95f` | `f052d593cf70a7ba0fd9c10a549fe3b8407b9c81` | `b318bcea97b428d578043a38c0b2794d22f26a25` |
| `backend/src/main/java/com/rikkei/jobs/assessment/service/impl/MentorEvaluationServiceImpl.java` | `32931b30ef2080fc0a147a7de263d54511a24ec56a6a135685e44217f534b727` | `058c8c34f1ee03eabfea80b0d5d0f5f3f102913f` | `NEW_ON_BRANCH` |
| `backend/src/main/java/com/rikkei/jobs/common/security/RoutePolicyRegistry.java` | `6593cfd5abcd6ba60427f4df969f1a47b24e58b835f388abb587c4cadebb261d` | `58bffbed22aeffcc3b72871fa789fc5bb2e29cc0` | `fd994d4a93b8d03a4c04977bacf16a3dfbde8b56` |
| `backend/src/main/java/com/rikkei/jobs/internship/repository/InternshipRepository.java` | `8f4d52b571194775f50cf2acb827c837167ef9c1a151890f7e1f5446834a299f` | `c0bdf94f634b17aa498598942fbced5bfd091a6f` | `660b1ddd63be5aa07b6aa4d830e3f56379550eb5` |
| `backend/src/main/java/com/rikkei/jobs/recruitment/repository/InterviewRoundRepository.java` | `a13fbbd3895bea3f23f70bda9bae735c37ad792bc202e57beb9b3657c111c4b8` | `c66b75f5265cca80543de91e916bd45075f8b801` | `6e91d66566d4dd49f6901e54a5749ee1e84883ae` |
| `backend/src/main/resources/application.yml` | `a65150c17cb9574e4da3d6ef0bb87b0070b0eb913545e6161d98a26bfbbe4de2` | `d16783871e37453b38ae5740ac3d7d885436d894` | `d50daa8bf4d8936566e67039361d5a94659dcc21` |
| `backend/src/main/resources/db/migration-dev/V24__dev_interview_rounds_seed.sql` | `31d37825a322dfd601fa896159126ac3e1514ee14e64c6d04bce0922ca65746c` | `c342ec990eb2eaac739b0509b0a6a20f7f52b349` | `1454a70a68523f7c4ec744113af5b0b7c7d9c2a1` |
| `backend/src/main/resources/db/migration-dev/V8__dev_evaluation_seed.sql` | `424709a4f36c2c74f90c267b62e5788d89a76bd80ab49d4ba3acddd4223ba082` | `cb6025c51cd71b4c84485b74088bb3f4bcc68a84` | `b3edd1fc2202e4d9e74a42f1800b05bddd59c04e` |
| `backend/src/main/resources/db/migration/V7__evaluation.sql` | `caad57bc39bacc9125154f584d4f84b83939683910cec85aafa17b4148cc208d` | `9ac2f5334024205c73d6c68ad87140bbcd13bd62` | `d6a0e1cb14edee118439c3fb1d397cafd8f283ed` |
| `backend/src/test/java/com/rikkei/jobs/ai/AiGovernanceIntegrationTest.java` | `30bb0924ced49f88747ce33d2a1b745b8b0830a14f6af359dee60463fff58e0d` | `47f55260c3fc19db02840ebacf7eaa78744fc860` | `921d9f0306aca76e5ebca741db6b3c17787096eb` |
| `cspell.json` | `c0a89a34cc2c61e35a90079e900029aaac3ab73fedb0d32a068be1c44f7ff57a` | `ebc884e67faaac458d2c7499f13617b1dcfd33ac` | `539cf173b1664702299ee7600550c2a86956ea20` |
| `e2e/tier1-features/test_openapi_docs.test.mjs` | `33268e4501fd11a03e28484adcf2e3c93f0cae183318046c08166fa9916f821a` | `ebcf1b2df970ce3a4797c6cc5602ebff3464b35c` | `5095dd16ed1adc3ad0e966bc26d2e9446af270ca` |
| `frontend/src/App.tsx` | `9f463e07c296fafa9e48470cb6ab781744c8b9349d7253319e5b32c89a7dbb70` | `2fb8d736b29d43c18fae121b3fcdf3415a99be47` | `713f944bde273760ca12cdef0b1ef8a7c0bdda3f` |
| `frontend/src/features/assessment/api/evaluationTemplates.ts` | `f55ad65526d5a7d1bbf89e33ca3610a64bfa4829a9cb5e3c73b10cfc9c03a531` | `cc43079d7aa95bf007c76e0a4b2e04b3db068713` | `f3d8e850874d0a6f5add4c4b117f1dd3926501de` |
| `frontend/src/features/assessment/api/mentorEvaluationsApi.ts` | `673e665b2d51abd6ee61cf94839f8b6e19b274e22ec9890fc3e8c307b8dedb31` | `dff128dfa47b9c47742f4f598e2eee4984aafc20` | `NEW_ON_BRANCH` |
| `frontend/src/features/assessment/components/MentorEvaluationRow.tsx` | `5c08aa7bcc0aaa0aebc655d11d800cf22e4db9e6ec64bf3f081a340d8a2db7d0` | `3a770ec0843fd73715c6daf615b7b37fbc748821` | `NEW_ON_BRANCH` |
| `frontend/src/features/assessment/components/MentorEvaluationTabs.tsx` | `8600d80fe7b22cd1bd3b7832a0af2280bbbbdbb2bd110f2cb7d71b60a02e46e7` | `e735d2e6ed2812d157321526a981a6258df2ae63` | `NEW_ON_BRANCH` |
| `frontend/src/features/assessment/components/MentorEvaluationWorkspace.tsx` | `1ad4afee412f1f5643a303ac093e00d995d8675189b3d3488c52fa3f5018c955` | `4b9ea8a94612c54a9b85f2b842ab53da71e9e8c8` | `NEW_ON_BRANCH` |
| `frontend/src/features/assessment/components/MentorEvaluations.tsx` | `f7caebcc4c49341824888e8faa590a7480d8a8df92cb7b9b4fb20e0991414f0c` | `04c94d7214ce2d782e3918313d7bb6b91eedb3b9` | `NEW_ON_BRANCH` |
| `frontend/src/features/assessment/pages/MentorEvaluationsPage.tsx` | `717a9ae2de368165b3feea0adf4004bb4890f537644546d7b9710a40461bf0e9` | `4d69abc58a89dc8c04dc54168ba61fa0d0cd6328` | `NEW_ON_BRANCH` |
| `frontend/src/features/assessment/styles/mentorEvaluations.css` | `8e1aa6f96513494ec611bab2ede5b32ad0d4523f65e54f1ce89f8cbcda79a1d8` | `0423553869ffd10f762e4d16c5d4b7fa17d9944b` | `NEW_ON_BRANCH` |
| `frontend/src/features/assessment/types.ts` | `48817c818b600faa20121afeab7771115c98ba8348323246717ddc06c81ebd21` | `636ee992ce0d6abf2ee1d8145e1662c9015f3a40` | `NEW_ON_BRANCH` |
| `frontend/src/features/identity/__tests__/RoleHomes.test.tsx` | `8f29ec94d12278ae9d0f4ea4e6d22f955e24aef42a022e39ac7cb4bf4cd8f12d` | `c430d20ac09f277d077f79fcc471a78b39a373c5` | `a32ec1e1dc2aad79d2f11443233c30ce60297871` |
| `frontend/src/features/identity/__tests__/SharedAppLayout.test.tsx` | `984d152e07e94352457e405b4cad5151077052fb8bfa7a93ce51177df3cf2755` | `162becec7985815f91067d2e353c052b87c2d497` | `9ce520d16177c8972e8984e6fbb21ed76b73ed0b` |
| `frontend/src/features/identity/__tests__/roleUtils.test.ts` | `887d6c3a4a7d1b4cbf3997784b5343f7e66dea45cd4087e9a79cb299844e9b77` | `5d78750f5cdcfb19e411374264f17b50ad0878d3` | `350782d6f3b36e71db2f0a7684dc2923862734d0` |
| `frontend/src/features/identity/config/roleMenuConfig.ts` | `644c11a2e3b5f3fd488f0cea2a95b36433f1aa1e7092fed4cec5b1d9fce2fcba` | `63a546ed12ff359a9d16c21ea866d7ccbb1aff2c` | `c68783d3d2dd899a787194a4f02755f0e6ea027a` |
| `frontend/src/features/identity/config/routePolicies.ts` | `e10afbe5c24f0580dcfbc77822c3de32d0a8249de02322832f229510e1c21fd7` | `9d24e26e4be8ff484256bc6455380af4b8e7d9f3` | `14968b3a7621f286707b18dbd7b2fd0c7f9e79f0` |
| `frontend/src/features/identity/pages/role-homes/MentorHomePage.tsx` | `1a78d05a5065c953d67d32d4ff5b458057691cb667f3fc04337e349a01a26914` | `bd904cd87c9aafd4dbf9f95494bbd688f2322d37` | `9766c9550debd5ee0563d28da909f66fae2b731b` |
| `README.md` | `7de82abc486c715054f9b7d6372250000f08ff10a37489bc9279b567cc4b160c` | `691e70fdcd2989c0bc9130509b5caf9b7d4b86c5` | `691e70fdcd2989c0bc9130509b5caf9b7d4b86c5` |
| `.gitignore` | `92ebc7dfd04f5fb6dcb9ff6e1f60ad1f323834ea90914cfcd8001f37de769631` | `1f95da9d1738d4d641d8ade2a3d18ae9353f4333` | `1f95da9d1738d4d641d8ade2a3d18ae9353f4333` |
| `e2e/run-all.mjs` | `9a077b769fe32f5cc7fbee2b98de136f328d2c1b856448e32b16d60c18cc3c25` | `ae1623535e8fef379bf358621e50a697bd18e420` | `ae1623535e8fef379bf358621e50a697bd18e420` |
| `docs/01-architecture-overview.md` | `0b08fcf82a659aa2b311afaa3765bfe58e80b995e0b3f5b67a1a8aed980f9849` | `bb20327c78d59c54b0ffdc0a31f2b46f9783d593` | `bb20327c78d59c54b0ffdc0a31f2b46f9783d593` |
| `docs/conventions.md` | `d0bf6b05a1079d544113410e6204394f958a7f197acca5a2925f631932a54761` | `5d20955a5a581b12ef52b6fd8b116d6980752746` | `5d20955a5a581b12ef52b6fd8b116d6980752746` |
| `docs/erd/README.md` | `e7432fd79d48c3889bbdefcb3135025dbdc533656ffa7d897ea4dc666f464e2a` | `e0276d16b10c0ed485214947820f58d36f489623` | `e0276d16b10c0ed485214947820f58d36f489623` |
| `agent-config/rules/10-testing-strategy.md` | `7b58ac2ccf121fc0147e6a324848fa233752e819cc4dcd0bba35305da14f23d4` | `8cd0a305ae816a52729e6d85034fbb0fff27bdf2` | `8cd0a305ae816a52729e6d85034fbb0fff27bdf2` |

---

## 2. Files Read Before Any Edit

- Entrypoints: `CLAUDE.md`, `GEMINI.md`, `AGENTS.md`
- Base and round prompts: `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt`, `D:\GitHub\Rikkei\.agents\PROMPT_DG04_EN.txt`
- All 16 rules in `.claude/rules/`:
  - `01-project-context.md` through `16-backend-integrations.md`
- Applicable skills in `.claude/skills/<skill-name>/SKILL.md` (canonical `agent-config/skills/`):
  - `using-rikkei-skills`, `test-driven-development`, `systematic-debugging`, `brainstorming-before-building`, `writing-implementation-plans`, `executing-plans`, `dispatching-parallel-agents`, `backend-module-feature`, `backend-module-boundaries`, `backend-persistence-performance`, `flyway-migration-authoring`, `spring-security-rbac-endpoint`, `api-contract-and-errors`, `security-review-checklist`, `frontend-feature-slice`, `frontend-visual-design`, `frontend-motion-design`, `frontend-iconography`, `frontend-accessibility-audit`, `frontend-taste-anti-slop`, `ci-local-and-debug`, `docs-bilingual-update`, `requesting-code-review`, `receiving-code-review`, `verification-before-completion`, `handoff-to-team-lead`, `module-domain-knowledge`
- Non-applicable skills (2 of 29):
  - `external-system-integration-and-mock` (DG-04 uses local DB & internal module services only; does not alter `ExternalApiClient` or `mock/server.js`)
  - `writing-skills` (DG-04 does not author or edit any `SKILL.md` under `agent-config/skills/`)

---

## 3. Rules Compliance Matrix (Rules 01 to 16)

| Rule | Concrete Constraint for DG-04 (T023B5F) | Verification / Proof Method |
|---|---|---|
| `01-project-context` | Keep 7 business domains + `identity` + `common`, 5 roles, 20 standardized skill codes (`0-100`), pinned stack versions in `docs/03-version-table.md`, task prefix `T023B5F:`. | `node scripts/check-version-drift.mjs` exit 0; `git diff origin/develop -- backend/pom.xml frontend/package*.json` empty. |
| `02-git-and-delivery` | Git is strictly READ-ONLY (no commit, push, stage, reset, stash, switch, checkout, worktree, restore); stay on `feature/t023b5f-mentor-assessment` (HEAD `fdc918f`); leave all changes uncommitted; propose English commits with prefix `T023B5F:`. | `git branch --show-current`, `git rev-parse HEAD`, `git status --porcelain -uall` (0 staged). |
| `03-safety-and-secrets` | Write only inside `D:\GitHub\Rikkei\rikkei-jobs`; never touch `.env`, `*.pem`, `first-key.pem`, `Tai lieu du an`, `.agents`, `.vscode`, `docs/nt05/pr-screenshots/`, `.github/`, `check.sh`, `check.ps1`, `docker-compose.yml`, `mock/server.js`, `mock/data.json`; no personal paths or PII in logs/docs; clean Docker & OS temp artifacts. | Secret scan & machine-path gates PASS; `docker compose down -v` leaves 0 `rikkei` containers/volumes. |
| `04-honest-verification` | PASS only for checks actually run with raw output & exit code 0; reproduce RED->GREEN for K1, K8, K10, K11, K12, K18, K19, K20, K21; injectable `java.time.Clock`; clean Maven build after file changes; mark unverified items `NOT VERIFIED`. | Raw outputs in handoff & PR docs; `./mvnw clean test` and 26/26 local gates PASS. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror -Xlint:-processing`), immutable `record` DTOs, zero JPA `@Entity` in controllers, `ErrorResponse(code, message)` via `GlobalExceptionHandler`, Spotless AOSP, SpotBugs clean with zero new suppressions, restore `backend/pom.xml` (remove Lombok). | `git hash-object backend/pom.xml` == `origin/develop`; `./mvnw clean test-compile spotless:check spotbugs:check test` exit 0. |
| `06-database-flyway` | Restore `V7`, `V8`, `V24` byte-identical to `origin/develop`; create new `V25__dg04_mentor_evaluation.sql` (odd prod DDL: `batch_id VARCHAR(255)`, `idx_evaluations_mentor_id_status`) and `V26__dev_dg04_seed.sql` (even dev DML UPDATE-only per Team Lead decision); never delete/merge rows; SQLFluff pass. | `git hash-object` match for `V7`/`V8`/`V24`; SQLFluff exit 0; Testcontainers V24->V26 upgrade test + live Docker volume upgrade (`develop` -> branch) PASS. |
| `07-security-rbac` | Keep `RoutePolicyRegistry` deny-by-default & `@PreAuthorize("hasRole('MENTOR')")`; resolve caller via `@AuthenticationPrincipal UserPrincipal`; enforce server-side assignment check (`400` missing/contradictory vs `404` unassigned/missing anti-IDOR); MENTOR-only `/api/v1/mentor` candidate summary without PII; keep `/profiles/{id}/skills` policy unchanged. | `RoutePolicyRegistryTest`, `RbacEndpointPolicyCoverageIntegrationTest`, `RbacPermissionMatrixIntegrationTest`, K8/K14 integration & E2E RBAC matrix PASS. |
| `08-frontend-engineering` | React 19.3.1 + TS 6.0.3 strict (no `any`, no `@ts-ignore`, `readonly` props/API types); all HTTP via `httpClient.ts`; memory-only tokens; dedicated route under `/mentor/evaluations` (BrowserRouter, no router migration); Prettier formatted; WCAG 2.2 AA semantics. | `npm run lint`, `typecheck`, `build`, `prettier --check`, and 20 consecutive Vitest runs (0 failures, 0 `act()` warnings) PASS. |
| `09-frontend-design-bar` | Zero emoji; `<Icon name=... />` (24px, 2px stroke); `--rj-*` design tokens only (remove `color-scheme: light` and raw `rgba()` from `mentorEvaluations.css`); separate badge vs panel styles; responsive 375/768/1024/1440 px; light & dark parity; portal modal with focus trap & scroll lock; Anti-AI rubric >= 11/12. | `node scripts/compute-contrast.mjs` PASS; CSS audit; live `/browser` verification + visual screenshot inspection in `docs/dg04/pr-screenshots/`. |
| `10-testing-strategy` | TDD Red->Green; hermetic Testcontainers `postgres:18.6-alpine`; zero `Thread.sleep`/`fixed setTimeout`/retry; cover backend K8-K16, frontend fake-timer autosave/lost-update/leave-guard/0-score/modal, and E2E DG-04 suite within +1 password / +3 SSO sign-in budget; update Rule 10 baseline in `agent-config/` and sync. | `./mvnw test`, 20x Vitest, `node e2e/run-all.mjs` (at `:00` with sign-in counter preload), `sync-agent-config.mjs --check` PASS. |
| `11-docs-and-bilingual` | Vietnamese reports with full diacritics; English code/comments/commits; `docs/dg04/README.md`, `docs/dg04/PR_DESCRIPTION.md`, README/architecture/ERD updates as needed; restore `cspell.json` and add only proven words; Markdownlint & CSpell 0 errors. | `markdownlint-cli2`, `cspell`, `node scripts/check-version-drift.mjs` exit 0. |
| `12-ci-and-quality-gates` | Do not edit `.github/`, `check.sh`, `check.ps1`; keep 26 active / 29 total gates identical; never run `scripts/run-ci-in-docker.*`. | `node scripts/check-gate-sync.mjs`, `./check.sh`, and `.\check.ps1` all 26/26 PASS. |
| `13-backend-data-access-performance` | Restore `application.yml` (port 5433, `open-in-view: false`, `ddl-auto: none`); restore `@EntityGraph` on `InternshipRepository.findAllByUserIdOrderBySyncedAtDesc`; `@Transactional(readOnly = true)` for reads; no N+1 (prove via statement count test); `pg_advisory_xact_lock` on create (`409` under 10 parallel requests); `PESSIMISTIC_WRITE` + `@Version` on update/submit (`409` on submit race). | Statement count test, K10 10-thread concurrency test (1x201, 9x409), K11 40+ iteration PUT-vs-submit concurrency test PASS. |
| `14-backend-module-boundaries` | Remove `identity`, `internship`, `recruitment` repository/entity imports from `MentorEvaluationServiceImpl`; communicate via `IdentityPublicService`, `CandidatePublicService`, and new public service interfaces returning immutable records in `internship` and `recruitment`; zero cross-module SQL joins or FKs. | Import audit on `com.rikkei.jobs.assessment` (0 cross-module entity/repo imports); clean compile & tests PASS. |
| `15-backend-observability-ops` | Parameterized SLF4J only; never log PII (`email`, `phone`, tokens) or return unnecessary PII in candidate summary; keep `application.yml` port `5433` and minimal Actuator (`health,info`, `show-details: never`). | `git hash-object application.yml` == `origin/develop`; `ActuatorHealthTest` & `HealthCheckIntegrationTest` PASS. |
| `16-backend-integrations` | Do not redeclare `@SecurityScheme(name = "bearerAuth")`; annotate new endpoints accurately (`@Tag`, `@Operation`, `@ApiResponse` with only real error codes — remove phantom `INVALID_CONTEXT` / `BATCH_ID_NOT_ALLOWED`); no new dependencies. | `OpenApiCoverageIntegrationTest` & restored/updated `e2e/tier1-features/test_openapi_docs.test.mjs` PASS. |

---

## 4. Applicable Skills Matrix (27 Applicable, 2 Non-Applicable)

| # | Skill | Why It Applies | Concrete Constraint & Proof Method |
|---|---|---|---|
| 1 | `using-rikkei-skills` | Mandatory bootstrap & precedence governor (R1). | Rules 01-16 supersede skills; `PHASE0_ACK.md` created before edits + `Re-read:` log before each change group. |
| 2 | `test-driven-development` | Reproduce K1, K8, K10, K11, K12, K18-K21 RED before fixing. | Failing tests observed first, minimal fixes applied, all suites green with zero `Thread.sleep`. |
| 3 | `systematic-debugging` | Diagnose root causes of K1-K29 without suppression or guesswork. | SpotBugs K6, concurrency races K10/K11, IDOR K8, autosave timer K18, lost update K19 localized and proved RED->GREEN. |
| 4 | `brainstorming-before-building` | Align contracts for D1-D5 and Team Lead K17 decision. | No invented rules; adhere strictly to D1-D5 and binding Team Lead K17 decision. |
| 5 | `writing-implementation-plans` | Sequence restore, migrations, backend, frontend, E2E, and verification cleanly. | Independent verifiable steps; OS-temp clean up; zero git mutations. |
| 6 | `executing-plans` | Execute phases sequentially without skipping failing gates. | Update `progress.md` heartbeats; verify gates per phase. |
| 7 | `dispatching-parallel-agents` | Coordinate workers cleanly with disjoint write ownership. | Keep teamwork state in Antigravity scratch folder; zero `.agents/teamwork/` inside repo. |
| 8 | `flyway-migration-authoring` | K1, K12, K17: restore `V7`, `V8`, `V24`; author `V25` & `V26`. | Odd prod / even dev; SQLFluff exit 0; Testcontainers V24->V26 upgrade & live Docker volume upgrade PASS. |
| 9 | `backend-module-boundaries` | K7, K14: decouple `assessment` from `identity`, `internship`, `recruitment`. | Public service interfaces + immutable records only; zero cross-module entity/repo imports. |
| 10 | `backend-module-feature` | K8-K16: validation, round/deadline fields, candidate summary, inactive template support. | `-Xlint:all -Werror`, Spotless, SpotBugs, unit & integration tests PASS. |
| 11 | `backend-persistence-performance` | K1, K10, K11, K15: locking, index, query count, `@EntityGraph`, `readOnly`. | Statement count test + K10/K11 concurrency tests PASS. |
| 12 | `spring-security-rbac-endpoint` | K8, K14, K15: `@AuthenticationPrincipal`, `RoutePolicyRegistry`, anti-IDOR `404`. | `RoutePolicyRegistryTest`, `RbacPermissionMatrixIntegrationTest`, K8/K14 security tests PASS. |
| 13 | `api-contract-and-errors` | K9, K13, K14, K16, K30: `400 VALIDATION_ERROR` vs `404` vs `409`, OpenAPI accuracy. | `OpenApiCoverageIntegrationTest` & `test_openapi_docs.test.mjs` PASS. |
| 14 | `security-review-checklist` | K8, K14, K15: anti-IDOR, no unnecessary PII in candidate summary, secret hygiene. | Security tests + DTO PII audit + secret scan gate PASS. |
| 15 | `module-domain-knowledge` | K8, K12-K14, K16, K17: `INTERNSHIP` vs `INTERVIEW`, 3 statuses, 0-100 scoring, evidence integrity. | Domain behaviors & DG-01/TT-01/UT-02 invariants preserved. |
| 16 | `frontend-feature-slice` | K18-K29: `features/assessment/`, `/mentor/evaluations` route, strict TS, Vitest. | `lint`, `typecheck`, `build`, `prettier --check`, 20x Vitest PASS. |
| 17 | `frontend-visual-design` | K22-K26: `--rj-*` tokens only, remove `color-scheme: light` & raw `rgba()`, responsive 4 widths, dark mode. | `compute-contrast.mjs` PASS; CSS audit; `/browser` visual check PASS. |
| 18 | `frontend-motion-design` | K22: modal/workspace transitions within budget + `prefers-reduced-motion`. | Compositor-only CSS & reduced-motion media rule verified. |
| 19 | `frontend-iconography` | K27: replace `"×"` with `<Icon name=... />` (24px, stroke 2px), zero emoji. | DOM/JSX audit & Vitest assertions PASS. |
| 20 | `frontend-accessibility-audit` | K21, K22, K27: `0` vs unscored, criterion-named sliders, tabpanel/arrow keys, portal modal focus trap & scroll lock. | Vitest a11y/keyboard tests & live `/browser` keyboard walkthrough PASS. |
| 21 | `frontend-taste-anti-slop` | K23, K26, K28: authentic Vietnamese copy, replace "Sắp ra mắt" on `MentorHomePage`, clean panel styling. | Copy & screenshot audit at 375/768/1024/1440 px PASS. |
| 22 | `ci-local-and-debug` | K4-K6, K29, K30: 26/26 local gates, clean Maven build, Docker live stack. | `./check.sh` & `.\check.ps1` 26/26 PASS. |
| 23 | `verification-before-completion` | Section 5 raw evidence discipline across every gate, test, and browser check. | Raw stdout/exit codes + screenshots for all claims; `NOT VERIFIED` for anything unverified. |
| 24 | `docs-bilingual-update` | K30: `docs/dg04/README.md`, `PR_DESCRIPTION.md`, baselines in README & Rule 10 + sync. | `markdownlint-cli2`, `cspell`, `check-version-drift.mjs`, `sync-agent-config.mjs --check` PASS. |
| 25 | `requesting-code-review` | K5, K30: clean minimal diff, populated PR template in `docs/dg04/PR_DESCRIPTION.md`. | `git diff --stat` clean; PR description complete with A1-A6 & evidence. |
| 26 | `receiving-code-review` | Address all K1-K30 defects and binding Team Lead K17 decision without scope drift. | K1-K30 table verified GREEN; Section 3 boundaries respected. |
| 27 | `handoff-to-team-lead` | Deliver uncommitted changes on `feature/t023b5f-mentor-assessment`, Vietnamese report, `T023B5F:` commit proposals. | Clean working tree diff, bisectable commit proposals, honest verification report. |

---

## 5. Mandatory R1 Working Method (Verbatim)

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

## 6. Re-Read Log

Re-read: R0, R1, 02, 04, 05, 06, 08, 10, 11, 12, 15, 16, using-rikkei-skills, ci-local-and-debug, before restore-blockers-k1-to-k5

Re-read: R0, R1, 01, 02, 03, 04, 05, 06, 07, 10, 12, 13, 14, 15, 16, using-rikkei-skills, test-driven-development, systematic-debugging, backend-module-feature, backend-module-boundaries, backend-persistence-performance, flyway-migration-authoring, spring-security-rbac-endpoint, api-contract-and-errors, security-review-checklist, verification-before-completion, module-domain-knowledge, before backend-red-repro-and-dg04-implementation

Re-read: R0, R1, 01, 02, 03, 04, 08, 09, 10, using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-motion-design, frontend-iconography, frontend-accessibility-audit, frontend-taste-anti-slop, verification-before-completion, before frontend-dg04-reproduction-and-fixes

Re-read: R0, R1, 01, 02, 03, 04, 06, 07, 10, 12, 16, using-rikkei-skills, test-driven-development, api-contract-and-errors, ci-local-and-debug, verification-before-completion, receiving-code-review, before e2e-dg04-updates-and-k1-verification

Re-read: R0, R1, 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, using-rikkei-skills, docs-bilingual-update, ci-local-and-debug, verification-before-completion, requesting-code-review, receiving-code-review, handoff-to-team-lead, before docs-k17-live-api-agent-config-and-26-gates

Re-read: R0, R1, 02, 03, 04, 08, 10, 11, 12, using-rikkei-skills, test-driven-development, receiving-code-review, frontend-feature-slice, docs-bilingual-update, ci-local-and-debug, verification-before-completion, before challenger-probe-1-2-fixes-regression-tests-and-doc-sync

Re-read: R0, R1, R2, 01, 02, 03, 04, 08, 09, 10, 11, 12, using-rikkei-skills, test-driven-development, systematic-debugging, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, docs-bilingual-update, ci-local-and-debug, verification-before-completion, receiving-code-review, handoff-to-team-lead, before browser-defects-f-a-to-f-f-repro-and-fixes

Re-read: R0, R1, 01, 02, 04, 10, 11, 12, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before update-dg04-docs-and-rule10-sync

Re-read: R0, R1, R2, 01, 02, 03, 04, 08, 09, 10, 11, 12, using-rikkei-skills, test-driven-development, systematic-debugging, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, ci-local-and-debug, docs-bilingual-update, verification-before-completion, receiving-code-review, handoff-to-team-lead, before browser-defects-g1-g2-repro-and-fixes

Re-read: R0, R1, R2, 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, using-rikkei-skills, docs-bilingual-update, ci-local-and-debug, verification-before-completion, requesting-code-review, receiving-code-review, handoff-to-team-lead, before final screenshot cleanup and documentation update

Re-read: R0, R1, 01..16, using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before updating bisectable commit order in PR_DESCRIPTION.md

---

## ROUND DG-04-FIX

### 1. Starting Git State, Snapshot, and Protected-File Baseline

- `git branch --show-current`: `feature/t023b5f-mentor-assessment`
- `HEAD`: `fdc918f2c178c98bd8ae15082fe76cb73c3fda50` (`origin/develop`: `17b1ae8704d3e0a2cb36053d533c8616b326d5c8`)
- `git status --porcelain -uall`: `104` uncommitted files (`76` modified, `28` untracked), `0` staged files.
- Initial snapshot saved in OS temp folder: `$env:TEMP\dg04_fix_initial_snapshot.json` (and `$env:TEMP\dg04_fix_initial_snapshot.txt`), recording `HEAD`, `git status --porcelain -uall`, byte lengths, and SHA-256 checksums for all `104` files.
- Protected `origin/develop` parity verified (`git hash-object` == `origin/develop` blob, `git diff origin/develop` empty):
  - `backend/src/main/resources/db/migration/V7__evaluation.sql` (`b79ae86eb418cda387aee091790f1a51cbf75d7c9062c5d8a90c036d2012eb51`, blob `d6a0e1cb14edee118439c3fb1d397cafd8f283ed`)
  - `backend/src/main/resources/db/migration-dev/V8__dev_evaluation_seed.sql` (`4c04ebb6b0b0b607118b12161f6ff1fb5a7a4ccff50f71d30f9371d5ab41b98b`, blob `b3edd1fc2202e4d9e74a42f1800b05bddd59c04e`)
  - `backend/src/main/resources/db/migration-dev/V24__dev_interview_rounds_seed.sql` (`ff73d63335cb637a1bfb10c2c2c474ae596b39072754d82844d23efa1e715458`, blob `1454a70a68523f7c4ec744113af5b0b7c7d9c2a1`)
  - `backend/src/main/resources/application.yml` (`dfa11be2f3e566f8c60c4f42e31974edf6c6d0f9a3ba7e0c8d589d968fbc37b0`, blob `d50daa8bf4d8936566e67039361d5a94659dcc21`)
  - `backend/pom.xml` (`8357aef53847991bfdf24d6770eefe497eb7c37f6fa69579040e209ba7d2abc0`, blob `cf6f9050ed0367f5aadbfc7ec1a0fc905461731f`)
- Immutable DG-04 migrations verified in working tree:
  - `backend/src/main/resources/db/migration/V25__dg04_mentor_evaluation.sql` (`97bc8ca8b3c81b9f06c909a806f4292436aef2692b29ffb81d1f5b3fa0c225be`, `452` bytes)
  - `backend/src/main/resources/db/migration-dev/V26__dev_dg04_seed.sql` (`6d6e72a6735f0499a1c369f072c7b1b83d1f23dcc6319d0b1aebdbb071176497`, `1380` bytes)
- Protected directories/files verified clean (`0` changes in `git status`): `docs/nt05/pr-screenshots/` (locally excluded, `41` files untouched), `.github/`, `check.sh`, `check.ps1`, `docker-compose.yml`, `mock/`, `frontend/package.json`, `frontend/package-lock.json`.

### 2. Files Read Before Any Edit

- Entrypoints: `CLAUDE.md`, `GEMINI.md`, `AGENTS.md`
- Base & round prompts: `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt`, `D:\GitHub\Rikkei\.agents\PROMPT_DG04_FIX_EN.txt`
- All 16 rules in `.claude/rules/`: `01-project-context.md` through `16-backend-integrations.md`
- Skills in `.claude/skills/<skill-name>/SKILL.md`:
  - `using-rikkei-skills`, `test-driven-development`, `systematic-debugging`, `brainstorming-before-building`, `writing-implementation-plans`, `executing-plans`, `dispatching-parallel-agents`, `backend-module-feature`, `backend-module-boundaries`, `backend-persistence-performance`, `spring-security-rbac-endpoint`, `api-contract-and-errors`, `security-review-checklist`, `module-domain-knowledge`, `frontend-feature-slice`, `frontend-visual-design`, `frontend-motion-design`, `frontend-iconography`, `frontend-accessibility-audit`, `frontend-taste-anti-slop`, `ci-local-and-debug`, `docs-bilingual-update`, `requesting-code-review`, `receiving-code-review`, `verification-before-completion`, `handoff-to-team-lead`
  - Also inspected applicability boundaries of `flyway-migration-authoring`, `external-system-integration-and-mock`, and `writing-skills`.
- Existing Phase 0 log: `docs/dg04/PHASE0_ACK.md`

### 3. Base Rules (R0 to R3) & Enterprise Rules (01 to 16) Constraints

| Rule | Concrete Constraint for DG-04-FIX (T023B5F) | Verification / Proof Method |
|---|---|---|
| `R0` | Stay on `feature/t023b5f-mentor-assessment` (HEAD `fdc918f`), preserve all existing DG-04 work, leave all changes uncommitted, keep Flyway migrations immutable. | `git branch --show-current`, `git rev-parse HEAD`, `git status --porcelain -uall`, SHA-256 comparison against `$env:TEMP\dg04_fix_initial_snapshot.json` and migration checksums. |
| `R1` | Follow `CLAUDE.md`/`GEMINI.md`/`AGENTS.md` + 16 rules + applicable skills; append `Re-read:` before every change group; git strictly READ-ONLY; never touch `.env`, `*.pem`, `Tai lieu du an`, `.agents`, `.vscode`, `docs/nt05/pr-screenshots/`; never run `scripts/run-ci-in-docker.*`; no new dependencies; no emoji; keep mandatory working method verbatim. | `PHASE0_ACK.md` `Re-read:` log entries; `git status` (`0` staged); `check.ps1` & `check.sh` 26/26 PASS; `check-version-drift.mjs` exit `0`. |
| `R2` | Verify every changed UI screen, interaction, responsive width (`375`/`768`/`1024`/`1440` px), light & dark mode, and F1-F7 + F2 README walkthrough via Antigravity `/browser` (localhost only, no script injection); capture screenshots in `docs/dg04/pr-screenshots/`. | Real `/browser` session evidence, measured DOM offsets/bounds, and visual inspection of all PNGs in `docs/dg04/pr-screenshots/`. |
| `R3` | On any stop gate (develop assertion change, dependency/migration/mock/protected file need, D6 impossibility, unreproducible defect), stop all subagents/containers and send one `[CAN DUYET - DOI TEAM LEAD]` message; prefix working updates with `[DANG CHAY]`. | Orchestrator message log and clean process/container state during any stop condition. |
| `01-project-context` | Preserve 7 business modules + `identity` + `common`, 5 roles, 20-skill framework (`0-100`), pinned stack versions, and `T023B5F:` commit prefix. | `node scripts/check-version-drift.mjs` exit `0`; `backend/pom.xml`, `frontend/package*.json`, `mock/package*.json` untouched. |
| `02-git-and-delivery` | Strictly READ-ONLY git commands; `0` staged changes; propose English commits prefixed `T023B5F:` in bisectable order (groups 1+2 merged per F8). | `git diff --staged` empty; `git rev-parse HEAD` unchanged; `docs/dg04/PR_DESCRIPTION.md` commit proposal verification. |
| `03-safety-and-secrets` | Write only inside `D:\GitHub\Rikkei\rikkei-jobs` (and external agent scratch state); never read `.env`/`*.pem`; never leak personal machine paths; pass `--env-file .env.example` to every `docker compose` command; tear down own containers with `docker compose down -v`. | Secret scan & machine-path scan PASS in `check.ps1`/`check.sh`; `docker ps -a` and `docker volume ls` show `0` leftover `rikkei-jobs` resources. |
| `04-honest-verification` | Reproduce RED->GREEN for F1, F5, F6, F7b and before/after for F2, F3, F4, F7a, F8; clean Maven build; raw outputs for every claim; mark unverified items `NOT VERIFIED` (preserving Team Lead 2026-11-29 note per F8). | Verbatim stdout/exit codes in handoff and PR docs; `./mvnw clean test`, `./check.sh`, `.\check.ps1` exit `0`. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror -Xlint:-processing`), immutable `record` DTOs, Spotless AOSP, SpotBugs `Max`/`Medium` with `0` violations, update Rule 05 baseline if test counts change, sync mirrors. | `./mvnw clean test-compile spotless:check spotbugs:check test` exit `0`; `node scripts/sync-agent-config.mjs --check` exit `0`. |
| `06-database-flyway` | Zero edits to `V7`, `V8`, `V24`, `V25`, `V26`, or any file under `db/migration` and `db/migration-dev`; keep `application.yml` identical to `origin/develop`. | SHA-256 parity with initial snapshot and `origin/develop`; SQLFluff gate PASS. |
| `07-security-rbac` | Preserve `RoutePolicyRegistry`, `MENTOR`-only authorization, `FORBIDDEN` & `MUST_CHANGE_PASSWORD` error codes (F7a), anti-IDOR `404`, and `400` on invalid submit after score clear (F1). | Backend RBAC/security tests, F1 submit-400 test, and E2E suite PASS. |
| `08-frontend-engineering` | Strict TS (`no any`, `no @ts-ignore`, `readonly` props), HTTP only via `httpClient.ts`, Prettier formatted, zero `act()` warnings, accessible labels and URL history replace without extra history entries (F6). | `npm run lint`, `typecheck`, `build`, `prettier --check`, and 20 consecutive Vitest runs (`--reporter=verbose`) PASS. |
| `09-frontend-design-bar` | Zero emoji; `--rj-*` tokens only; `<Icon name=... />` 24px 2px stroke; F3 concise labels; F4 omit null level badge; F5 template picker visible above fold at `1440x900` & `375x812`; zero horizontal overflow across 4 widths in light & dark. | `node scripts/compute-contrast.mjs` PASS; `/browser` multi-viewport light/dark verification & screenshots. |
| `10-testing-strategy` | TDD RED->GREEN (F1, F5, F6, F7b); never alter/weaken any `develop` assertion; only update branch-added assertions when F1-F7 changes described behavior (listed before/after); zero sleeps/retries; E2E at `:00` verifying 159 password / 54 SSO sign-ins; update Rule 10 baseline and sync. | Backend tests, 20x Vitest, `node e2e/run-all.mjs` + OS-temp sign-in counter preload, `sync-agent-config.mjs --check` PASS. |
| `11-docs-and-bilingual` | Vietnamese report with full diacritics; English code/comments/commits; F2 real UI guide vs API separation; F8 D6 documented in `docs/dg04/README.md`, `docs/dg01/README.md` (EN & VI), `BROWSER_OBSERVATIONS.md`, `PR_DESCRIPTION.md`, `README.md`; Markdownlint & CSpell 0 errors. | `markdownlint-cli2`, `cspell`, `node scripts/check-version-drift.mjs` exit `0`. |
| `12-ci-and-quality-gates` | Do not modify `.github/`, `check.sh`, or `check.ps1`; keep 26 active / 29 total gates identical; never run `scripts/run-ci-in-docker.*`. | `node scripts/check-gate-sync.mjs`, `./check.sh`, `.\check.ps1` all 26/26 PASS. |
| `13-backend-data-access-performance` | Keep `application.yml` (`open-in-view: false`, `ddl-auto: none`), `@Transactional`, `PESSIMISTIC_WRITE`, `@Version`, and `pg_advisory_xact_lock` intact while implementing D6 `score = null` clearing in `EvaluationServiceImpl`. | Concurrency tests, clean Maven test suite, and `application.yml` `origin/develop` parity PASS. |
| `14-backend-module-boundaries` | Keep `assessment` module decoupled via public service interfaces and immutable records; zero cross-module JPA entity/repo imports or SQL joins. | Clean compile and import inspection of `com.rikkei.jobs.assessment` PASS. |
| `15-backend-observability-ops` | Parameterized SLF4J only; zero PII/secret logging; keep `application.yml` Actuator hardening intact. | `ActuatorHealthTest`, `HealthCheckIntegrationTest`, and secret scan PASS. |
| `16-backend-integrations` | F7a fix 403 error code descriptions (`FORBIDDEN`, `MUST_CHANGE_PASSWORD`) and F8 document D6 in OpenAPI on `MentorEvaluationController` / `EvaluationController`; keep `mock/` and `ExternalApiClient` untouched. | `OpenApiCoverageIntegrationTest` and `e2e/tier1-features/test_openapi_docs.test.mjs` PASS. |

### 4. Applicable Skills Matrix (26 Applicable, 3 Non-Applicable)

| # | Skill | Why It Applies | Concrete Constraint & Proof Method |
|---|---|---|---|
| 1 | `using-rikkei-skills` | Mandatory bootstrap & precedence governor (R1). | Rules 01-16 supersede skills; `PHASE0_ACK.md` updated before any edit; `Re-read:` logged before each change group. |
| 2 | `test-driven-development` | F1, F5, F6, F7b require RED->GREEN automated tests before/with fixes. | Capture failing RED test output first for F1, F5, F6, F7b, implement minimal fix, verify GREEN with zero `Thread.sleep`. |
| 3 | `systematic-debugging` | Reproduce F1-F7 at root cause before editing. | Confirm exact failing behavior (`EvaluationServiceImpl` null guard, `MentorEvaluationWorkspace` labels/order/banner, `MentorEvaluations` `batchId`, controller OpenAPI, docs) before fixing. |
| 4 | `brainstorming-before-building` | Ensure fixes obey binding Decision D6 and D1-D5 without inventing rules. | Verify edge cases against D6 (`scores` null/absent clears, unlisted untouched, `comment`/`overallComment` null keeps) prior to coding. |
| 5 | `writing-implementation-plans` | Structure independent verifiable steps across backend, frontend, E2E, browser, and docs. | Disjoint worker tasks with explicit verification commands and OS-temp backup/snapshot. |
| 6 | `executing-plans` | Execute DG-04-FIX phases sequentially without advancing past red checks. | Step-by-step gate checks and `progress.md` updates in agent scratch state. |
| 7 | `dispatching-parallel-agents` | Coordinate Phase 0, implementation, E2E, browser, and docs workers cleanly. | Disjoint write ownership; all teamwork metadata in external Antigravity scratch folder, zero `.agents/teamwork/` in repo. |
| 8 | `backend-module-feature` | F1 (`EvaluationServiceImpl`) and F7a/F8 (`EvaluationController`, `MentorEvaluationController`). | Immutable records, `@Transactional`, Spotless, SpotBugs, `-Xlint:all -Werror`, integration tests PASS. |
| 9 | `backend-module-boundaries` | Maintain `assessment` module boundary purity during F1/F7a changes. | Zero cross-module entity/repo imports or cross-module joins. |
| 10 | `backend-persistence-performance` | Preserve locking (`PESSIMISTIC_WRITE`, `@Version`), `@Transactional`, and query efficiency in `EvaluationServiceImpl`. | Existing concurrency/query tests and new F1 integration test PASS. |
| 11 | `spring-security-rbac-endpoint` | F7a aligns 403 OpenAPI docs with real `FORBIDDEN` and `MUST_CHANGE_PASSWORD` codes; F1 preserves `MENTOR` guard and submit rules. | `RbacPermissionMatrixIntegrationTest` & OpenAPI tests PASS. |
| 12 | `api-contract-and-errors` | F1 Decision D6 `PUT /api/v1/evaluations/{id}` null score contract & `400` on submit; F7a/F8 OpenAPI accuracy. | Integration test for `PUT 80 -> PUT null -> GET null -> submit 400`, plus `test_openapi_docs.test.mjs` PASS. |
| 13 | `security-review-checklist` | Verify F1/F6/F7 changes preserve anti-IDOR, URL safety, and zero secret/dep leaks. | Security tests, URL `replace` safety check, and secret scan gate PASS. |
| 14 | `module-domain-knowledge` | Enforce `DRAFT` -> `SUBMITTED` integrity, D6 partial vs explicit clear semantics, and `0-100` scoring. | Backend integration test verifying unlisted criteria and null comments remain intact. |
| 15 | `frontend-feature-slice` | F1 score clear, F3/F4/F5/F7b `MentorEvaluationWorkspace`, F6 `MentorEvaluations` invalid `batchId` URL replacement. | `lint`, `typecheck`, `build`, `prettier --check`, and 20 consecutive Vitest runs PASS. |
| 16 | `frontend-visual-design` | F3 short labels, F4 hide null level badge, F5 picker above fold at `1440x900` & `375x812`. | `--rj-*` tokens only; `compute-contrast.mjs` PASS; measured offsets & `/browser` visual check. |
| 17 | `frontend-motion-design` | Preserve motion budgets and `prefers-reduced-motion` while reordering F5 DOM. | CSS audit & reduced-motion intact. |
| 18 | `frontend-iconography` | Keep `<Icon name=... />` 24px 2px stroke compliance and zero emoji in updated workspace/list UI. | JSX/DOM inspection & lint PASS. |
| 19 | `frontend-accessibility-audit` | F3 accessible names retain full criterion name + visible label; F5 DOM order matches keyboard Tab order; 4-width light/dark keyboard test. | Vitest RTL `getByRole`/`getByLabelText` tests + live `/browser` keyboard walkthrough PASS. |
| 20 | `frontend-taste-anti-slop` | F3 remove 3x duplicated criterion sentence; F4 remove `"Không xác định"` slop when `level` is `null`; F5 clear first-screen action. | Visual & copy inspection in Vitest and `/browser` screenshots. |
| 21 | `ci-local-and-debug` | Clean Maven build, `./check.sh`, `.\check.ps1`, and fresh Docker Compose E2E verification. | 26/26 local gates identical on both scripts; `e2e/run-all.mjs` PASS; clean teardown. |
| 22 | `docs-bilingual-update` | F2 real UI walkthrough vs API scope; F8 `docs/dg01/README.md` (EN/VI D6), `docs/dg04/README.md`, `BROWSER_OBSERVATIONS.md`, `README.md`, Rules 05/10 + sync. | `markdownlint-cli2`, `cspell`, `check-version-drift.mjs`, `sync-agent-config.mjs --check` PASS. |
| 23 | `requesting-code-review` | F8 merge commit proposal groups 1 and 2 in `docs/dg04/PR_DESCRIPTION.md` so every commit is bisectable. | Every proposed commit compiles and passes its tests; PR dossier complete. |
| 24 | `receiving-code-review` | Resolve every Team Lead defect F1-F8 and binding D6 while respecting Section 3 & Section 4 bounds. | F1-F8 verification table complete; zero `develop` assertions weakened; zero out-of-scope edits. |
| 25 | `verification-before-completion` | Section 5 raw outputs for all gates, 20x Vitest, E2E sign-in counts (`159` password / `54` SSO), and `/browser` screenshots; honest `NOT VERIFIED`. | Complete raw logs & screenshots; Team Lead 2026-11-29 note preserved in `NOT VERIFIED`. |
| 26 | `handoff-to-team-lead` | Deliver uncommitted changes on `feature/t023b5f-mentor-assessment`, exact changed/new file diff vs snapshot, Vietnamese report, `T023B5F:` commits. | Snapshot diff report, bisectable commit proposals, zero staged/committed git state. |

Non-applicable skills (3 of 29):

- `flyway-migration-authoring`: Flyway migrations (`V7`, `V8`, `V24`, `V25`, `V26`, and all files under `db/migration` and `db/migration-dev`) are strictly read-only in DG-04-FIX.
- `external-system-integration-and-mock`: `mock/` and `ExternalApiClient` are out of scope and untouched in DG-04-FIX.
- `writing-skills`: No `SKILL.md` under `agent-config/skills/` is authored or modified in DG-04-FIX.

### 5. Mandatory R1 Working Method (Verbatim)

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

### 6. Re-Read Log (DG-04-FIX)

Re-read: R0-R3, rules 01, 02, 05, 06, 07, 10, 12, 13, 15, 16, skills using-rikkei-skills, test-driven-development, systematic-debugging, backend-module-feature, api-contract-and-errors, verification-before-completion, before backend-e2e-fixes (F1-BE, F1-E2E, F7a, F8-OpenAPI)

Re-read: R0-R3, rules 01, 02, 03, 04, 08, 09, 10, 11, 13, 15, 16, skills using-rikkei-skills, test-driven-development, systematic-debugging, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, verification-before-completion, before frontend-fixes (F1-FE, F3, F4, F5, F6, F7b)

Re-read: R0-R3, rules 01, 02, 13, 14, 15, 16, skills using-rikkei-skills, docs-bilingual-update, api-contract-and-errors, verification-before-completion, handoff-to-team-lead, before docs-pre-e2e (F2, F8-D6, PR_DESCRIPTION)

Re-read: R0-R3, rules 01, 02, 05, 10, 13, 14, 15, 16, skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before f8-final-docs-screenshots-baselines
