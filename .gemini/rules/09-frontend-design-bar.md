# 09 — Frontend Design Bar and Anti-AI Visual Standards

## 1. Core Principles

Deliver human-crafted, vivid, enterprise-grade user interfaces following **Direction A ("Rikkei Vivid Career")**.
Eliminate both generic AI-generated templates and flat "paper document" styling (pale bordered boxes without surface separation or hierarchy).
Implement design tokens, typography, role-based shells, and motion calibrated specifically for the Rikkei Jobs platform.

## 2. Forbidden Visual Patterns (Anti-Paper & Anti-AI Prohibitions)

Strictly forbid the following patterns across all frontend components and stylesheets:

- FORBIDDEN Emojis in UI: Never use emojis as icons, avatars, status badges, section headers, or button labels. Every visual glyph must render through `<Icon name=... />`.
- FORBIDDEN Raw Stock Icon Packs: Never drop default Lucide, Heroicons, or FontAwesome SVG sets directly into pages without curation in `frontend/src/shared/components/Icon.tsx`.
- FORBIDDEN Raw Color Literals & Check 9 Guard: Never hardcode raw color literals (hex `#...`, `rgb()`, `hsl()`) outside `frontend/src/shared/styles/design-tokens.css` (Check 9). All colors must consume `--rj-*` CSS variables.
- FORBIDDEN "Paper UI" & Generic AI Visual Tropes:
  - Flat white bordered boxes on pale backgrounds lacking tonal separation (`Delta L* >= 4.0`) or `--rj-shadow-1` elevation, > 2 nested bordered box levels, or dead/invented controls.
  - Purple-to-blue gradient headers (`linear-gradient(135deg, #6366f1, #a855f7)`), uncalibrated frosted glass (`backdrop-filter: blur()` on content cards), or heavy neon drop shadows.
  - Default Tailwind/Material color scales or the retired blue palette; UI must use **Direction A Rikkei Crimson** (`--rj-brand-core #C8161D` Light / `--rj-brand-electric #FF5C62` Dark), calibrated surfaces (`#F0F2F5`/`#FFFFFF` Light, `#0A111E`/`#101829`/`#182338`/`#0E1626`/`#212E47` Dark), Emerald positive figures (`#047857` / `#34D399`), Vermilion errors (`#B42318` / `#FCA5A5` + icon + border + `"Lỗi:"`), and Burgundy outline/subtle destructive actions (`#881337` / `#FDA4AF`).
  - Large saturated red areas behind body prose: reserve red for primary CTAs, active navigation, section accent bars, and `:focus-visible` rings.
  - `<BrandMark />` at `frontend/src/shared/components/BrandMark.tsx` must source its fills from `--rj-brand-mark` and `--rj-brand-mark-bars`.
- FORBIDDEN Motion Gimmicks:
  - Bouncing, jiggling, shaking animations (`@keyframes bounce`).
  - Arbitrary full-page fade-in-up transitions that disrupt reading flow or animate layout properties (`width`, `height`, `top`, `left`).

## 3. Required Design System Standards

Adhere strictly to the design specifications in `docs/design/DESIGN_SYSTEM.md`:

- Curated Icon System: Unified `<Icon name=... />` component on a 24px grid (`viewBox="0 0 24 24"`), uniform 2px stroke (`stroke-width="2"`), rounded caps/joins, `stroke="currentColor"`, `fill="none"`, zero emojis, and automatic `aria-hidden="true"` or `aria-label`.
- Deliberate Tripartite Typography:
  - Display & Section Headers: Plus Jakarta Sans (SIL OFL 1.1).
  - Body Copy & General UI: Be Vietnam Pro (SIL OFL 1.1).
  - Code & Tabular Metrics: JetBrains Mono (SIL OFL 1.1) with `font-variant-numeric: tabular-nums`.
  - Vietnamese Diacritics, `>= 12px` SVG/Stepper Floor & F1 Headroom: Enforce `line-height >= 1.5` for body copy, `12px` minimum rendered text (`max(rem, 12px)` floor tokens, `.rec-card-stepper-node >= 12px`, and `UsageChart` `.ai-usage-chart text` `>= 12px` base / `14px` desktop with zero `< 12px` `@container` downscaling), and vertical padding >= 8px on airy surfaces (`100%` root). Exception: ONLY dense table cells (`html[data-vt-density="dense"]` / `[data-density="dense"]`) under `@media (min-width: 1024px) and (pointer: fine)` may use `line-height: 1.25` (keeping 1-line rows `36-38px` and 2-line rows `<= 44px`). Every clipping text element (`overflow: hidden` or `clip`) under the desktop query that clips or has `line-height < 1.5` (`.rj-cell-ellipsis`, `.rj-cell-clamp-2`, `.rec-cell-ellipsis`, `.ds-cell-ellipsis`, `.rj-sidebar:not(.is-collapsed) .rj-role-nav-label`, `.rj-select-value`) MUST include F1 headroom (`padding-top: 3px; margin-top: -3px;`, plus `padding-bottom: 2px; margin-bottom: -2px;` on 1-line ellipsis or `0` on 2-line `-webkit-line-clamp: 2`) so `ĐỖ THỊ MỸ`, `Ể Ỗ Ễ Ặ Ự Ỵ`, and `gjpqy ỵ ặ` never clip.
- Role-Based Shell & Density Differentiation (`D2`, `D6`):
  - **Public & `CANDIDATE` Shell (Option 1)**: Public Job Search (`/`, `/jobs`, `/jobs/:jobId`) and `CANDIDATE` views render horizontal sticky `TopNav` on desktop (`>= 1024px`, no left sidebar) + `MobileBottomNav` (`56px`, 4 core tabs + `"Thêm"`) and focus-trapped `MobileDrawer` below `1024px` (`scroll-padding-bottom >= 4.5rem`). Public hero banners consume `--rj-hero-bg` (`linear-gradient(135deg, #991116 0%, #c8161d 58%, #e02424 100%)` Light / `linear-gradient(135deg, #4b0b12 0%, #7a111a 60%, #991116 100%)` Dark) with high-contrast white text (`>= 5.85:1`); `/login` uses Dark Obsidian showcase tokens (`--rj-obsidian-*`) and centered workflow routes use `.rj-workflow-shell` + `.rj-auth-stepper*`; `/403` uses `.rj-diagnostic-strip`; progress/match bars consume `--rj-color-positive-fill` (`#047857` / `#34D399`) on `--rj-color-track-bg` (`#e5e7eb` / `#26334d`). Shared modals, tabs, grids, drawers, tables, and Part 2 console workspaces consume unified `.rj-dialog*`, `.rj-tabs`, `.rj-data-table*`, `.rj-metrics-strip`, `.rj-facts-grid`, `.rj-grid-8-4`, `.rj-drawer*`, `.rj-cmd-header*`, `.rj-kpi-ribbon`, `.rj-docked-panel*`, `.rj-docked-tabs`, `.rj-docked-toolbar`, `.rj-sticky-bar`, `.rj-split-*`, and `.rj-inspector-rail` in a single production CSS bundle (target `<= 31.5 kB` gzip without deleting rendered CSS rules; entry JS `<= 105 kB` gzip).
  - **Management Console Shell (`HR`, `STAFF`, `MENTOR`, `ADMIN`)**: Collapsible `ConsoleSidebar` (`--rj-sidebar-width-expanded: 17.5rem` / `--rj-sidebar-width-collapsed: 4.5rem`, drawer `< 768px`, `--rj-density-nav-item-min-h: 2.75rem` `44px` under `<= 1023px` / `pointer: coarse`) preserving full Vietnamese labels without truncation and 0px inner table scroll at `1440px` / `1536px`, leading with `.rj-cmd-header` + `.rj-kpi-ribbon` instead of stacked welcome heroes.
  - **Desktop Fine-Pointer (`@media (min-width: 1024px) and (pointer: fine)`)**: Root scales to `87.5%` (`1rem = 14px`), container caps at `1360px`, text enforces `12px` floor. `CANDIDATE`/`MENTOR` Airy (`~38.5px` controls, `14px` body, `~21px` card padding); `HR`/`STAFF`/`ADMIN` Dense (`34px` controls, `28px` `.rec-table-action-btn` exception, `36-38px` 1-line / `<= 44px` 2-line rows, `14px` card padding, `13-14px` text).
  - **Mobile & Touch Preservation (`< 1024px` or `pointer: coarse`)**: Root stays `100%`, container `1200px`, touch targets `>= 44x44px` (`>= 24x24px` on desktop fine-pointer).
- Purpose-Based Motion Budgets & Showcase Tier:
  - Micro-interactions `<= 150ms`; tooltips/popovers `<= 200ms`; dialogs/drawers/sidebar `<= 300ms`; dense entrance `<= 400ms` (micro `<= 150ms`); View Transitions & circular theme reveal `<= 600ms`; Showcase page/auth entrance & data-viz `<= 800ms`.
  - `/login` Hero WCAG 2.2.2 Exception (`UIUX-radar`): Visible Pause button omitted; `.rj-story-ambient` runs 1-shot `<= 5s`; `CompetencyRadarVisual` auto-cycle (`--rj-radar-cycle: 4000ms`, highlight `<= 400ms`) pauses on hover/focus/`document.hidden`, holds `8s` on click, resumes on `Escape`, stops after 3 rounds (18 steps ~72s), and disables under `prefers-reduced-motion: reduce` (`100ms` cross-fade + `0.001ms` duration guard). Any other loop `> 5s` requires a visible Pause/Play toggle (`aria-pressed`).
  - Compositor-only (`transform`, `opacity`, measured `clip-path`), `CLS = 0`, portals via `createPortal(..., document.body)` with `useScrollLock`.

## 4. Scored Anti-AI & Anti-Paper Review Rubric

Evaluate every page and component against this 12-point rubric (6 criteria scored 0 to 2 points each; >= 11/12 required; any 0 = Hard Veto):

1. Typography & Vietnamese Diacritics (0-2): Self-hosted Plus Jakarta Sans / Be Vietnam Pro / JetBrains Mono, `line-height >= 1.5` body (dense cell `1.25` + F1 headroom), `>= 12px` floor, `tabular-nums`.
2. Role Shell, Layout & Anti-Paper Discipline (0-2): `TopNav` + `MobileBottomNav`/`MobileDrawer` for Public & Candidate vs `ConsoleSidebar` (`17.5rem`) for Console roles; `<= 2` box nesting levels; `Delta L* >= 4.0` + `--rj-shadow-1`; top-aligned filters; zero horizontal overflow (`375`–`1920px`).
3. Color Palette, Error Separation & WCAG 2.2 AA Contrast (0-2): Direction A Red (`#C8161D`/`#FF5C62`) used with restraint, Emerald positive figures, Vermilion error (`#B42318`/`#FCA5A5` + icon + `"Lỗi:"`) distinct from Burgundy destructive (`#881337`/`#FDA4AF`), `compute-contrast.mjs` 100% PASS.
4. Curated Iconography & Zero Emoji (0-2): 100% `<Icon name=... />` on 24px grid with 2px round stroke; zero emojis anywhere.
5. Purposeful Motion & Restraint (0-2): Compositor-only, `linear()` springs, Rule 09 & Showcase budgets, `CLS = 0`, `prefers-reduced-motion` `100ms` cross-fade / `0.001ms` fallback.
6. Authentic Domain Data & Copy (0-2): Full Vietnamese diacritics, `enumLabels.ts` labels, real API data only (`CompanyAvatar` monograms, visible `missingSkills`, honest `Sắp ra mắt`, zero dead controls or leaked DTOs).

## 5. Verification Commands

```bash
npm run lint --prefix frontend
npm run build --prefix frontend
node scripts/compute-contrast.mjs
```
