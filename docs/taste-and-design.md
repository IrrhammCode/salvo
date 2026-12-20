# 02 · Salvo Visual Taste, Style & Design System Bible

> **Aesthetic Thesis:** *Swiss Editorial Modernism 2.0 meets Linear/Raycast operational precision on warm alabaster paper.* Salvo should feel like a sharp **Financial Times briefing wired to an ultra-fast Bloomberg telemetry bar** — never like a hackathon AI wrapper.

This document is the authoritative design contract for both humans and **Nexus-routed open coding models**. Follow every token and ban rule literally.

---

## 1. The 5 Design Taste Pillars

1. **Typography Carries Hierarchy Alone:** If a section needs a neon glow, giant gradient badge, or floating emoji to explain what's important, the typography has failed. Contrast comes from weight, scale, uppercase monospace tracking, and crisp 1px hairlines.
2. **Warm Paper + Deep Ink + ONE Accent:** Cold clinical white (`#FFFFFF` everywhere) feels generic; dark-mode purple glows scream *"AI slop."* Salvo uses warm alabaster canvas (`#FAFAF8`), pure white elevated cards (`#FFFFFF`), hairline stone borders (`#E6E4DE`), deep ink (`#111110`), and **one decisive brand accent**: Signal Vermilion (`#E54D1F`).
3. **Editorial Restraint, Product First:** `/` is a crisp **Swiss Editorial Landing Page** — Linear/Resend discipline, not a marketing template: slim header, one decisive editorial headline above the fold on a 13" laptop (1280×800), an honest architecture proof strip, three static product-anatomy cards, and a 1-click demo access band. Zero fake social proof, zero pricing tiers, zero hype. `/login` is a centered 1-click demo account chooser. `/app` is the real product as a **single-page Signal Flow workspace**: a cold visit auto-selects the default demo profile and lands on one scrollable page — hero KPIs, a 5-node pipeline canvas, the live Researcher engine, account node cards with outreach status chains, the weekly plan board, saved batches, and settings — connected by a slim sticky section jump bar instead of tabs.
4. **Motion Only Serves State & Speed:** Zero decorative background animations, zero hover bounce gimmicks. Motion is crisp and purposeful: staggered hero fade-up, scroll reveals, route/drawer/modal transitions, subtle card hover lift, animated pipeline graph (circular nodes, curved SVG edges, travelling signal pulses) and animated score rings, live streaming telemetry (`tabular-nums` timer + token counter + pulsing LIVE indicator), and interactive evidence highlighting (`[[sig:N]]`). All motion respects `prefers-reduced-motion`.
5. **High-Density Clarity via Progressive Disclosure:** Show clean scannable summaries in the 10-row matrix (`Company`, `Verdict`, `Score + Mini Equation`, `Top Evidence Quote`), and reveal full depth (4-component score breakdown, 3-touch cadence, interactive evidence chain, honesty checklist) cleanly in the sticky right-hand Inspector.

---

## 2. Exact Color Token System

Defined in [globals.css](../src/app/globals.css). **Never invent ad-hoc hex colors or purple/blue gradients.**

| Token | Hex | Tailwind Class | Exact Usage Role |
|---|---|---|---|
| `--color-canvas` | `#FAFAF8` | `bg-canvas` | Page background, recessed input wells, secondary button fills, header/footer surface |
| `--color-surface` | `#FFFFFF` | `bg-surface` | Primary cards, matrix rows, inspector panel, elevated active tabs |
| `--color-surface-subtle` | `#F4F3EF` | `bg-surface-subtle` | Progress bar tracks, source pills (`HOMEPAGE`, `PRICING`), Skip column background |
| `--color-ink` | `#111110` | `text-ink` / `bg-ink` | Primary headings, body copy, Verdict dark masthead bar, primary active pills, Export CTA |
| `--color-ink-muted` | `#5C5B57` | `text-ink-muted` | Descriptions, reasons, email metadata, secondary labels |
| `--color-ink-subtle` | `#75736D` | `text-ink-subtle` | Domain captions, timestamps, latency telemetry, placeholders, uppercase section headers |
| `--color-border` | `#E6E4DE` | `border-border` | Default 1px card borders, table dividers, input borders |
| `--color-border-strong` | `#D3D0C8` | `border-border-strong` | Hover borders, secondary control outlines, dashed empty-state borders |
| `--color-accent` | `#E54D1F` | `bg-accent` / `text-accent` | **Single brand accent:** Primary Run CTA, active evidence highlight pill, LIVE dot, compression readout, preset tag |
| `--color-accent-hover` | `#CC3F15` | `hover:bg-accent-hover` | Primary CTA hover state |
| `--color-accent-soft` | `#FFF2ED` | `bg-accent-soft` | Selected row tint, unpinned `[[sig:N]]` highlight fill, Compression HUD card tint, Local Memory banner |
| `--color-accent-border` | `#F9C8B8` | `border-accent-border` | Accent-tinted card borders (Compression HUD, selected preset pill, Local Memory strip) |

### Semantic Status Palette (Strictly Functional — Never Decorative)
- **Contact / Pass / Connected:** `emerald-50` fill · `emerald-200` border · `emerald-800` text · `emerald-600` bar
- **Consider / Warning / Crawl Blocked:** `amber-50` fill · `amber-200` border · `amber-800`/`amber-900` text · `amber-500` bar
- **Skip / Disqualified / Missing Signal:** `stone-100` fill · `stone-300` border · `stone-700` text · `stone-400` bar
- **Hard Error:** `red-50` fill · `red-200` border · `red-800`/`red-900` text

---

## 3. Typography & Rhythm Specification

Loaded via `next/font/google` in [layout.tsx](../src/app/layout.tsx):
- **Display Grotesk:** `Archivo` (`--font-display`) at weight 800–900 with tight tracking (`-0.03em` to `-0.04em`) — bold, assertive editorial headlines and section titles. Accent phrases in Signal Vermilion, no italics.
- **Primary UI Sans:** `Archivo` (`--font-sans`) at weight 400–600 — clean grotesk for body copy, controls, and dense workspace UI.
- **Technical Monospace:** `JetBrains Mono` (`--font-mono`) — domains, timers, token counts, tok/s, score equations, source pills, verdict badges, keyboard hints.

| Element | Font | Size & Weight | Tracking / Leading | Required Utility |
|---|---|---|---|---|
| Hero / landing headline | Display Grotesk | `42px–76px`, `font-extrabold` (800) | `leading-[0.95] tracking-[-0.04em]` | accent phrase in `text-accent` |
| Page headline (cold visit) | Display Grotesk | `28px–36px`, `font-extrabold` | `leading-[1.02] tracking-[-0.03em]` | — |
| Editorial Verdict lead insight | Sans | `15px` (`text-[15px]`), `font-medium` | `leading-relaxed` | Max width `max-w-4xl` |
| HUD Telemetry numerals | Mono | `24px` (`text-2xl`), `font-semibold` | Normal | **`tabular-nums` mandatory** (prevents digit jitter) |
| Section mastheads / labels | Sans / Mono | `11px` (`text-[11px]`), `font-semibold uppercase` | `tracking-wider` (`0.08em`–`0.12em`) | `text-ink-muted` or `text-ink-subtle` |
| Company names / titles | Sans | `14px–16px` (`text-sm` / `text-base`), `font-semibold` | Tight | `truncate` inside `min-w-0` flex parents |
| Email / DM body text | Sans | `13px` (`text-[13px]`), `font-normal` | `leading-relaxed` (`1.625`) | `whitespace-pre-wrap` |
| Metadata, source pills, scores | Mono | `10px–11px` (`text-[10px]` / `text-[11px]`) | Normal | `tabular-nums` on all numbers |

### Geometry & Elevation Rules
- **Container max-width:** `max-w-[1340px]` centered with `px-4 sm:px-6`.
- **Border Radius Discipline:** Tight, architectural radii only:
  - Main panels/cards: `rounded-xl` (`12px`)
  - Sub-cards, inputs, buttons: `rounded-lg` (`8px`)
  - Pills, tags, badges: `rounded-md` (`6px`) or `rounded` (`4px`)
  - **NEVER** use `rounded-3xl` bubbly cards (footer badge `rounded-full` is the single pill exception).
- **Shadows:** Near-flat editorial layering — rely on crisp `1px solid border-border` and subtle `shadow-[0_1px_2px_rgba(17,17,16,0.03)]`. Never heavy drop shadows (`shadow-xl`, `shadow-2xl`).

---

## 4. Layout Blueprints & Screenshot Moments

### Route Blueprints (Multi-Route Product)

#### `/` — Editorial Landing Page
1. **Slim Header (`h-14`, sticky, solid `bg-canvas`, NO blur):** Salvo mark + `Salvo.` wordmark · `How it works` · `Demo accounts` · `Sign in` (`/login`) · vermilion **`Open Demo App →`** (`/app`). A 2px vermilion scroll-progress line tracks reading position; mobile gets a secondary hairline row with section links.
2. **Hero (above the fold on 1280×800):** Two-column on desktop — left: mono eyebrow `Built for founder-led sales · Powered by Fireworks Nexus`; editorial headline *"You don't need 500 leads. You need the right 10 this week."*; subheadline; two CTAs — primary vermilion **`Open Demo Workspace →`** (`/app`) + secondary **`Run 10 Accounts Live (~5s) →`** (`/app?preset=founder-services&autorun=1`). Right: animated **How a batch runs** static-preview card (Crawl → Judge → Draft auto-cycles, clickable, respects reduced motion).
3. **Honest Proof Strip:** 4 hairline-divided facts only — `10 live sites crawled in parallel (3s cap per domain)` · `~5s full batch on Fireworks Nexus` · `~2s whole-batch re-angle (zero re-crawl)` · `Explainable 4-part score summed in code`. Zero invented user counts, logos, or testimonials; no developer jargon like "SSRF-guarded" on the founder-facing strip.
4. **Who it's for band:** 3 honest scope cards — Built for (solo founders & 2–3 person teams) · Not built for (spam blasts, invented metrics, auto-sending) · Every line is checkable (evidence on click, score summed in code).
5. **Product Anatomy (`#how`):** Interactive auto-advancing stepper over 3 Swiss-editorial preview cards — (1) **The Verdict** (*Worth Your Tuesday* vs *Skip — Save Your Shot*), (2) **Click-to-Trace Evidence** (`[[sig:1]]` → `PRICING` + score equation), (3) **Weekly Plan + Day-3/Day-7 Follow-Ups**. Clearly labeled as static previews; clicking/hovering a card focuses it.
6. **Judge Demo Access (`#demo`):** 2 cards to enter directly as **Irham (Services Founder)** or **Alex (SaaS Founder)** in 1 click (sets active profile in `localStorage` → `/app`).
7. **FAQ (`#faq`):** Animated accordion with four honest answers (no account/database, no sending/CRM, code-summed scores, what Skip means).
8. **Closing CTA band + Footer:** Ink band *"Ten accounts. One verdict. About five seconds."* with both CTAs; quiet hairline footer with `Built with Nexus / Fireworks Ultra-fast`.

#### `/login` — 1-Click Demo Account Entry
- Editorial two-column layout on alabaster canvas (stacks to one column at 375px): left = eyebrow `Demo access · local only`, `"Sign in to Salvo"` headline, three concise facts, and the honest local-storage footnote box; right = `"Choose a demo founder"` card with two 1-click profile entries (**Irham · Services Founder**, **Alex · SaaS Founder**), each showing a `Pre-loads on entry` checklist, an `Active now` badge for the current local profile, and an `Enter →` pill. Header has Salvo mark + `Back to landing`. Zero password fields or fake OTP forms.

#### `/app` — Full Node Canvas (default) + Sections view
- **Canvas (default):** `NodeCanvas` renders the whole batch as a draggable/zoomable graph on a dot-grid: 5 stage nodes → Verdict hub → account nodes (score ring + inline status chain) → Tuesday/Thursday/Skip lanes, joined by curved SVG edges with travelling pulses; floating zoom/fit controls, minimap, status chip; clicking an account opens the slide-over `AccountNodeDrawer`. Compact (<640px) uses a vertical spine at width-fit.
- **Sections toggle:** `Canvas / Sections` in the sticky bar; Sections keeps the detailed page below (still mounted while hidden so live runs keep streaming).

#### `/app` Sections view
- **Top bar (`h-14`, sticky):** Salvo brand (→ `/`), active Demo Founder badge, live Fireworks Nexus status pill (→ Settings), `How it works` modal button, `Switch demo` link (`/login`).
- **Section jump bar (`h-10`, sticky below top bar, opaque):** `Flow` · `Results` (when a batch exists) · `This week` (live `N Tue` badge) · `Batches` · `Settings`; highlights the section in view.
- **Hero:** greeting, 4 honest local KPI cards, ink **Continue This Week's Batch** banner, **Local Angle Performance** (only with real marks). Cold visit shows the 3-step Founder Quick-Start guide instead of the KPI grid.
- **Flow (`#flow`):** the 5-node `NodePipeline` (Input → Crawl → Judge → Outreach → This week) on an SVG dot-grid canvas with port dots, status (idle/running/done), live step counts, and animated connectors; below it the full `SalvoWorkspace` engine — the latest saved batch auto-loads, the command bar auto-collapses once results are active.
- **Results (`#results`):** verdict masthead, HUD, re-angle strip, filter chips with counts (`All / Worth Tue / Consider / Skip / Not contacted / Contacted / Replied`), and **account node cards**: verdict badge, score + equation, slot chip, and an inline 3-step **StatusChain** (`Not contacted → Contacted → Replied`, persisted to local memory) plus the inline Account Inspector.
- **This week (`#this-week`):** `WeeklyPlanBoard` — Tuesday execution progress bar from real marks, 3-column **Today (Tuesday) / Thursday Wave / Skip Entirely** board, `Copy Qualified` / `Export CSV (No Skips)`, and the right-side inspector drawer (Esc closes).
- **Batches (`#batches`):** Recent Weekly Batches table (strictly real local runs, last 8, reopen/delete).
- **Settings (`#settings`):** 1-click profile switch, default offer/persona editor, **Fireworks Nexus status & speed test** (`/api/health` + `Run 1-Second Nexus Ping` via `/api/stream-test`), and **Clear All Local Data** with inline confirmation.
- **Mobile 375px:** all sections stack in one column; the jump bar scrolls horizontally; pipeline nodes stack vertically with vertical connectors; zero horizontal overflow.

### Researcher Workspace (Inside `/app`)
1. **Cold State:** Founder thesis + 2 side-by-side Founder Situation Preset cards (`Preset 1 · Founder selling services`, `Preset 2 · Founder selling SaaS`).
2. **Compact Command Bar:** 7/5 split — Left: Offer (2 rows) + Target Buyer + Starting Angle; Right: This Week's 10 Accounts (`0 / 10` counter + overflow notice); Bottom bar: 1-line anchor vs tabs/spreadsheets + Vermilion CTA. Auto-collapses to a summary bar once results are active.

### Active / Completed Run (Top-to-Bottom Visual Flow)
1. **4-Tile Telemetry HUD:** `Elapsed` (LIVE pulse + `0.00s`) · `Tokens Streamed` (`tok/s aggregate`) · `Research Compression` (Accent-tinted: `2.5 hrs → 4.8s`, single line at ≥sm) · `This Week's Cut` (compact non-breaking pairs: `3 worth Tue · 5 skip · 2 consider`).
2. **The Editorial Verdict Panel (Screenshot #1):**
   - Full-width dark-ink masthead (`bg-ink text-canvas`) with vermilion dot + `THE VERDICT · THIS WEEK'S 10` + angle & synthesis time (`0.6s`).
   - Conditional `Local memory` bar (only if real local marks exist).
   - Lead callout: `PATTERN ACROSS THIS BATCH` in editorial 15px type.
   - 7/5 hairline-divided split: Left = **Worth Your Tuesday — Contact These 3 First** (numbered `#1 #2 #3` clickable cards); Right = **Skip — Save Your Shot** (tinted stone surface naming exact disqualifiers).
3. **Whole-Batch Re-Angle + Compare Angles Strip (Screenshot #2):**
   - Inline 5-angle pill switcher (`~2s, zero re-crawl`) + live ticking rewrite telemetry bar + side-by-side Compare Angles cards once 2+ angles are tested.
4. **12-Column Split Workspace (`7 cols Left : 5 cols Right`):**
   - **Left (`lg:col-span-7`):** View switcher (`Matrix` vs `This Week's Plan`) + `By Fit / Input Order` sort + `Copy Qualified` + `No Skips / All` toggle + dark `Export CSV`.
     - In `Matrix`: crisp rows with `Verdict`, `Tue`/`Thu` slot chip, top evidence quote, `ScorePill` + inline equation (`26+20+18+14`), and inference speed (`0.84s · 412 tok/s`).
     - In `This Week's Plan`: 3 spacious stacked day-wave swimlanes (`Today (Tuesday)` → `Thursday Wave` → `Skip Entirely`), each using a 2-column internal grid so cards never cramp.
   - **Right (`lg:col-span-5`):** Account Inspector containing:
     1. Company header, live domain link, score/latency readout, and local `Contacted` / `Replied` toggles.
     2. **Explainable Score Breakdown** (`total = seg + bud + tim + acc` + `"No signal found"` tags).
     3. Single-row ~1s quick angle pills.
     4. **3-Touch Outreach Panel** (`Email 1 | Day 3 | Day 7` + `Copy 3-Touch`) with interactive `[[sig:N]]` phrases wired bidirectionally to the **Evidence Chain** below (**Screenshot #3**).
     5. **Send-Readiness Audit** (`HonestyChecklist`).
     6. **LinkedIn DM** card.

---

## 5. Hard Anti-AI-Slop Ban List (Strictly Enforced)

Run the audit command after every UI change — **zero matches allowed**:

| Banned Pattern | Why It Kills Credibility | What To Use Instead |
|---|---|---|
| `purple-*`, `indigo-*`, `violet-*`, `bg-gradient-to-*` | Screams generic AI template / hackathon slop | Solid `#FAFAF8`, `#FFFFFF`, `#111110`, single accent `#E54D1F` |
| `backdrop-blur-*`, translucent glass cards | Softens contrast, hurts readability on dense data | Solid `bg-canvas` / `bg-surface` with crisp `1px border-border` |
| Any emoji (`🔥`, `🚀`, `⚡`, `🤖`, `✅`, `❌`) in UI | Looks unserious and amateur | Crisp 14px–16px `lucide-react` stroke icons only |
| Fake percentages (`"84% reply likelihood"`) | Judges immediately flag AI-invented stats | Deterministic `Send-Readiness Audit` pass/flag checklist |
| Landing-page slop: fake testimonials, user/logo counts, `"Trusted by"`, pricing tiers, hype superlatives | Immediately reads as an AI-generated template | Honest proof strip of real architecture facts + static product anatomy + 1-click demo access |
| Fake dashboard data / seeded history / invented KPIs | Breaks the honesty constitution and gets caught in 1 click | KPIs and Recent Weekly Batches computed strictly from real `localStorage` runs and outcome marks (empty states when zero) |
| Glossy dark/purple dashboard chrome, glass cards, decorative blobs | Generic AI SaaS look | Warm alabaster `#FAFAF8`, white surfaces, ink `#111110`, one vermilion accent `#E54D1F`, crisp 1px hairlines |
| Jittering timers / shifting rows while streaming | Looks glitchy on demo video | `tabular-nums` on every number; keep `Input Order` during streaming, sort `By Fit` on `batch_done` |

---

## 6. Micro-Copy Voice & Tone Guide

Salvo speaks like a **sharp, candid co-founder** — concise, concrete, allergic to enterprise sales jargon.

| Enterprise / Generic Copy (DON'T) | Salvo Founder Voice (DO) |
|---|---|
| *"Supercharge your outbound pipeline with AI-powered personalization!"* | *"You don't need 500 leads. You need the right 10 this week."* |
| *"High Priority Tier-1 Prospects"* | *"Worth Your Tuesday — Contact These 3 First"* |
| *"Low-Fit Unqualified Leads"* | *"Skip — Save Your Shot"* |
| *"SDR Productivity ROI Savings"* | *"Research Compression: 2.5 hrs → 4.8s (vs. ~15 min of tabs & notes per account)"* |
| *"AI Confidence Score: 82%"* | *"Score Breakdown: 82 = 26 + 22 + 18 + 16"* |
| *"Predicted Reply Rate: 76%"* | *"Send-Readiness Audit: Deep (2 site signals cited) · 5/5 checks"* |
| *"No data available"* | *"No budget signal found on crawled pages."* |
