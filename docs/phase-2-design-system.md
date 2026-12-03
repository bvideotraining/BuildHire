# BuildHire — Phase 2: Design System Specification

## 1. Design Philosophy
BuildHire uses an **Architectural Blueprint Precision** aesthetic: crisp 1px hairline borders, single-elevation card surfaces, generous structural whitespace, and high-contrast slate typography punctuated selectively by Safety Signal Orange (`#EA580C` / `#F97316`).

---

## 2. Color Tokens (60-30-10 Allocation)

### Slate Neutral Scale (60% Canvas & 30% Structural Surfaces)
- `50` `#F8FAFC` — Light canvas (`--background`)
- `100` `#F1F5F9` — Subtle surface (`--secondary`, `--muted`)
- `200` `#E2E8F0` — Hairline card & divider borders (`--border`)
- `300` `#CBD5E1` — Form input borders (`--input`)
- `400` `#94A3B8` — Dark mode muted ink (`--muted-foreground`)
- `600` `#475569` — Light mode muted ink (`--muted-foreground`)
- `800` `#1E293B` — Dark mode borders & secondary surfaces
- `900` `#0F172A` — Light mode primary ink (`--foreground`)
- `950` `#090D16` — Dark mode deep navy canvas (`--background`)

### Safety Orange Scale (10% Interactive Accent)
- `50` `#FFF7ED` / `100` `#FFEDD5` — Subtle tint & accent surface
- `500` `#F97316` — Dark mode primary CTA (`--primary`)
- `600` `#EA580C` — Light mode primary CTA (`--primary`) & focus ring (`--ring`)
- `700` `#C2410C` — Hover/pressed state

### Semantic Status Tokens (Always Paired with Icons/Labels)
- **Success**: `#16A34A` (light) / `#4ADE80` (dark) — Verified employer/cert, passed knockout, hired
- **Warning**: `#D97706` (light) / `#FBBF24` (dark) — Expiring OSHA/NEBOSH ticket, urgent role
- **Destructive**: `#DC2626` (light) / `#EF4444` (dark) — Validation error, expired credential, archive/delete
- **Blueprint Steel**: `#1E3A8A` (light) / `#38BDF8` (dark) — Technical links & featured markers

---

## 3. Typography Tokens (EN + AR RTL)
- **Display**: `Outfit` (EN) paired with `IBM Plex Sans Arabic` (AR) — `clamp(2.25rem, 4vw, 3.5rem)` hero, `24px–32px` section headings, `text-wrap: balance`.
- **Body UI**: `Plus Jakarta Sans` (EN) paired with `IBM Plex Sans Arabic` (AR) — `15px–16px`, `line-height: 1.6`.
- **Tabular / Technical**: `JetBrains Mono` (`tabular-nums`) — salaries, license numbers, test countdown timers, match percentages, and data tables.

---

## 4. shadcn/ui Component Inventory (`src/components/ui/`)
- **`Button`** (`button.tsx`): `cva` variants (`default`, `secondary`, `outline`, `ghost`, `steel`, `destructive`, `link`) and sizes (`sm` 36px, `default` 40px, `lg` 44px, `icon`).
- **`Form Controls`** (`form-controls.tsx`): `Label`, `Input`, `Textarea`, `Select`, `Checkbox`, `Switch` with `error` variant, `focus-visible` ring, and RTL logical transitions (`ltr:translate-x-5 rtl:-translate-x-5`).
- **`Card & StatusMarker`** (`card.tsx`): Single-elevation containers (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`) and crisp `rounded-sm` `StatusMarker` (`verified`, `urgent`, `featured`, `danger`, `neutral`) avoiding candy-pill clutter.
- **`Data & Feedback`** (`feedback-data.tsx`): `Table`, `Skeleton`, `EmptyState`, `Dialog` (Escape key + ARIA modal), and `ToastStack`.

---

## 5. LTR & RTL Layout Grid Patterns
- **12-Column Discovery Grid**: `max-w-7xl` container with 4-column sticky filter rail (`lg:col-span-4`) and 8-column job/talent feed (`lg:col-span-8`).
- **2-Column Sticky Apply Split**: 8-column structured job post paired with 4-column sticky Apply & Social Share card (`lg:col-span-4`), keeping mobile sticky bars `<= 15%` viewport height.
- **Sidebar SaaS Workspace**: `260px` / `3-col` start-aligned rail (`border-e` instead of `border-r`) that automatically mirrors from left (LTR) to right (RTL) when `dir="rtl"` is active.
