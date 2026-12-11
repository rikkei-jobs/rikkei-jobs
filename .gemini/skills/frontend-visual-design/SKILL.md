---
name: frontend-visual-design
description: Use when styling frontend components, designing page layouts, defining design tokens, or ensuring UI conforms to the project design system and anti-AI look bar.
---

# Frontend Visual Design Standards & Anti-AI / Anti-Paper Bar

## 1. Overview

This skill establishes the production-grade visual design standards and strict Anti-Paper / Anti-AI Look Bar for **Direction A ("Rikkei Vivid Career")** on the Rikkei Jobs platform. The application serves public visitors and five authenticated roles across two role-appropriate topologies: Candidates (`CANDIDATE`) & Public (`TopNav` + `MobileBottomNav` + `MobileDrawer`), and Operational/Academic Console roles (`HR`, `MENTOR`, `STAFF`, `ADMIN` with `ConsoleSidebar`).

Core design tenets:

- Implementation of semantic design tokens: **Direction A Rikkei Crimson** primary brand (`--rj-brand-core #C8161D` Light / `--rj-brand-electric #FF5C62` Dark, used with restraint), positive Emerald figures (`#047857` / `#34D399`), hue-shifted Vermilion error (`#B42318` / `#FCA5A5` + icon + `"Lỗi:"` + border), outline/subtle Burgundy destructive actions (`#881337` / `#FDA4AF`), calibrated light surfaces (`#F0F2F5` canvas, `#E6E9EE` panel, `#FFFFFF` card, `#F9FAFB` field inset) and tonal dark elevation (`#0A111E` canvas, `#101829` panel, `#182338` card, `#0E1626` input, `#212E47` elevated), all mathematically verified via `scripts/compute-contrast.mjs`.
- Comprehensive Vietnamese typography support utilizing deliberate pairing (`Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono`), validated diacritics rendering with F1 clipping headroom, `>= 12px` floor, and `tabular-nums`.
- Role-based shell & density segregation: Option 1 Public Job Search (`/`, `/jobs`, `/jobs/:jobId`) + vivid recruitment cards & Airy density for `CANDIDATE`/`MENTOR` vs modern `ConsoleSidebar` (`17.5rem`) & Dense tabular density for `HR`/`STAFF`/`ADMIN`.
- Anti-Paper surface hierarchy: `<= 2` box nesting levels, `Delta L* >= 4.0` canvas-to-card separation + `--rj-shadow-1` elevation, top-aligned filter grids, and zero invented content or dead controls.
- Rigorous Anti-AI & Anti-Paper Visual Review Rubric scored across six criteria (0 to 2 points each, minimum 11/12 points with Hard Veto on any 0 score).
- Concrete token reference tables: see [token-tables.md](references/token-tables.md).
- Scored Anti-AI & Anti-Paper Rubric checklist: see [anti-ai-rubric.md](references/anti-ai-rubric.md).
- Multi-breakpoint screenshot inspection protocol: see [screenshot-protocol.md](references/screenshot-protocol.md).

## 2. When to Use / When NOT to Use

### When to Use

- Styling new or existing React components, page templates, and role-based navigation shells (`TopNav`, `MobileBottomNav`, `MobileDrawer`, `ConsoleSidebar`).
- Establishing or updating CSS custom properties (color roles, typography scales, elevation shadows, spatial rhythm) in `frontend/src/shared/styles/design-tokens.css` and `frontend/src/shared/styles/components.css`.
- Implementing responsive adaptations across standardized viewports (`375px`, `768px`, `1024px`, `1440px`, `1536x730`, `1920px`).
- Performing pre-delivery visual design audits using the Anti-AI & Anti-Paper Scored Rubric.

### When NOT to Use

- Implementing micro-interactions, page route transitions, or spring physics -> Use `frontend-motion-design`.
- Designing geometric SVG paths or icon components -> Use `frontend-iconography`.
- Auditing keyboard tab order, focus restoration, or ARIA tree structure -> Use `frontend-accessibility-audit`.

## 3. Step-by-Step Process

### Step 1: Establish Persona Context, Shell Topology & Role Density

1. Identify the target audience, shell topology, and pointer/viewport tier:
   - **Public & `CANDIDATE` Shell (`D2`)**: Render horizontal sticky `TopNav` on desktop (`>= 1024px`, zero left sidebar) across Public Job Search (`/`, `/jobs`, `/jobs/:jobId`) and `CANDIDATE` routes, plus `MobileBottomNav` (`56px`, 4 tabs + `"Thêm"`) and focus-trapped `MobileDrawer` below `1024px` (`scroll-padding-bottom >= 4.5rem`).
   - **Console Shell (`HR`, `STAFF`, `MENTOR`, `ADMIN`)**: Render collapsible `ConsoleSidebar` (`--rj-sidebar-width-expanded: 17.5rem`, `--rj-sidebar-width-collapsed: 4.5rem`, slide-over drawer `< 768px`) so long Vietnamese labels + `"Sắp ra mắt"` never truncate and Staff/HR dense tables have 0px inner scroll at `1440px`/`1536px`. Lead console workspaces with `.rj-cmd-header*` + `.rj-kpi-ribbon` instead of stacked welcome heroes.
   - **Desktop Fine-Pointer Scaling (`@media (min-width: 1024px) and (pointer: fine)`)**: Root scales to `87.5%` (`1rem = 14px`), content container widens to `1360px` (`max-width: 1360px`), header renders at `49px` (`3.5rem`), and all text enforces a `12px` floor via `max(rem, 12px)` tokens (plus `.rec-card-stepper-node >= 12px` and `UsageChart` `.ai-usage-chart text` `14px` desktop / `12px` base with zero `< 12px` `@container` downscaling).
   - **Candidate & Mentor Views (`CANDIDATE`, `MENTOR`)**: Apply **Airy Density** (`~38.5px` controls, `14px` body text, `~21px` card padding, `~49px` row height on desktop `87.5%`).
   - **Operational Views (`ADMIN`, `HR`, `STAFF`)**: Apply **Dense Density** (propagated to `document.body` portals via `html[data-vt-density="dense"]`: `34px` controls, `28px` `.rec-table-action-btn` exception, `36-38px` 1-line / `<= 44px` 2-line rows, `14px` card padding, `13-14px` text). Dense table cells under this desktop query are the sole exception permitted `line-height: 1.25` (body copy remains `>= 1.5`), and clipping text boxes (`overflow: hidden`/`clip`) MUST apply F1 headroom (`padding-top: 3px; margin-top: -3px;`).
   - **Mobile & Touch Preservation (`< 1024px` or `pointer: coarse`)**: Root stays `100%` (`1rem = 16px`), container `1200px`, header `56px`, touch targets `>= 44x44px` (`44px` controls, including `<= 1023px` console sidebar nav links `--rj-density-nav-item-min-h: 2.75rem` covering `768px` collapsed rails; `.rj-input`/`.rj-select` stay `0.9375rem`).
2. Cross-reference density and color tokens in [token-tables.md](references/token-tables.md).

### Step 2: Bind Direction A Semantic Tokens & Calculate Contrast

1. Reference ONLY verified tokens from `frontend/src/shared/styles/design-tokens.css` and [token-tables.md](references/token-tables.md):
   - Brand Primary (Restrained): `--rj-brand-core` (`#C8161D` Light, CR `5.85:1` on `#FFFFFF`) / `--rj-brand-electric` (`#FF5C62` Dark, CR `6.26:1` on `#0A111E`, `5.21:1` on `#182338`) + `<BrandMark />` (`--rj-brand-mark`). Never flood large areas behind body text with saturated red.
   - Positive Accent (Salary & Match Score): Emerald `--rj-color-positive-text` (`#047857` Light / `#34D399` Dark).
   - Error vs Destructive Separation: Error Vermilion (`--rj-color-status-danger-text`: `#B42318` Light / `#FCA5A5` Dark) paired with `<Icon name="alert-circle" />`, `3px` accent border, and `"Lỗi:"` prefix; Destructive Burgundy (`--rj-color-destructive-text`: `#881337` Light / `#FDA4AF` Dark) in outline/subtle `.rj-btn-destructive` treatment.
   - Light Surfaces: Canvas `#F0F2F5`, hero panel `#E6E9EE`, card `#FFFFFF`, field inset `#F9FAFB`, primary text `#182230` (CR `16.03:1`), secondary text `#374151` (CR `10.31:1`), muted `#525E6B` (CR `6.62:1`).
   - Dark Surfaces: Canvas `#0A111E`, hero panel `#101829`, card `#182338`, field inset `#0E1626`, elevated `#212E47`, primary text `#F1F5F9` (CR `14.34:1`), secondary text `#CBD5E1` (CR `10.58:1`), muted `#94A3B8` (CR `6.13:1`).
2. Compute mathematical contrast ratios $(L_1 + 0.05) / (L_2 + 0.05)$ and run `node scripts/compute-contrast.mjs` (`>= 4.5:1` body text, `>= 3.0:1` large text and UI controls, `Delta L* >= 4.0` canvas-to-card).

### Step 3: Configure Vietnamese Typography & Tabular Numerics

1. Rely strictly on self-hosted fonts (`Plus Jakarta Sans`, `Be Vietnam Pro`, `JetBrains Mono`); never load remote Google Fonts CDN endpoints.
2. Verify complex Vietnamese diacritics (`ĐỖ THỊ MỸ`, `Ể Ỗ Ễ Ặ Ự Ỵ`, `gjpqy ỵ ặ`) across all heading and table levels: keep `line-height >= 1.5` for body copy (restrict `line-height: 1.25` strictly to dense table cells under `@media (min-width: 1024px) and (pointer: fine)`), and add F1 clipping headroom (`padding-top: 3px; margin-top: -3px;`, plus `padding-bottom: 2px; margin-bottom: -2px;` on 1-line ellipsis or `0` on 2-line `-webkit-line-clamp: 2`) on every `overflow: hidden`/`clip` text box.
3. Enforce tabular numeric rendering (`.rj-tabular-nums` / `font-variant-numeric: tabular-nums`) for all scores, salaries, counts, and timestamps.

### Step 4: Construct Vivid, Anti-Paper Layouts & Spatial Rhythm

1. Reject flat bordered paper boxes and generic 3-column template symmetry: separate page canvas (`#F0F2F5`/`#0A111E`) from cards (`#FFFFFF`/`#182338`) via `Delta L* >= 4.0` + `--rj-shadow-1`, cap box nesting at `<= 2` levels, highlight one clear primary CTA per view/group, and use top-aligned filter grids (`.rj-filter-bar` with `align-items: start`) so inline validation errors never shift neighboring inputs out of alignment.
2. Pair `PageHeader`, `SectionTitle` (4px left brand accent bar), `CompanyAvatar` / `UserAvatar` monograms, `SalaryChip`, `MatchScoreBadge`, `ListSkeleton`, `EmptyState`, `ErrorState`, and `Pagination` with unified CSS primitives (`.rj-dialog*`, `.rj-metrics-strip`, `.rj-facts-grid`, `.rj-grid-8-4`, `.rj-drawer*`, `.rj-tabs`, `.rj-data-table*`, `.rj-cmd-header*`, `.rj-kpi-ribbon`, `.rj-docked-panel*`, `.rj-docked-tabs`, `.rj-docked-toolbar`, `.rj-sticky-bar`, `.rj-split-*`, `.rj-inspector-rail`, `.rj-workflow-shell`, `.rj-diagnostic-*`, `.rj-auth-stepper*` in `components.css`, bundled into a single CSS chunk targeting `<= 31.5 kB` gzip without deleting active rendered CSS rules; entry JS `<= 105 kB` gzip) and `--rj-obsidian-*` auth showcase tokens consistently across roles.
3. Constrain all spacing to the 4px base rhythm scale (`--rj-primitive-space-1` to `-16`).

### Step 5: Draft Authentic Role-Centered Copy & Real-Data Discipline (`D3`, `D4`)

1. Write from the user's perspective in authentic Vietnamese with full diacritics; forbid internal jargon (`ASVS`, `RBAC`, `TTL`, `JWT`, DTO names) or invented statistics/companies/logos.
2. Render strictly real API fields (e.g., show `missingSkills` openly alongside `score` on recommendations; never fabricate a match score on Job Detail where `JobDetail` DTO has none; mark genuine unimplemented items honestly as `Sắp ra mắt`).
3. Pair route-level `React.lazy` + `<Suspense>` (`lazyRoute` + `preloadRouteForPath`) with upfront geometric reservation (`font-display: optional`, `.rj-metric-slot`, keyed containers) so `CLS === 0`.

### Step 6: Verify Multi-Breakpoint Responsiveness

1. Validate layouts across `375px`, `768px`, `1024px`, `1440px`, `1536x730`, and `1920px` in Light and Dark modes following [screenshot-protocol.md](references/screenshot-protocol.md).
2. Assert `document.documentElement.scrollWidth <= document.documentElement.clientWidth` at every width.
3. Enforce the overlay layering and root scroll-lock contract (`docs/design/DESIGN_SYSTEM.md` section 14.5): portal modal dialogs, `MobileDrawer`, and `Select` listboxes via `createPortal(..., document.body)` with `--rj-z-*` semantic tokens and `useScrollLock` (`html[data-scroll-locked="true"]`).

### Step 7: Score Against the Anti-AI & Anti-Paper Review Rubric

Evaluate the view against the 6 criteria in [anti-ai-rubric.md](references/anti-ai-rubric.md) (`>= 11/12` points, Hard Veto on any 0 score).

## 4. Iron Laws

- **Law 1: Total Ban on Emojis.** Emojis are strictly forbidden in UI components, display text, docs-in-UI, test IDs, and placeholders. Every visual glyph must render through `<Icon />`.
- **Law 2: Anti-Paper & Anti-AI Restraint.** Flat paper-on-paper boxes lacking tonal contrast, > 2 nested box levels, purple-to-blue gradients, uncalibrated frosted glass, large saturated red prose backgrounds, and dead/invented controls are strictly forbidden.
- **Law 3: Mathematical Contrast & Error Separation.** Contrast (`>= 4.5:1` text, `>= 3.0:1` UI, `Delta L* >= 4.0` canvas-to-card) must pass `node scripts/compute-contrast.mjs`, with Vermilion error and Burgundy destructive states visually and non-color separated from Brand Red.
- **Law 4: Hard Veto Compliance.** Deliveries with any 0 score on the Anti-AI Rubric are rejected immediately.

## 5. Red Flags

- Any emoji characters in JSX, CSS, or documentation.
- Unintentional horizontal overflow (`scrollWidth > clientWidth`) on `375px` or clipped filter/nav labels (`"Tài khoản doanh nghiệp"`, `"Ghép thực tập"`).
- Rendering `aside.rj-sidebar` for `CANDIDATE` or hiding `missingSkills` / fabricating `score` on Job Detail.
- Raw hex/rgb/hsl literals outside `design-tokens.css` (Check 9 violation) or missing F1 headroom on clipping boxes.

## 6. Rationalization Table

| Excuse | Technical Reality |
|---|---|
| "Adding an emoji to the button makes it friendlier." | Emojis degrade enterprise credibility and render inconsistently across OSes. Rikkei Jobs requires curated `<Icon />` SVG iconography. |
| "Flat white cards with 1px gray borders on a pale page are clean enough." | Without `Delta L* >= 4.0` surface separation, `--rj-shadow-1`, avatar marks, and CTA hierarchy, the UI reads like a flat paper form. |
| "Using the same red for Brand CTA, errors, and delete buttons saves tokens." | Collapsing semantic states into one red violates WCAG 1.4.1 and Decision D1. Use Crimson for Brand CTA, Vermilion + icon + `"Lỗi:"` for errors, and Burgundy outline for destructive actions. |

## 7. Verification Checklist

- [ ] `node scripts/compute-contrast.mjs` passes all color pairs and surface/border invariants in Light and Dark themes.
- [ ] `node scripts/validate-agent-config.mjs` passes Check 9 (zero raw color literals outside `design-tokens.css`).
- [ ] Vietnamese tone marks render cleanly without clipping across headings, tabs, sidebar, and dense tables.
- [ ] Multi-breakpoint check (`375px`, `768px`, `1024px`, `1440px`, `1536x730`, `1920px`) passes with `scrollWidth <= clientWidth`.
- [ ] Anti-AI & Anti-Paper Scored Rubric achieves `>= 11/12` with zero `0` scores.

## 8. Rikkei Jobs Specifics

- Design system reference document: `docs/design/DESIGN_SYSTEM.md`.
- Token tables: [references/token-tables.md](references/token-tables.md).
- Anti-AI & Anti-Paper rubric: [references/anti-ai-rubric.md](references/anti-ai-rubric.md).
- Screenshot review protocol: [references/screenshot-protocol.md](references/screenshot-protocol.md).
- Stylesheets & primitives: `frontend/src/shared/styles/design-tokens.css`, `frontend/src/shared/styles/components.css`, `frontend/src/index.css`, `frontend/src/App.css`.
- Shared & shell components: `frontend/src/features/identity/components/SharedAppLayout.tsx`, `AuthEditorialLayout.tsx`, `CompetencyRadarVisual.tsx`, `frontend/src/shared/components/Avatar.tsx`, `SalaryChip.tsx`, `MatchScoreBadge.tsx`, `PageHeader.tsx`, `SectionTitle.tsx`, `ListSkeleton.tsx`, `EmptyState.tsx`, `ErrorState.tsx`, `Pagination.tsx`, `ThemeSwitch.tsx`, `Select.tsx`.
- Verification commands:

```bash
cd frontend
npm run lint
npm run build
```
