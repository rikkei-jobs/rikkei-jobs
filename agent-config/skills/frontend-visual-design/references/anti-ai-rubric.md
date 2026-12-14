# Rikkei Jobs Anti-AI & Anti-Paper Scored Rubric (Direction A)

This rubric evaluates user interfaces and components to eliminate both generic AI-generated templates and flat "paper document" styling.

---

## Scoring Methodology

- 6 Independent Criteria scored from 0 to 2 points each.
- Total maximum score: 12 points.
- Passing Threshold: >= 11/12 points.
- **Hard Veto Rule**: Any criterion receiving a score of 0 points results in an IMMEDIATE REJECTION of the pull request or delivery, regardless of the overall score.

---

## The 6 Criteria

### Criterion 1: Typography & Vietnamese Diacritics Support

- **0 Points (FAIL - HARD VETO)**: Missing fonts falling back to generic OS defaults; clipped Vietnamese stacked accents (`ĐỖ THỊ MỸ`, `Ể Ỗ Ễ Ặ Ự Ỵ`, `gjpqy ỵ ặ`); rendered text `< 12px`; quantitative data lacks `tabular-nums`.
- **1 Point (ACCEPTABLE)**: Fonts render without clipping, but hierarchy is loose; mixed line heights; tabular numbers used intermittently.
- **2 Points (EXEMPLARY)**: Self-hosted `Plus Jakarta Sans` / `Be Vietnam Pro` / `JetBrains Mono`; deliberate vertical rhythm; `line-height >= 1.5` for body (dense table cells under `@media (min-width: 1024px) and (pointer: fine)` excepted at `1.25` with mandatory F1 headroom `padding-top: 3px; margin-top: -3px` on `overflow: hidden`/`clip` text boxes); `>= 12px` text floor; 100% data metrics use `.rj-tabular-nums`.

### Criterion 2: Role Shell, Layout & Anti-Paper Discipline

- **0 Points (FAIL - HARD VETO)**: `CANDIDATE` uses a desktop left sidebar; > 2 nested bordered box levels; flat white boxes on pale paper lacking `Delta L* >= 4.0` separation; filter controls shift out of alignment on inline error; horizontal overflow at `375px`–`1920px`.
- **1 Point (ACCEPTABLE)**: Responsive grid without overflow, but lacks clear primary CTA dominance or vivid recruitment card hierarchy.
- **2 Points (EXEMPLARY)**: `TopNav` + `MobileBottomNav`/`MobileDrawer` for Public Job Search (`/`, `/jobs`, `/jobs/:jobId`) & `CANDIDATE`; `ConsoleSidebar` (`17.5rem`) for `HR`/`STAFF`/`MENTOR`/`ADMIN` without label truncation and 0px inner scroll at `1440px`/`1536px`; `<= 2` box nesting levels with `--rj-shadow-1` surface separation; top-aligned `.rj-filter-bar`; `1360px` desktop (`87.5%` root) vs `1200px` mobile/touch (`100%` root, `>= 44px` controls).

### Criterion 3: Color Palette, Error Separation & Mathematical Contrast (WCAG 2.2 AA)

- **0 Points (FAIL - HARD VETO)**: Retired blue palette, default Tailwind scales, or purple-blue gradients; raw color literals outside `design-tokens.css`; error or destructive states indistinguishable from Brand Red; fails `compute-contrast.mjs`.
- **1 Point (ACCEPTABLE)**: Passes 4.5:1 contrast, but overuses saturated red behind body text or lacks non-color error cues.
- **2 Points (EXEMPLARY)**: Direction A Rikkei Crimson (`#C8161D` / `#FF5C62`) used with restraint, Emerald positive figures (`#047857` / `#34D399`), Vermilion error (`#B42318` / `#FCA5A5` + `<Icon name="alert-circle">` + `3px` border + `"Lỗi:"`), Burgundy destructive (`#881337` / `#FDA4AF` outline/subtle), 100% PASS in `node scripts/compute-contrast.mjs`.

### Criterion 4: Curated Iconography & Asset Discipline

- **0 Points (FAIL - HARD VETO)**: Raw emojis used in UI or docs; mixed icon libraries or raw `<svg>` blocks bypassing `Icon.tsx`.
- **1 Point (ACCEPTABLE)**: Centralized `<Icon />` used, but inconsistent sizing or missing `aria-label` on icon-only buttons.
- **2 Points (EXEMPLARY)**: 100% of icons rendered through typed `<Icon name=... />`; strict 24px grid with uniform 2px stroke width and round caps; deterministic `CompanyAvatar`/`UserAvatar` monograms; zero emojis anywhere.

### Criterion 5: Purposeful Motion & Restraint

- **0 Points (FAIL - HARD VETO)**: Bouncing gimmicks (`@keyframes bounce`); layout-thrashing animations (`width`, `height`); missing `prefers-reduced-motion` overrides; `CLS > 0`.
- **1 Point (ACCEPTABLE)**: Motion is restrained, but lacks `linear()` spring presets or `100ms` reduced-motion cross-fade.
- **2 Points (EXEMPLARY)**: Compositor-only (`transform`, `opacity`, measured `clip-path`); `linear()` springs within Rule 09 & Showcase budgets; `100ms` cross-fade + `0.001ms` duration under `prefers-reduced-motion`; `CLS = 0`.

### Criterion 6: Authentic Data, Copywriting & Anti-AI Tell Avoidance

- **0 Points (FAIL - HARD VETO)**: Invented statistics, fake logos/companies, `"Độ phù hợp"` shown on Job Detail (absent in DTO), hidden `missingSkills`, dead buttons/controls, leaked DTO/developer notes, or placeholder fluff.
- **1 Point (ACCEPTABLE)**: Realistic Vietnamese text, but misses shared state primitives (`ListSkeleton`, `EmptyState`, `ErrorState`).
- **2 Points (EXEMPLARY)**: Authentic Vietnamese domain copy with full diacritics (`enumLabels.ts`), 100% real API fields, honest `"Sắp ra mắt"` labels, and full 4-state coverage (`ListSkeleton`, `EmptyState`, `ErrorState`, Data).

---

## Evaluation Summary Table

| Criterion | Points (0-2) | Pass/Fail Assessment | Notes / Evidence |
|---|---|---|---|
| C1. Typography & Diacritics | `0-2` | PASS / FAIL | |
| C2. Role Shell, Layout & Anti-Paper | `0-2` | PASS / FAIL | |
| C3. Color, Error Separation & Contrast | `0-2` | PASS / FAIL | |
| C4. Curated Iconography & Zero Emoji | `0-2` | PASS / FAIL | |
| C5. Purposeful Motion | `0-2` | PASS / FAIL | |
| C6. Authentic Data & Anti-AI | `0-2` | PASS / FAIL | |
| **Total Score** | **/12** | **PASS (>=11) / FAIL** | **Hard Veto: Any 0 = REJECT** |
