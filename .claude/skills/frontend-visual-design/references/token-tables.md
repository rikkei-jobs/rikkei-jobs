# Rikkei Jobs Design System Token Reference Tables (Direction A)

This reference document lists verified CSS Custom Properties from `frontend/src/shared/styles/design-tokens.css` (100% token parity; zero undocumented or removed tokens).

---

## 1. Color System (Direction A: Rikkei Vivid Career)

### 1.1 Neutral Palette & 5-Level Surface Ladder

| Token Name | Light Mode Value | Dark Mode Value | Usage / Semantic Role |
|---|---|---|---|
| `--rj-color-surface-page` | `#F0F2F5` | `#0A111E` | Primary page canvas background (`Delta L* >= 4.58` vs Card) |
| `--rj-color-surface-panel` | `#E6E9EE` | `#101829` | Hero / Story panel, subtle split container |
| `--rj-color-surface-card` | `#FFFFFF` | `#182338` | Primary card surface |
| `--rj-color-surface-input` | `#F9FAFB` | `#0E1626` | Form input field inset well |
| `--rj-color-surface-elevated` | `#FFFFFF` | `#212E47` | Popovers, elevated dropdowns, modals |
| `--rj-color-surface-sticky` | `rgba(255, 255, 255, 0.94)` | `rgba(16, 24, 41, 0.94)` | Sticky `TopNav` / `MobileBottomNav` surface |
| `--rj-color-border-subtle` | `#D1D5DB` | `#26334D` | Card borders, dividers |
| `--rj-color-border-hairline` | `#E5E7EB` | `#26334D` | Inset well and dense table row hairlines |
| `--rj-color-border-interactive` | `#64748B` | `#64748B` | Form inputs, interactive borders (CR >= 3.30:1) |
| `--rj-color-text-primary` | `#182230` | `#F1F5F9` | Headings, primary body text (CR >= 14.34:1) |
| `--rj-color-text-secondary` | `#374151` | `#CBD5E1` | Secondary labels, descriptions (CR >= 10.31:1) |
| `--rj-color-text-muted` | `#525E6B` | `#94A3B8` | Timestamps, metadata (CR >= 5.90:1) |

### 1.2 Brand Palette (Rikkei Crimson Red Primary)

| Token Name | Light Mode Value | Dark Mode Value | Usage / Semantic Role |
|---|---|---|---|
| `--rj-brand-core` | `#C8161D` | `#C8161D` | Canonical Brand Crimson contract alias |
| `--rj-brand-deep` | `#A81117` | `#A81117` | Hover Brand Crimson |
| `--rj-brand-electric` | `#FF5C62` | `#FF5C62` | Dark Brand Primary literal 6-digit hex (CR `6.26:1` on `#0A111E`) |
| `--rj-brand-electric-hover` | `#FF7D82` | `#FF7D82` | Dark Brand Hover |
| `--rj-color-brand-primary` | `#C8161D` | `#FF5C62` | Primary CTAs, active indicators, section accent bar |
| `--rj-color-brand-primary-hover` | `#A81117` | `#FF7D82` | Primary CTA hover |
| `--rj-color-brand-surface` | `rgba(200, 22, 29, 0.08)` | `rgba(255, 92, 98, 0.15)` | Soft brand surface tint |
| `--rj-color-nav-active-bg` | `#FEECEF` | `#33141C` | Active navigation pill background |
| `--rj-color-nav-active-text` | `#8C0D12` | `#FF7D82` | Active navigation text & icon (CR `8.46:1` Light, `6.77:1` Dark) |
| `--rj-hero-bg` | `linear-gradient(135deg, #991116 0%, #C8161D 58%, #E02424 100%)` | `linear-gradient(135deg, #4B0B12 0%, #7A111A 60%, #991116 100%)` | Public Job Search hero banner background (white text `5.85:1`–`8.58:1`) |
| `--rj-color-focus-ring` | `#C8161D` | `#FF5C62` | `:focus-visible` 2px outline ring |
| `--rj-brand-mark` | `#C8161D` | `#C8161D` | Official `<BrandMark />` SVG background token |

### 1.3 Positive Accent & Destructive Separation

| Token Name | Light Mode Value | Dark Mode Value | Usage / Semantic Role |
|---|---|---|---|
| `--rj-color-positive-bg` | `#ECFDF5` | `rgba(52, 211, 153, 0.14)` | Salary chip & high match score background |
| `--rj-color-positive-text` | `#047857` | `#34D399` | Positive salary & match text (CR `5.48:1` Light, `8.17:1` Dark) |
| `--rj-color-positive-border` | `#A7F3D0` | `rgba(52, 211, 153, 0.3)` | Positive chip border |
| `--rj-color-positive-fill` | `#047857` | `#34D399` | Match bar, stepper & profile progress fill (CR `5.48:1` Light Card, `4.43:1` Track, `8.17:1` Dark Card) |
| `--rj-color-track-bg` | `#E5E7EB` | `#26334D` | Progress & stepper neutral track background |
| `--rj-color-accent` | `#047857` | `#34D399` | Emerald accent alias |
| `--rj-color-accent-hover` | `#065F46` | `#6EE7B7` | Emerald accent hover |
| `--rj-color-destructive-bg` | `#FFF1F2` | `rgba(253, 164, 175, 0.12)` | Outline/subtle destructive button default bg (Burgundy) |
| `--rj-color-destructive-hover-bg` | `#FFE4E6` | `rgba(253, 164, 175, 0.22)` | Destructive button hover bg |
| `--rj-color-destructive-text` | `#881337` | `#FDA4AF` | Destructive text & icon (CR `9.57:1` Light Card, `8.31:1` Dark Card) |
| `--rj-color-destructive-border` | `#881337` | `rgba(253, 164, 175, 0.55)` | Destructive button border |

### 1.4 Semantic Status Palette (Vermilion Error & Clear Functional Hues)

| Semantic Role | Text Token & Light/Dark Hex | BG Token & Light/Dark Value | Border Token & Light/Dark Value |
|---|---|---|---|
| **Success (Emerald)** | `--rj-color-status-success-text` (`#047857` / `#34D399`) | `--rj-color-status-success-bg` (`#ECFDF5` / `rgba(52,211,153,0.15)`) | `--rj-color-status-success-border` (`#A7F3D0` / `rgba(52,211,153,0.3)`) |
| **Warning (Amber)** | `--rj-color-status-warning-text` (`#92400E` / `#FBBF24`) | `--rj-color-status-warning-bg` (`#FFFBEB` / `rgba(251,191,36,0.15)`) | `--rj-color-status-warning-border` (`#FDE68A` / `rgba(251,191,36,0.3)`) |
| **Error (Vermilion)** | `--rj-color-status-danger-text` (`#B42318` / `#FCA5A5`) | `--rj-color-status-danger-bg` (`#FEF3F2` / `rgba(180,35,24,0.18)`) | `--rj-color-status-danger-border` (`#FECDCA` / `rgba(252,165,165,0.35)`) |
| **Info (Blue)** | `--rj-color-status-info-text` (`#1D4ED8` / `#60A5FA`) | `--rj-color-status-info-bg` (`#EFF6FF` / `rgba(96,165,250,0.15)`) | `--rj-color-status-info-border` (`#BFDBFE` / `rgba(96,165,250,0.3)`) |

### 1.5 Deterministic Avatar Monogram Tokens (6 Accessible Pairs)

- `--rj-avatar-0-bg`, `--rj-avatar-0-text`, `--rj-avatar-0-border`: `#FEECEF` / `#8C0D12` / `#F9C6CE` (Dark: `#33141C` / `#FF858A` / `#6B2231`)
- `--rj-avatar-1-bg`, `--rj-avatar-1-text`, `--rj-avatar-1-border`: `#ECFDF5` / `#065F46` / `#A7F3D0` (Dark: `#0B2920` / `#6EE7B7` / `#14533E`)
- `--rj-avatar-2-bg`, `--rj-avatar-2-text`, `--rj-avatar-2-border`: `#EFF6FF` / `#1E40AF` / `#BFDBFE` (Dark: `#10223D` / `#93C5FD` / `#1E3A5F`)
- `--rj-avatar-3-bg`, `--rj-avatar-3-text`, `--rj-avatar-3-border`: `#FFFBEB` / `#92400E` / `#FDE68A` (Dark: `#2B1F0B` / `#FCD34D` / `#5C3D12`)
- `--rj-avatar-4-bg`, `--rj-avatar-4-text`, `--rj-avatar-4-border`: `#F5F3FF` / `#5B21B6` / `#DDD6FE` (Dark: `#23173D` / `#C4B5FD` / `#432A73`)
- `--rj-avatar-5-bg`, `--rj-avatar-5-text`, `--rj-avatar-5-border`: `#F0FDFA` / `#115E59` / `#99F6E4` (Dark: `#0D2626` / `#5EEAD4` / `#1A4747`)

### 1.6 Dark Obsidian Auth Showcase, Hero Surface & Role Badge Borders

| Token Name | Value (Light / Dark) | Usage / Semantic Role |
|---|---|---|
| `--rj-obsidian-bg` | `linear-gradient(155deg, #0A111E 0%, #182338 65%, #33141C 100%)` | `/login` Dark Obsidian showcase container background (theme-invariant) |
| `--rj-obsidian-surface` / `--rj-obsidian-surface-solid` | `rgba(16, 24, 41, 0.78)` / `#101829` | Obsidian glass card & solid fallback surface |
| `--rj-obsidian-border` / `--rj-obsidian-border-interactive` | `#26334D` / `#64748B` | Obsidian structural & interactive borders |
| `--rj-obsidian-divider` | `rgba(148, 163, 184, 0.2)` | Obsidian internal section divider |
| `--rj-obsidian-heading` / `--rj-obsidian-text` | `#FFFFFF` / `#F1F5F9` | Obsidian high-contrast headings & primary copy |
| `--rj-obsidian-secondary` / `--rj-obsidian-muted` | `#CBD5E1` / `#94A3B8` | Obsidian supporting text & captions |
| `--rj-obsidian-badge-bg` / `-text` / `-border` | `#33141C` / `#FF7D82` / `#6B2231` | Obsidian showcase badge pill |
| `--rj-obsidian-accent` / `--rj-obsidian-radar-grid` / `--rj-obsidian-focus-halo` | `#FF5C62` / `#314260` / `rgba(255, 92, 98, 0.28)` | Obsidian radar stroke, grid & focus halo |
| `--rj-hero-surface-glass` / `--rj-hero-surface-glass-border` | `rgba(255,255,255,0.14)` / `rgba(255,255,255,0.28)` (Dark: `rgba(16,24,41,0.65)` / `rgba(255,92,98,0.32)`) | Public hero summary strip glass surface & border |
| `--rj-hero-card-bg` / `--rj-hero-card-text` / `--rj-hero-card-muted` | `#101829` / `#F8FAFC` (`#F1F5F9` Dark) / `#CBD5E1` | Public hero nested dark summary card |
| `--rj-color-role-{candidate,hr,mentor,staff,admin}-border` | `rgba(..., 0.22)` Light / `rgba(..., 0.3)` Dark | Role badge borders matching each role tint |

---

## 2. Typography Tokens (Verified in `design-tokens.css`)

```css
/* Font Families */
--rj-font-body:    'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
--rj-font-display: 'Plus Jakarta Sans', var(--rj-font-body);
--rj-font-mono:    'JetBrains Mono', 'Courier New', monospace;

/* Typography Floor Tokens (12px minimum rendered size across 87.5% desktop and 100% mobile) */
--rj-text-xs:           max(0.75rem, 12px);   /* >= 12px at both 100% and 87.5% */
--rj-text-meta-sm:      max(0.8rem, 12px);    /* >= 12px */
--rj-text-code:         max(0.8125rem, 12px); /* 13px at 100%, 12px floor at 87.5% */
--rj-text-meta-md:      max(0.825rem, 12px);  /* >= 12px */
--rj-text-meta-lg:      max(0.85rem, 12px);   /* >= 12px */
--rj-line-height-base:  1.5;                  /* Body prose >= 1.5; dense table cells 1.25 desktop-only */
--rj-density-body-text: 0.928571rem;          /* Defined inside @media (min-width: 1024px) and (pointer: fine) dense mode */
```

Use `.rj-tabular-nums` (`font-variant-numeric: tabular-nums; font-feature-settings: 'tnum' 1;`) for all scores, salaries, dates, and counters.

---

## 3. Spatial Rhythm & Radii (`rem`; `1rem = 16px` at `100%`, `14px` at `87.5%`)

```css
--rj-primitive-space-0:  0px;
--rj-primitive-space-1:  0.25rem;  /* 4px at 100% / 3.5px at 87.5% */
--rj-primitive-space-2:  0.5rem;   /* 8px / 7px */
--rj-primitive-space-3:  0.75rem;  /* 12px / 10.5px */
--rj-primitive-space-4:  1rem;     /* 16px / 14px */
--rj-primitive-space-5:  1.25rem;  /* 20px / 17.5px */
--rj-primitive-space-6:  1.5rem;   /* 24px / 21px */
--rj-primitive-space-8:  2rem;     /* 32px / 28px */
--rj-primitive-space-10: 2.5rem;   /* 40px / 35px */
--rj-primitive-space-12: 3rem;     /* 48px / 42px */
--rj-primitive-space-16: 4rem;     /* 64px / 56px */

--rj-radius-sm:   0.25rem;
--rj-radius-md:   0.375rem;
--rj-radius-lg:   0.5rem;
--rj-radius-card: 0.625rem;
--rj-radius-xl:   0.75rem;
--rj-radius-2xl:  1rem;
--rj-radius-full: 9999px;
```

---

## 4. Role-Based Density & Shell Tokens

- **Media Query Split**: Desktop tokens activate under `@media (min-width: 1024px) and (pointer: fine)` (`font-size: 87.5%`, `max-width: 1360px`). Below `1024px` and on `pointer: coarse`, root remains `100%`, container `1200px`, and touch controls stay `44px`.
- **Portal Propagation**: `html[data-vt-density="dense"]` propagates dense tokens to `document.body` portals (`Select` listbox, modals, drawers).
- **Dense-Only Token Scope (`design-tokens.css`)**: `--rj-density-table-row-height`, `--rj-density-table-cell-py`, `--rj-density-table-cell-px`, and `--rj-density-body-text` are defined **only** inside `html[data-vt-density='dense'], [data-density='dense']` under `@media (min-width: 1024px) and (pointer: fine)`.

| Property / Token | Mobile & Touch (`< 1024px` or `pointer: coarse`, `100%`) | Desktop Airy (`CANDIDATE`, `MENTOR`, `87.5%`) | Desktop Dense (`HR`, `STAFF`, `ADMIN`, `87.5%`) |
|---|---|---|---|
| Root font-size & Container | `100%` (`16px`) / `1200px` | `87.5%` (`14px`) / `1360px` | `87.5%` (`14px`) / `1360px` |
| `--rj-header-height` / `--rj-bottom-nav-height` (`3.5rem`) | `56px` / `56px` | `49px` (`TopNav` / slim header) | `49px` (console header) |
| ConsoleSidebar expanded (`--rj-sidebar-width-expanded: 17.5rem`) / collapsed (`4.5rem`) | `280px` (`17.5rem` drawer `< 768px`) / `72px` | N/A (`CANDIDATE` & Public use `TopNav` + `MobileBottomNav`; `MENTOR` uses `ConsoleSidebar`) | `245px` / `63px` |
| `--rj-density-input-height` / `--rj-density-button-height` | `2.75rem` (`44px` touch target) | `2.75rem` (`~38.5px`) | `2.428571rem` (`34px`; `.rec-table-action-btn` `2rem` = `28px`) |
| `--rj-density-card-padding` | `1.5rem` (`24px`; `.cp-card` `20px`) | `1.5rem` (`~21px`) | `1rem` (`14px`, range `12-16px`) |
| Table row height | Component rule (`.rj-density-airy th, td`: `3.5rem` = `56px`) | Component rule (`.rj-density-airy th, td`: `3.5rem` = `~49px`) | `--rj-density-table-row-height`: `2.642857rem` (`37px`; `36-38px` 1-line / `<= 44px` 2-line) |
| Table cell padding | Component rule (`1rem x 1.25rem` = `16px x 20px`) | Component rule (`1rem x 1.25rem` = `14px x 17.5px`) | `--rj-density-table-cell-py` / `px`: `0.428571rem` / `0.857143rem` (`6px` / `12px`; `4px` py on 2-line) |
| Line-height & F1 clipping headroom | `--rj-line-height-base: 1.5` | `--rj-line-height-base: 1.5` | Body `>= 1.5`; dense table cells `1.25` + F1 headroom (`padding-top: 3px; margin-top: -3px`) |
| Smallest rendered text floor | `>= 12px` (`max(rem, 12px)`) | `>= 12px` (`max(rem, 12px)`) | `>= 12px` (`max(rem, 12px)`) |
