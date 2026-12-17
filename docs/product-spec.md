# 01 · Salvo Product & Positioning Master Spec

> **One-liner:** *Salvo is the outbound researcher for founders who sell it themselves: the right 10 accounts this week — judged, grounded in live site evidence, and drafted with Day-3/Day-7 follow-ups in ~5 seconds. No Clay budget, no SDR.*

**Event:** Fireworks Ultra-fast Buildathon (Dec 14–20, 2026) · **Track:** Startup · **Deadline:** Dec 21, 14:59 WIB (Dec 20, 23:59 PST)
**Builder:** Solo founder from Bandung, Indonesia (GTM systems & AI products background)

---

## 1. Strategic Positioning (Why This Wins)

### What Salvo Is NOT
- **NOT "a faster Clay for outbound teams."** Outbound teams already have Clay/Apollo budgets ($350–$800/mo) and multi-hour waterfall workflows. Fighting funded incumbents on volume loses in a buildathon.
- **NOT a cold-email spam cannon.** Judges have seen 100 AI cold-email wrappers. Speed alone ("10 emails in 5 seconds") reads as faster spam unless the product visibly exercises **judgment** — telling the founder *who to contact first*, *who to skip*, and *why*.
- **NOT an email sender or CRM.** Salvo ends cleanly at structured drafts, weekly cadence planning, and CSV/clipboard export.

### Who Salvo IS Built For
**The solo founder or 2–3 person team doing founder-led sales** between building product, handling support, and running operations:
- Cannot justify $350–$800/mo for Clay + enrichment stacks and has zero hours to wire waterfalls.
- **Does not need 500 accounts.** Needs **the right 10 accounts this week** — *"10"* is not a demo limitation; it is a founder's actual weekly selling capacity.
- Skips account research under time pressure, so outreach either goes out generic or doesn't go out at all.
- Forgets follow-ups on Day 3 and Day 7 — where **40–60% of positive B2B outbound replies actually happen**.
- **Authentic founder-market fit:** *"I built the outbound researcher I couldn't afford to hire."*

### Why Fireworks Ultra-Fast Inference Is the Behavioral Unlock
| Workflow | Old Way (Manual / Slow Frontier AI) | Salvo on Fireworks Ultra-Fast | New Behavior Unlocked |
|---|---|---|---|
| Research + qualify 10 accounts | 15 open tabs × 10 accounts = **~2.5 hours** | **~5 seconds** (first row streaming `<1s`) | Pre-outreach research becomes effortless instead of skipped |
| Test a new messaging angle across the whole batch | Rewrite manually for 45 min or wait 3 min sequentially | **~2 seconds** (cached crawl, 10 parallel rewrites) | Founders test 2–3 angles live and compare real hook strength before sending |
| Decide who to skip vs prioritize | Gut feel or blast everyone | **<0.8s** Editorial Verdict + code-summed score | Anti-spam discipline becomes the default workflow |

---

## 2. Multi-Route Product Architecture

Salvo is a complete startup product — not a single-page demo — organized around three routes:

| Route | Purpose | Key Contract |
|---|---|---|
| **`/`** | **Editorial Landing Page** (Swiss editorial restraint, Linear/Resend discipline) | Slim header (Salvo mark · `How it works` · `Demo accounts` · `Sign in` · vermilion `Open Demo App →`). Hero above the fold on 1280×800: eyebrow `Built for founder-led sales · Powered by Fireworks Nexus`, headline *"You don't need 500 leads. You need the right 10 this week."*, subheadline, two CTAs (`Open Demo Workspace →` → `/app`; `Run 10 Accounts Live (~5s) →` → `/app?preset=founder-services&autorun=1`). **Honest Proof Strip** (real architecture/benchmark facts only). Static **Product Anatomy** preview cards (The Verdict · Click-to-Trace Evidence · Weekly Plan + Day-3/Day-7). **Judge Demo Access** band (`#demo`) with 2 one-click founder cards. Footer `Built with Nexus / Fireworks Ultra-fast`. Zero fake testimonials, user counts, or invented metrics. |
| **`/login`** | **1-Click Demo Account Entry** | Editorial two-column sign-in (stacks at 375px): `"Sign in to Salvo"` with both 1-click demo founder cards (**Irham · Services Founder**, **Alex · SaaS Founder**), a `Pre-loads on entry` list per profile, an `Active now` badge for the current local profile, `Back to landing`, and the honest footnote *"Demo sessions stay locally in your browser — no signup, no database, instant reset anytime."* Zero password typing; saves active profile to `localStorage` and redirects to `/app` (sanitized `?next=/app...` supported; external/unsafe values fall back to `/app`). |
| **`/app`** | **Full SaaS Dashboard Shell** | Cold visits auto-select the default demo profile (`Irham`) and never block or force `/login`. Supports `?preset=founder-services|founder-saas&autorun=1` to open the Researcher tab and stream immediately, then auto-strips the query via `router.replace` so refresh never re-triggers. Slim 236px sticky sidebar on desktop (Salvo mark → `/`, nav with live `N Tue` Weekly Plan badge, last-3 Recent Batches for 1-click reopening, active Demo Founder pill), compact 4-tab bar on mobile 375px, top bar with current section title, active Demo Founder badge, live Fireworks Nexus status pill (→ Demo Profile), `How it works` modal, `Switch demo` (→ `/login`). Four tabs: **Dashboard**, **Researcher**, **Weekly Plan**, **Demo Profile** (details below). |

### `/app` Tabs
- **Dashboard:** Empty state (0 real runs) hides the zero-KPI grid and shows a 3-step **Founder Quick-Start** guide, two prominent 1-click launch cards (**Launch Services Batch** / **Launch SaaS Batch**), and an *"Or paste your own 10 domains"* button into Researcher. Populated state shows the founder greeting, 4 honest local KPI cards computed strictly from real `localStorage` runs & outcome marks (`Batches Run`, `Accounts Judged`, `Worth Tuesday`, `Contacted / Replied` — zero fake numbers), a dark-ink **Continue This Week's Batch** banner (Open Weekly Plan / Open in Researcher), **Local Angle Performance** (only when real Contacted/Replied marks exist), Quick-Launch presets, and **Recent Weekly Batches** table (preset/offer, date, Top 3 vs Skips, elapsed, Researcher / Weekly Plan / Delete actions).
- **Researcher:** The full `SalvoWorkspace` engine intact (10-way parallel crawl, Nexus Ultra-fast hedged SSE, auto-collapse bar, HUD with `contact / consider / skip` cut, Editorial Verdict, Whole-Batch Re-angle + Compare Strip, Account Matrix, Inspector with `[[sig:N]]` highlight, Score Breakdown, Day-3/Day-7, Honesty Checklist, CSV Export). `Stop` marks unfinished rows as retryable instead of leaving spinners. Every completed batch auto-saves to `demo-workspace.ts` history; re-angle and single-row recovery update that saved batch in place.
- **Weekly Plan:** Full-width dedicated 3-column **Today (Tuesday) / Thursday Wave / Skip Entirely** board for the active/latest batch, with a header batch summary, **Tuesday execution progress bar** (`X of Y Tuesday shots marked contacted`, strictly from real local marks), 1-click **Copy Qualified** and **Export CSV (No Skips)**, plus a right-side Account Inspector drawer on click (score breakdown, evidence email tabs, honesty audit, LinkedIn DM, Contacted/Replied marks; Esc closes). Crisp empty state with preset CTA if no batch is loaded.
- **Demo Profile:** Switch demo profile (`Irham` ↔ `Alex`) in 1 click, customize default offer & target buyer (pre-fills Researcher), view live Fireworks Nexus health (`/api/health`) + 1-click **Run 1-Second Nexus Ping** (`/api/stream-test` → routed model, real TTFT, decode tok/s), and **Clear All Local Data** with inline confirmation (clears both saved batches and angle memory).

### Demo Founder Profiles & Local Demo Workspace (`src/lib/demo-workspace.ts`)
- **`services` — Irham** (`irham@demo.salvo`): Solo Services Founder · Selling HVAC & Plumbing website + missed-call automation · linked to `founder-services`.
- **`saas` — Alex** (`alex@demo.salvo`): Solo SaaS Founder · Selling dev-tool docs-to-pipeline intelligence · linked to `founder-saas`.
- SSR-safe `localStorage` store (zero DB): active demo profile, custom default offer/persona per profile, and **Saved Weekly Batches** (capped at the last 8 real runs executed in this browser — NEVER fake history). Helpers: `loadDemoWorkspace`, `switchDemoProfile`, `updateProfileDefaults`, `saveBatchToHistory`, `deleteSavedBatch`, `resetDemoWorkspace`.

---

## 3. Core Feature Contract (Must-Have Scope)

Every feature below is built and must remain intact across any future edits by Nexus or other coding agents:

| Area | Feature | Operator Value | Demo Moment |
|---|---|---|---|
| **Core Engine** | 10-domain parallel multi-page crawl (`homepage` + up to 2 subpages) + pipelined Fireworks Ultra-fast SSE | First rows start streaming in `<1s`; full batch finishes in `~5s` | Live `tabular-nums` HUD (`2.5 hrs → 4.8s` + live token/s) |
| **A. Verdict Layer** | Editorial briefing card after batch completion: **Pattern Across Batch**, **Worth Your Tuesday (Top 3 Ranked)**, **Skip — Save Your Shot** (named disqualifier) | The *"so what"* layer founders actually pay for; anti-spam proof | **Hero screenshot #1** judges remember |
| **B. Explainable Scoring** | 4 visible components: `Segment Fit (/30)`, `Budget Signal (/25)`, `Timing Signal (/25)`, `Contact Access (/20)` | Total score computed strictly in code (`sum` of 4 parts); missing evidence displays `"No signal found"` | Zero black-box numbers; click any row to inspect equation `26+20+18+14` |
| **C. Evidence Chains & Highlight** | 2–3 pulled phrases with exact source tags (`homepage`, `pricing`, `careers`, `blog`, `services`, `about`) + `[[sig:N]]` links | Grounding is undeniable — zero hallucinated fluff | **Hero demo click:** hover/click highlighted phrase in email to light up exact site source |
| **D. Whole-Batch Live Re-Angle** | One-click parallel rewrite of all 10 accounts (`Evidence-Led`, `Cost & Margin`, `Speed & Capacity`, `Trust & Compliance`, `Missed Demand`) + **Compare Angles Strip**; tail-latency hedge (`streamFireworksCompletionHedged`) protects the ~2s / ~5s budgets from a single slow provider stream | Rewrites all 10 in **~2–4s** using cached crawl (zero re-crawl); caches angles for instant `0ms` toggling; saved batch history updates in place | **Hero speed flex #2:** live campaign-wide pivot + side-by-side angle winner |
| **E. Send-Readiness Honesty Checklist** | Deterministic per-email craft audit (personalization depth, word count, zero generic openers, zero hype/link bloat, non-generic Day-3/Day-7) | Replaces fake "78% reply chance" AI guesses with an SDR-manager checklist | Reinforces judgment-over-volume craft |
| **F. Founder Situation Presets** | Two live-crawl-verified 10-domain batches labeled by founder situation, each containing 2 natural Skip targets | Judge runs complete demo in **1 click**, cold visit, zero typing | Preset 1: Services Founder (HVAC/Plumbing) · Preset 2: SaaS Founder (Dev Tools) |
| **§3 Weekly Rhythm View** | `This Week's Plan` — 3 spacious stacked day-wave swimlanes (**Today / Tuesday**, **Thursday Wave**, **Skip Entirely**) + Tuesday execution progress bar from real marks + Copy Qualified / Export CSV (No Skips) | Turns a one-off generator into a weekly founder sales habit (retention story) | 10-second readable weekly schedule + `Contacted` / `Replied` logging |
| **§4 Follow-Up Drafts** | Day-3 (fresh angle, zero *"just bumping"*) + Day-7 (low-friction close) generated per qualified account; omitted for `Skip` rows | Captures the 40–60% of replies that land on follow-ups; turns CSV into a system | `Email 1 \| Day 3 \| Day 7` tabs + `Copy 3-Touch` + separate CSV columns |
| **§5 Local-First Angle Memory** | `localStorage`-only tracking of founder-marked `Contacted` / `Replied` outcomes per angle | Next run surfaces honest local insight (*"Local memory: Cost & Margin produced 2 marked replies — leading with it here"*) | Zero login/DB, strictly honest, 1-click **Clear local memory** |
| **Bot-Block Resilience** | Per-row graceful fallback when a custom domain returns 403/WAF/timeout | One blocked site never stalls or breaks the remaining 9 accounts | Inline `"Paste 1–2 sentences & generate from note"` or `"Retry Live Crawl"` |

---

## 4. Research-Backed Founder Outbound Copy Rubric

All LLM prompts ([prompts.ts](../src/lib/prompts.ts)) and deterministic audits ([honesty-check.ts](../src/lib/honesty-check.ts)) enforce real B2B founder-led outbound benchmarks:

| Touch | Target Word Count | Core Job | Hard Banned Patterns |
|---|---|---|---|
| **Email 1 (Today)** | **50–88 words** (hard cap 95w) | Open directly on 1 live site signal (`[[sig:1]]`), tie cleanly to the founder's offer, end with 1 low-friction question. Readable in <15s on mobile. | *"I hope this finds you well"*, *"I came across your website"*, *"My name is..."*, *"quick question"*, *"revolutionary"*, *"game-changer"*, *"10x"*, *"synergy"*, `>1` URL, `>=2` `!` marks, any emoji |
| **Day 3 Follow-Up** | **30–45 words** | Same-thread reply introducing a **second site signal** (`[[sig:2]]`) or sharper diagnostic angle. | *"just bumping"*, *"bumping this"*, *"circling back"*, *"touching base"*, *"did you get a chance to see"*, *"floating this to the top"* |
| **Day 7 Follow-Up** | **25–40 words** | Perspective shift or graceful, low-pressure close anchored in site reality. | Guilt-tripping, fake urgency, needy follow-up clichés |
| **LinkedIn DM** | **15–38 words** | 1–2 conversational peer sentences; zero pitch-slap. | Calendar links, 3-paragraph walls, generic connection pitches |

> [!IMPORTANT]
> **Skip accounts (`verdict === "skip"`) intentionally receive empty `followupDay3` and `followupDay7` strings** and are excluded from CSV export by default (`No Skips` active). This saves Fireworks tokens (~0.3s faster batch) and makes anti-spam judgment visibly structural.

---

## 5. The Honesty Constitution (Non-Negotiable Rules)

Any agent editing Salvo MUST obey these hard boundaries without exception:
1. **No fake metrics anywhere:** Never show invented reply-rate percentages (`"74% likely to reply"`), fake user counts, fake testimonials, or `"Trusted by..."` logos. Landing-page proof strips and Dashboard KPIs must cite only real architecture facts or real local data.
2. **No fake history:** Saved Weekly Batches, Dashboard KPIs, and Recent Batches are strictly real runs executed in this browser and real local outcome marks — never seeded, mocked, or pre-filled. Reset/Clear All Local Data must remove them completely.
3. **No black-box scores:** `icpScore` MUST always equal `segmentFit.score + budgetSignal.score + timingSignal.score + reachability.score`, computed strictly in TypeScript — never trusted directly from an LLM integer.
4. **Honest Reachability definition:** `Contact Access (/20)` strictly measures public contact, booking, team, or founder visibility found on crawled pages. Never imply email verification or SMTP checks.
5. **Honest Local Memory:** Never show Angle Memory banners unless the founder actually clicked `Contacted` or `Replied` locally. Label it explicitly as `Local memory` and always provide a 1-click clear button.
6. **Honest Telemetry:** Display real `Elapsed`, `Tokens Streamed`, and `tok/s aggregate` (labeled `aggregate` across parallel streams, never misleadingly claiming single-stream speed as aggregate). Research compression (`~2.5 hrs → Xs`) must clearly state its baseline (`vs. ~15 min of tabs & notes per account`).
7. **Zero real auth, zero DB, zero sending:** Demo accounts are 1-click local profiles only (`localStorage`, zero password, zero database). Everything must work on a cold visit with zero setup and zero email sending.

---

## 6. Narrative Presets (Live-Crawl-Verified)

Both presets are live-verified **10/10 crawlable** under a strict 3.0s crawl budget and intentionally include **2 real Skip accounts** so the Verdict Layer earns trust naturally:

### Preset 1 · Founder Selling Services (HVAC & Plumbing Automation)
- **Situation:** Solo founder pitching website conversion + missed-call SMS automation to owner-operated HVAC & plumbing businesses.
- **Offer:** *"I rebuild local HVAC & plumbing websites with instant online booking, SMS missed-call text-back, and automated estimate follow-ups so owner-operators stop losing $8k+ install jobs to slow callbacks."*
- **Target Buyer:** `Owner / General Manager`
- **8 Regional Operators:** `applewoodfixit.com`, `christophersplumbing.com`, `cooperclimatecontrol.com`, `azperfectcomfort.com`, `teamaustin.com`, `abacusplumbing.net`, `bakerbrothersplumbing.com`, `happyhiller.com`
- **2 Intentional Franchise Skips:** `roto-rooter.com` (national corporate chain), `servpro.com` (2,000+ franchise network)

### Preset 2 · Founder Selling SaaS (Dev-Tool GTM Intelligence)
- **Situation:** Technical founder pitching docs-to-pipeline outbound intelligence to lean dev-tool startups (judges' own world — every pulled signal is instantly verifiable).
- **Offer:** *"We help lean dev-tool teams turn high-intent docs and pricing traffic into qualified founder-led demos with sub-5-second account research and technical outreach — no SDR headcount."*
- **Target Buyer:** `Founder or Head of Growth`
- **8 Lean Dev-Tool Targets:** `linear.app`, `posthog.com`, `resend.com`, `supabase.com`, `mintlify.com`, `cal.com`, `dub.co`, `trigger.dev`
- **2 Natural Mismatch / Enterprise Skips:** `stripe.com` (enterprise giant with massive in-house GTM), `raycast.com` (consumer/prosumer Mac launcher)
