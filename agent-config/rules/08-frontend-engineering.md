# 08 — Frontend Engineering Standards and Architecture

## 1. Core Principles

Build modular, type-safe, and accessible user interfaces adhering to modern React and TypeScript best practices.
Organize code strictly around business domain feature slices.
Ensure complete compliance with WCAG 2.2 AA accessibility requirements.

## 2. Pinned Frontend Technology Stack

Adhere strictly to the pinned dependencies declared in `frontend/package.json` and `docs/03-version-table.md`:

- Core Libraries: React 19.3.1, React DOM 19.3.1.
- Build Tool: Vite 8.3.7 with @vitejs/plugin-react 6.3.0.
- Language Runtime: TypeScript 6.0.3 strictly pinned due to typescript-eslint 8.72.2 peer range (>=4.8.4 <6.1.0).
- Testing Framework: Vitest 5.1.0 with jsdom 31.0.0 and @testing-library/react 16.3.3.
- Code Quality: ESLint 10.14.0, Prettier 3.9.10.

## 3. Strict TypeScript Discipline

Enforce compiler constraints defined in `frontend/tsconfig.app.json`:

- Enable strict mode: `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`.
- Prohibit `any`: Never use `any`, `unknown` as specific type without validation, or `@ts-ignore`.
- Component Contracts: Declare explicit TypeScript interfaces for all component props, state objects, and API response models.
- Immutable Data: Prefer `readonly` properties for props and state to prevent accidental state mutations.

## 4. Single HTTP Client & Memory-Only Token Storage

Centralize all frontend network requests and authentication token lifecycle management:

- Single HTTP Client: All API requests must route exclusively through `frontend/src/shared/api/httpClient.ts`. It centralizes authorization header injection, request timeouts, and unified error mapping. Direct `fetch()` calls or independent Axios/client instances outside `httpClient.ts` are strictly prohibited.
- Memory-Only Token Storage: JWT access tokens must reside strictly in JavaScript memory state (within React `AuthContext`). Never store authentication tokens in `localStorage`, `sessionStorage`, or accessible browser cookies to prevent Cross-Site Scripting (XSS) credential theft.
- CSS Consolidation & Tokens: `frontend/src/shared/styles/design-tokens.css` is the authoritative `--rj-*` token stylesheet (including `--rj-obsidian-*` and `--rj-hero-*` showcase surfaces) and `frontend/src/shared/styles/components.css` holds unified shared primitives (`tokens.css` and `unsavedChangesDialog.css` are consolidated compatibility stubs). `frontend/src/main.tsx` consolidates all stylesheets into a single production CSS bundle (target `<= 31.5 kB` gzip without deleting active rendered CSS rules; entry JS `<= 105 kB` gzip).

## 5. Feature-Slice Architecture & Shared Primitives

Organize frontend source code strictly under `frontend/src/features/`:

- Directory Structure:
  - `features/candidate/`: MOD-01 Candidate Skill Profile, evidence, CV, and job recommendations/detail.
  - `features/company/`: MOD-02 Company profile, HR management, and job descriptions (JDs).
  - `features/internship/`: MOD-03 IOC internship batches, member allocation, and task tracking.
  - `features/assessment/`: MOD-04 Mentor evaluations, 20 skills catalogue, and competency badges.
  - `features/learning/`: MOD-05 Skill gap analysis and LMS course recommendations.
  - `features/recruitment/`: MOD-06 Job applications, Rikkei Meet interview coordination, and offer management.
  - `features/ai/`: MOD-07 AI Career Assistant interactions and feedback generation.
- Isolation Rules:
  - Keep internal feature logic, local components, and feature-specific hooks private to their slice.
  - Expose external capabilities exclusively through the feature's public barrel file (`index.ts`).
  - Centralize module registry in `frontend/src/features/index.ts` via `BUSINESS_MODULES`.
  - Place cross-cutting UI primitives in `frontend/src/shared/components/` (`Avatar.tsx`, `SalaryChip.tsx`, `MatchScoreBadge.tsx`, `PageHeader.tsx`, `SectionTitle.tsx`, `ListSkeleton.tsx`, `EmptyState.tsx`, `ErrorState.tsx`, `Pagination.tsx`, `Select.tsx`, `Icon.tsx`, `BrandMark.tsx`, `ThemeSwitch.tsx`) and unified CSS layout/overlay/console classes (`.rj-dialog*`, `.rj-metrics-strip`, `.rj-facts-grid`, `.rj-grid-8-4`, `.rj-drawer*`, `.rj-tabs`, `.rj-data-table*`, `.rj-cmd-header*`, `.rj-kpi-ribbon`, `.rj-docked-panel*`, `.rj-docked-tabs`, `.rj-docked-toolbar`, `.rj-sticky-bar`, `.rj-split-*`, `.rj-inspector-rail`, `.rj-workflow-shell`, `.rj-diagnostic-*`, `.rj-auth-stepper*`) in `frontend/src/shared/styles/components.css`.
- Role Shell Separation & Real-Data Discipline:
  - Public and `CANDIDATE` routes use horizontal `TopNav` on desktop and `MobileBottomNav` + `MobileDrawer` below `1024px`, whereas `HR`, `STAFF`, `MENTOR`, and `ADMIN` use `ConsoleSidebar` inside `frontend/src/features/identity/components/SharedAppLayout.tsx` without mutating routes, role guards, or API contracts.
  - Render strictly real API fields (e.g., deterministic `CompanyAvatar` monograms where no company logo URL exists; never invent missing fields such as a match score on job detail or non-functional buttons).

## 6. Web Accessibility Standards (WCAG 2.2 AA)

Enforce WCAG 2.2 Level AA accessibility criteria across all components:

- Color Contrast: Ensure a minimum contrast ratio of 4.5:1 for standard text (< 18.5px regular) and 3:1 for large text and UI controls, mathematically verified in both Light and Dark themes via `node scripts/compute-contrast.mjs`.
- Non-Color Error Semantics: Error states (`ErrorState.tsx`, invalid inputs) must never rely on color alone; pair hue-shifted Vermilion tokens with `<Icon name="alert-circle" />`, explicit borders, and descriptive `"Lỗi:"` text.
- Semantic HTML & Landmarks: Use native HTML elements (`<header>`, `<main>`, `<nav>`, `<section>`, `<button type="button">`). Never attach click handlers to unadorned `div` elements.
- ARIA & Keyboard Navigation: Supply `aria-label` for icon buttons, `aria-live="polite"` for dynamic status updates (as in `HealthBadge.tsx`), and `aria-describedby` for form errors; ensure every interactive element is reachable via `Tab`, provides visible `:focus-visible` outlines, and preserves/restores focus on modal/drawer close.

## 7. Verification Commands

Verify frontend code cleanliness and correctness locally:

```bash
# Run static lint checks
npm run lint --prefix frontend

# Execute TypeScript strict type checking
npm run typecheck --prefix frontend

# Execute component unit tests with Vitest
npm run test --prefix frontend

# Verify production build compilation
npm run build --prefix frontend
```
