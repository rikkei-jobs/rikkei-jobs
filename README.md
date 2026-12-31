# Rikkei Jobs — Competency-Verified Hiring Platform

**Rikkei Jobs** is a modern modular monolith platform engineered by **Rikkei Education** to connect technology students and interns with hiring enterprises based on **verifiable competency data** (collected from LMS, Examination Systems, IOC Internship Projects, and Mentors).

This repository represents the initial foundation (Sprint 1 — Task T022DB0): Monorepo project skeleton, shared engineering conventions, and verified external system mocks.

---

## 🏗️ Architecture & Technology Stack

The project is structured as a **Modular Monolith** to deliver high developer velocity, transactional consistency, and clean domain boundaries without the network overhead of premature microservices.

- **Backend**: Java 25 LTS, Spring Boot 4.1.2, Maven Wrapper, Flyway Database Migrations (`spring-boot-starter-flyway`), Testcontainers.
- **Frontend**: React 19.3.1, TypeScript 6.0.3, Vite 8.3.7, Vanilla CSS (Design Tokens & CSS Variables), Vitest, Nginx 1.30.6 (Production container).
- **External Systems Mock**: Node.js 24 LTS, Express 5.3.0 (Simulates LMS, Exam System, Project Management IOC, Rikkei Meet).
- **Database & Services**: PostgreSQL 18.6 (bigint identity primary keys), Mailpit (Mock SMTP & Webmail UI).

---

## 📂 Repository Layout

```text
rikkei-jobs/
├── backend/            # Java 25 + Spring Boot 4 modular monolith
│   ├── src/main/java/  # 7 business modules + identity & shared infrastructure
│   ├── src/test/java/  # Testcontainers integration tests & mutation verification
│   └── pom.xml         # Maven configuration
├── frontend/           # React 19 + TypeScript + Vite 8 application
│   ├── src/features/   # Feature modules mirroring backend domains
│   ├── src/shared/     # Reusable components and API client
│   └── nginx.conf      # Production non-root reverse proxy configuration
├── mock/               # External systems mock service (Node.js 24 + Express)
│   ├── server.js       # 11 business endpoints + Cloudinary mock namespace and 5 testing tools
│   ├── data.json       # In-memory test fixtures (students, batches, courses)
│   └── api-test.http   # Executable HTTP contract verification requests
├── docs/               # Technical architecture, conventions, and bilingual specifications
│   ├── conventions.md  # Shared API, role, error code, and skill conventions
│   ├── mock-contract.md# Complete specification of external mock endpoints
│   ├── 01-architecture-overview.md
│   ├── 02-local-development-troubleshooting.md
│   ├── 03-version-table.md
│   ├── 04-security-secrets-policy.md
│   └── 05-open-business-questions.md
├── docker-compose.yml  # Complete 5-service local orchestration
├── .env.example        # Environment variable template with safe defaults
├── .editorconfig       # Code editor formatting rules
├── .gitignore          # Version control ignore definitions
├── CONTRIBUTING.md     # Git workflow, PR templates, and coding standards
├── check.sh            # Complete quality verification script (Linux / macOS)
└── check.ps1           # Complete quality verification script (Windows PowerShell)
```

---

## ⚡ Quick Start with Docker (Recommended)

To spin up the entire application stack on a clean machine with a single command:

### Prerequisites

- **Docker Engine** 26.0+ & **Docker Compose** v2.26+
- Port availability on `127.0.0.1`: `3000`, `8080`, `9000`, `5433`, `8025`.

### Setup & Run

```bash
# 1. Clone repository (or navigate to working directory)
cd rikkei-jobs

# 2. Initialize environment configuration from safe defaults
cp .env.example .env
# (Cloudinary mock works out of the box via .env.example defaults; for real Cloudinary uploads, set CLOUDINARY_* and CLOUDINARY_API_BASE_URL=https://api.cloudinary.com/v1_1 + CLOUDINARY_DELIVERY_BASE_URL=https://res.cloudinary.com/<your-cloud-name>/image/upload in .env — see docs/dn01/README.md Section 5.4)

# 3. Spin up all 5 containers with health checking
docker compose up -d --build --wait
```

### Access Points

| Service | URL | Description | Default Credentials |
|---|---|---|---|
| **Frontend Web** | [http://127.0.0.1:3000](http://127.0.0.1:3000) | React Home Page showing Backend Health | None |
| **Backend API** | [http://127.0.0.1:8080/api/v1/health](http://127.0.0.1:8080/api/v1/health) | REST API Health Endpoint (`{"status":"UP"}`) | None |
| **API Swagger UI** | [http://127.0.0.1:8080/api/docs](http://127.0.0.1:8080/api/docs) & [http://127.0.0.1:3000/api/docs](http://127.0.0.1:3000/api/docs) | Springdoc OpenAPI UI (`dev` profile only; legacy `/swagger-ui.html` & `/api-docs` also remain active on `:8080` in `dev`, disabled in `prod`) | None |
| **External Mock** | [http://127.0.0.1:9000](http://127.0.0.1:9000) | Mock external LMS/Exam/PM/Meet APIs | `X-Service-Key: dev-key` |
| **Mailpit Web UI**| [http://127.0.0.1:8025](http://127.0.0.1:8025) | Email inspection & fake inbox | None |
| **PostgreSQL DB** | `127.0.0.1:5433` | Database (Database: `rikkeijobs`) | User: `rikkei_app` / Pass: `rikkei_secret` |

### Stopping & Cleaning Up

```bash
# Stop all services and remove containers, networks, and named volumes
docker compose down -v
```

---

## 💻 Running Components Standalone (Without Full Docker)

You can run each component directly on your host machine for active development:

### 1. Prerequisites on Host

- **JDK 25** (OpenJDK / Eclipse Temurin)
- **Node.js 24 LTS** & **npm 10+**
- PostgreSQL 18 instance running (or spin up support services via Docker: `docker compose up -d postgres mailpit`)

### 2. Supporting Infrastructure (Docker)

Start the PostgreSQL and Mailpit containers:

```bash
docker compose up -d postgres mailpit
# PostgreSQL is ready on 127.0.0.1:5433 (DB: rikkeijobs, User: rikkei_app, Pass: rikkei_secret)
# Mailpit Web UI is ready on http://127.0.0.1:8025
```

### 3. External Mock Service

```bash
cd mock
npm install
npm start
# Output: "Mock chạy ở http://localhost:9000"
```

### 4. Backend (Spring Boot)

Ensure PostgreSQL is running on port 5433 with database `rikkeijobs`.

If your machine's `JAVA_HOME` environment variable points to another JDK version (e.g., JDK 21 or JDK 17) while JDK 25 is on `PATH`, override `JAVA_HOME` before executing the Maven Wrapper (as `mvnw` prioritizes `JAVA_HOME` over `PATH`):

- **Linux / macOS**:

  ```bash
  export JAVA_HOME=/path/to/jdk-25
  ```

- **Windows PowerShell**:

  ```powershell
  $env:JAVA_HOME = "C:\path\to\jdk-25"
  ```

Run the backend with the `dev` profile:

```bash
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
# API available at http://localhost:8080
```

### 5. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
# Vite dev server running at http://localhost:3000
```

### 6. Full Project Verification Scripts

You can run automated quality checks (linting, tests, static analysis, formatting) across all services:

```bash
# On Linux / macOS
./check.sh

# On Windows PowerShell
.\check.ps1
```

---

## 👥 Default Sample Accounts (Dev Profile)

The database seed migration automatically provisions 9 sample testing accounts when running in the `dev` profile (`V2__dev_seed.sql` + `V8__dev_evaluation_seed.sql`). All accounts share the password: **`Test@123`**.

| Email | Full Name | Role | LMS User ID | Description |
|---|---|---|---|---|
| `candidate1@rikkeijobs.test` | Nguyễn Văn An | `CANDIDATE` | `lms-sv-001` | Strong Java & Spring Boot, IOC internship completed |
| `candidate2@rikkeijobs.test` | Trần Thị Bình | `CANDIDATE` | `lms-sv-002` | Strong ReactJS & JS, no internship yet |
| `candidate3@rikkeijobs.test` | Lê Minh Châu | `CANDIDATE` | `lms-sv-003` | Basic skill profile, needs improvement |
| `hr1@rikkeijobs.test` | Đại diện Doanh nghiệp A | `HR` | *(None)* | Corporate recruiter for Company A |
| `hr2@rikkeijobs.test` | Đại diện Doanh nghiệp B | `HR` | *(None)* | Corporate recruiter for Company B |
| `mentor1@rikkeijobs.test` | Phạm Quốc Dũng | `MENTOR` | `lms-mt-001` | Project mentor for IOC batch `IOC-JB-2026-09` |
| `mentor2@rikkeijobs.test` | Trần Minh Tuấn | `MENTOR` | `lms-mt-002` | Second IOC project mentor (`V8` seed) |
| `staff1@rikkeijobs.test` | Hoàng Thu Hà | `STAFF` | `lms-st-001` | University placement coordinator |
| `admin1@rikkeijobs.test` | Đỗ Thanh Hải | `ADMIN` | `lms-ad-001` | Full system administrator |

*Note: In the `prod` profile or default profile without dev configuration, zero seed accounts are loaded.*

---

## AI Conventions & Career Assistant

The Rikkei Jobs system incorporates an AI Assistant designed to provide personalized job recommendations based on **verified competency data** (sourced from the LMS, examination systems, IOC internship programs, and mentors).

### 1. General AI Conventions

- **`AI_PROVIDER` Environment Variable**: Supports four modes: `openai`, `gemini`, `claude`, and `mock` (default: `mock`).
- **`mock` Mode**: Always returns a standardized response, allowing mentors and developers to test the entire workflow without requiring an API key.
- **`openai` / `gemini` / `claude` Modes**: Integrate directly with Large Language Models (LLMs) via a secure, centralized gateway.
- **Centralized AI Gateway Service (`AiService`)**: All AI-related calls within the system must pass through a single `AiService`. This architecture is designed to support future expansions (Task **AI-05**), including data masking, rate limiting, and audit logging.
- **Privacy & Data Protection (No PII)**: Prompts sent to the AI and system logs must **never contain** a candidate’s full name, email address, or phone number. Data transmitted is limited strictly to verified skill categories, associated scores, and the requirements specified in the Job Description (JD).

### 2. Competency-Based Job Recommendation API (for Candidates)

- **Endpoint**: `GET /api/v1/me/job-recommendations?limit=10`. The endpoint requires an authenticated `CANDIDATE` JWT and always resolves the candidate from the token, so no `userId` parameter or header is accepted.
- **Processing Workflow**:
  1. Retrieve a list of job descriptions (JDs) that are in the `APPROVED` status and still open for applications (`deadline > now`).
  2. Calculate competency similarity scores (using the **DN-06** algorithm): Compare the candidate’s verified skill levels against the JD requirements (mandatory skills are weighted $\times 2$, while preferred skills are weighted $\times 1$).
  3. Sort the results in descending order by match score (`score DESC`) and select the top 10 positions.
  4. For the **Top 5** positions: Invoke an AI model to generate a concise explanation ($\le 60$ words) detailing why the candidate is a good fit and identifying any missing skills. For positions 6–10, a standardized, default explanation is used.
  5. **24-Hour Caching**: Results are stored in the `job_recommendations` table. If a candidate revisits the platform within 24 hours, the system retrieves the data from the cache, bypassing the AI call (to save costs and improve response time). If the candidate’s skill profile or a JD is updated, the system automatically recalculates the recommendations.
  6. **Fault-Tolerance Mechanism**: In the event of an AI error (e.g., invalid API key, network failure) or a timeout (exceeding 10 seconds), the system will still return the list of positions, accompanied by a default explanation derived from the matching data.

### 3. User Interface (Candidate Portal)

The **"Jobs Matched for You"** section is prominently displayed on the candidate’s homepage:

- Detailed job cards featuring a **"% match"** badge.
- Explanations labeled as either **"AI-generated"** or **"System-suggested"**.
- A breakdown of skills that meet the requirements and those that still need to be developed.
- A **"Refresh"** button for immediate recalculation (guarded by a 2-minute cooldown). To preview another profile, sign in with another seeded candidate account.

### 4. Career Assistant Chat (AI-04)

- **Where**: candidate menu **Trợ lý AI** (`/candidate/ai`), with a career Q&A tab and an interview practice tab that reuses AI-03 questions and scoring.
- **How to run**: start the stack with `docker compose --env-file .env.example up -d --build`, keep `AI_PROVIDER=mock`, and sign in at `http://localhost:3000` as a seeded candidate.
- **Sample data**: the dev profile seeds one conversation for the first candidate (`V98__dev_ai_chat_seed.sql`).
- **Endpoints**: `GET|POST /api/v1/me/conversations`, `GET|POST /api/v1/me/conversations/{id}/messages`, and `POST /api/v1/me/conversations/{id}/messages/stream` (SSE). Another candidate's conversation returns `404`.
- **Daily limit**: 30 AI calls per account by default, shared with the other AI features and adjustable in the AI-05 admin screen. Over the limit returns `429` with the reset time (00:00 UTC, 07:00 in Vietnam).
- **Screenshots**: [career chat](docs/ai04/screenshots/01-career-chat-dark.jpg), [interview mode](docs/ai04/screenshots/02-interview-light.jpg), [mobile](docs/ai04/screenshots/03-mobile-375.jpg).

---

## 🔍 Quality Verification & Automated Gates

Run all linting, static analysis, unit tests, and security path checks using the master script:

```bash
# On Linux / macOS
./check.sh

# On Windows PowerShell
.\check.ps1
```

Individual checks and verified baselines (`1488` backend tests across `109` test classes, `659` frontend tests across `52` files, `32` E2E suites / `371` cases / `2592` assertions, `120` contrast pairs, `26` active runtime quality gates):

- **Single Backend Permission Test Command (NT-02 RBAC & Policy Coverage, JDK 25)**: `cd backend && ./mvnw test -D "test=Rbac*IntegrationTest"` (PowerShell: `.\mvnw.cmd test -D "test=Rbac*IntegrationTest"`)
- **Backend Full Gate (JDK 25)**: `cd backend && ./mvnw clean test spotless:check spotbugs:check`
- **Frontend Full Gate**: `cd frontend && npm run lint && npm run typecheck && npm test -- --run && npm run build`
- **External & Cloudinary Mock Suite**: `node mock/test-runner.js`
- **End-to-End Integration Suite**: `node e2e/run-all.mjs` (Requires running stack via `docker compose up -d --build --wait`)
- **Agent Configuration Validation**: `node scripts/validate-agent-config.mjs` and `node scripts/sync-agent-config.mjs --check` (Quality Gate 25: validates frontmatter schema, line caps, forbidden patterns, mirror parity, and real repository citations)
- **Forbidden Path Verification**: Clean grep check ensuring zero machine-specific paths or local user folders are committed (Must return zero matches)

---

## 🐳 Clean Isolated CI Runner in Docker (Defect D8 Verification)

To execute the entire GitHub Actions workflow (`.github/workflows/ci.yml` — all 6 jobs) inside a clean, hermetic Ubuntu 22.04 container completely isolated from host state:

```bash
# On Linux / macOS
./scripts/run-ci-in-docker.sh

# On Windows PowerShell
.\scripts\run-ci-in-docker.ps1
```

This harness:

- Builds a hermetic Ubuntu 22.04 runner image (`scripts/ci-runner.Dockerfile`) equipped with Node.js 24 LTS, Temurin Java 25 LTS, and Docker CLI/Compose.
- Mounts the repository read-only (`:ro`) and synchronizes it into an ephemeral workspace volume, strictly excluding host `node_modules`, `backend/target`, and `.m2` caches.
- Runs all 6 quality gate jobs in sequence: `mock-test`, `frontend-check`, `backend-check` (Spotless, SpotBugs, Testcontainers), `docker-compose-check`, `clean-code-and-linters` (11 hygiene checks), and `smoke-test` (multi-container stack, Flyway assertions, seed data, health, mock security gates, and 26/26 E2E test suites).
- Automatically tears down compose services and cleans up ephemeral volumes upon completion.
- **Docker CI Harness Isolation & Resource Boundary (F1)**:
  - **Isolated Resources (Containers, Volumes, Networks)**: The harness dynamically generates an ephemeral `docker-compose.override.yml` within the throwaway workspace volume (`/ci-workspace`) prefixing all container names (`${COMPOSE_PROJECT_NAME}-<service>`), volume name (`${COMPOSE_PROJECT_NAME}_postgres_data`), and network name (`${COMPOSE_PROJECT_NAME}_network`). The Docker CLI wrapper automatically translates container target names for E2E tests. Cleanup on host filters strictly by `label=com.docker.compose.project=${COMPOSE_PROJECT_NAME}`. This ensures that even when the developer stack is stopped, the developer's volume `rikkei_postgres_data` and network `rikkei-network` are 100% protected and never polluted with CI data.
  - **Shared Host Resources (TCP Ports)**: Host ports (`5433, 8080, 3000, 9000, 8025, 1025`) are shared resources. If a development stack is currently running, the harness fails fast with exit code 1 to avoid port collisions without disturbing running containers. When the dev stack is stopped, the harness displays an `[ISOLATION NOTICE]` and executes hermetically.
  - **Cơ Chế Cách Ly Docker CI Harness & Ranh Giới Tài Nguyên (Tiếng Việt)**:
    - **Tài nguyên được cách ly (Containers, Volumes, Networks)**: Bộ harness tự động sinh tệp `docker-compose.override.yml` tạm thời trong volume workspace cách ly (`/ci-workspace`), gán tiền tố ngẫu nhiên `${COMPOSE_PROJECT_NAME}` cho 5 container (`${COMPOSE_PROJECT_NAME}-<service>`), volume (`${COMPOSE_PROJECT_NAME}_postgres_data`) và network (`${COMPOSE_PROJECT_NAME}_network`). Bộ wrapper Docker tự động ánh xạ tên container cho các bài kiểm thử E2E. Lệnh dọn dẹp trên máy host chỉ lọc chính xác theo nhãn `label=com.docker.compose.project=${COMPOSE_PROJECT_NAME}`. Cơ chế này đảm bảo dữ liệu volume `rikkei_postgres_data` và network `rikkei-network` của lập trình viên được bảo vệ tuyệt đối, không bao giờ bị ghi đè hay ô nhiễm dữ liệu CI ngay cả khi stack dev đã dừng.
    - **Tài nguyên dùng chung (Cổng mạng host)**: Các cổng mạng trên máy host (`5433, 8080, 3000, 9000, 8025, 1025`) là tài nguyên dùng chung. Khi stack dev đang chạy chiếm dụng cổng, harness chủ động từ chối khởi chạy (mã thoát 1) để bảo toàn dev stack. Khi stack dev đã dừng, harness hiển thị thông báo `[ISOLATION NOTICE]` và thực thi an toàn.

---

## 📚 Documentation Index

For detailed architectural decisions and operational guides, consult the `docs/` directory:

- [Shared Conventions](docs/conventions.md) — API standards, error codes, 20 skills catalogue, and roles.
- [External Mock Contract](docs/mock-contract.md) — Specification of the 11 business endpoints, Cloudinary mock namespace, and 5 testing tools.
- [01 — Architecture Overview](docs/01-architecture-overview.md) *(Bilingual)* — Modular monolith rationale and domain boundaries.
- [02 — Local Development & Troubleshooting](docs/02-local-development-troubleshooting.md) *(Bilingual)* — Developer guide and issue fixes.
- [03 — Version Table](docs/03-version-table.md) *(Bilingual)* — Verified toolchain versions and official source registries.
- [04 — Security & Secrets Policy](docs/04-security-secrets-policy.md) *(Bilingual)* — Zero real secrets rules and RBAC matrix.
- [05 — Open Business Questions](docs/05-open-business-questions.md) *(Bilingual)* — Critical questions with citations from project PDFs.
- [Entity Relationship Diagram (ERD)](docs/erd/README.md) *(Bilingual)* — All 33 production tables (`V1..V27`), module ownership, and scalar cross-module relations.
- [NT-02 RBAC Guide & Permission Matrix](docs/nt02/README.md) — Declarative `RoutePolicyRegistry`, `OwnershipGuard`, OpenAPI `/api/docs`, shared role menu, and [35-endpoint permission matrix](docs/nt02/permission-matrix.md) *(Bilingual)*.
- [NT-02 PR Description](docs/nt02/PR_DESCRIPTION.md) *(Bilingual)* — Complete reviewer checklist, Team Lead decisions `D1`–`D8`, and gate verification summary.
- [NT-05 External Data Sync (`T022C02`)](docs/nt05/README.md) *(Bilingual)* — LMS/Exam/PM sync pipeline, H1–H3 fixes, manual overrides, nightly/on-open jobs, and verification guide.
- [AI-03 Interview Practice (`T023DDB`)](docs/ai03/README.md) *(Bilingual)* — JD-based AI interview practice: 5 generated questions, answer scoring/feedback, finish summary, history, and [PR Description](docs/ai03/PR_DESCRIPTION.md).
- [UT-03 Contact Protection & Access Audit (`T02372F`)](docs/ut03/README.md) *(Bilingual)* — Contact PII protection (`canSeeContact` / `403 CONTACT_LOCKED`), STAFF unlock approval, audit logs, [Architecture Decisions](docs/ut03/DECISIONS.md), and [PR Description](docs/ut03/PR_DESCRIPTION.md).
- [UT-05 Recruitment Analytics & Excel Export (`T023804`)](docs/ut05/README.md) *(Bilingual)* — Funnel conversion metrics (`job_views`, `applications`, `INTERVIEW`, `OFFER`, `HIRED`), 3-sheet `.xlsx` export, [Architecture Decisions](docs/ut05/DECISIONS.md), and [PR Description](docs/ut05/PR_DESCRIPTION.md).
- [Contributing Guidelines](CONTRIBUTING.md) — Git workflow and pull request process.
- [AI Agent Configuration & Skills](docs/agent-config/README.md) *(Bilingual)* — Architecture, 16 enterprise rules, 29 task-triggered skills, validation tooling, and open-source attribution.
- [ROUND PLATFORM-1 (`T022DB0`)](docs/platform1/README.md) *(Bilingual)* — Vendored `frontend-taste-anti-slop` skill, live UI/UX audit, whole-system & C1b load optimization, C2 security hardening, and operational configuration.
- [DG-04 Mentor Evaluation Guide & PR Description](docs/dg04/README.md) *(Vietnamese)* — Task list, evaluation form, K17 live API walkthrough, and [DG-04 PR Description](docs/dg04/PR_DESCRIPTION.md).
