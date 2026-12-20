# TASKS.md — Salvo Autonomous High-Bar Roadmap (Market-Ready Standard)

> **Standard:** Do NOT settle for "hackathon prototype." Every page, flow, interaction, and copy line must feel like a **launchable, sellable, $49/mo B2B product** built with **Linear / Resend / Swiss Editorial** craft — crystal-clear in under 5 seconds for a busy solo founder.
>
> **Hard Rules (read `AGENTS.md` + `docs/*` every iteration):**
> - Aesthetic: Warm alabaster `#FAFAF8`, pure white `#FFFFFF`, hairline `#E6E4DE`, deep ink `#111110`, **single accent** Signal Vermilion `#E54D1F`, `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums` on every counter/score/timer).
> - Banned (`0` matches in `src/`): `purple`, `indigo`, `violet`, `bg-gradient-to-*`, `backdrop-blur`, fake testimonials, fake user counts, `"trusted by"`, invented `"reply rate"` percentages, any emoji (`🔥🚀⚡🤖✅❌`).
> - Engineering: `icpScore` summed strictly in code; never re-crawl on `/api/reangle`; `3000ms` crawl cap; SSRF guard in `src/lib/domains.ts`; `UV_THREADPOOL_SIZE=16`; `Promise.allSettled` row isolation; never commit `.env.local`, `.autonomous-logs/`, or `.qa-screenshots/`.
> - **Never mark a task `[x]` until you have actually verified it** (`pnpm typecheck && pnpm build && pnpm test`, taste grep gate, and live API / real Chromium check as required) and committed cleanly on `main`.

---

## Phase 1 · Baseline Stabilization

- [x] **T01 — Audit, Fix & Commit Existing Multi-Route Working Tree**
  - Evidence: clean tree; `pnpm typecheck && pnpm build` pass, `pnpm test` 9/9 pass, taste gate PASS; `/`, `/login`, `/app`, `/icon`, `/opengraph-image`, `/api/health` all HTTP 200 with 0 console errors in headless Chromium on `pnpm start`.
  - Inspect all current uncommitted changes (`AGENTS.md`, `docs/*`, `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/app/page.tsx`, `src/components/AppShell.tsx`, `src/components/DemoProfileLauncher.tsx`, `src/components/WeeklyPlanBoard.tsx`, `src/components/SalvoWorkspace.tsx`, `src/lib/demo-workspace.ts`, `tests/`).
  - Run `pnpm typecheck && pnpm build && pnpm test` and the anti-slop grep gate.
  - Fix any compile, hydration, SSR, or unit test failures, verify `/`, `/login`, `/app` return HTTP 200 on `pnpm start`, and commit the clean baseline on `main`.

---

## Phase 2 · Market-Ready Product Experience (Landing → Login → Sidebar Dashboard)

- [x] **T02 — Editorial Landing Page (`/`) Clarity & Impact Upgrade**
  - Evidence: added Before/After comparison band (5 paired rows) + fixed score-equation wrap; typecheck/build/test 9/9/taste PASS; Chromium 1440×900, 1280×800, 375×812: 0 console errors, 0 horizontal overflow, hero above fold at 1280×800.
  - Goal: A solo founder or judge landing on `/` understands Salvo's entire value in **<5 seconds** and feels genuine startup craft (Linear/Resend restraint on warm alabaster).
  - Verify & elevate:
    - Slim, crisp header: Salvo mark · `How it works` · `Demo accounts` · `Sign in` (`/login`) · Vermilion **`Open Demo App →`** (`/app`).
    - Above-the-fold hero on `1280×800`: headline *"You don't need 500 leads. You need the right 10 this week."*, crystal-clear subheadline for solo founders (zero jargon), two clear CTAs (**`Open Demo Workspace →`** and **`Run 10 Accounts Live (~5s) →`** pointing to `/app?preset=founder-services&autorun=1`).
    - Honest 4-cell capability/speed strip (real verified engine facts only — zero invented user counts).
    - **Before vs. After comparison band** (Old way: 15 tabs, 2.5 hrs, skipped research, forgotten Day-3 follow-ups → Salvo: ~5s live crawl + Top 3/Skip verdict + clickable proof + Day-3/Day-7 + 2s re-angle) — immediately legible to a small non-technical founder.
    - High-craft **Product Anatomy Showcase** (3 static Swiss-editorial UI mockups matching Salvo's real UI: Verdict Masthead, Click-to-Trace `[[sig:1]]` Evidence + Score Equation, Weekly Plan + Day-3/Day-7).
    - **1-Click Judge Demo Access** (`#demo`): 2 crisp founder cards (**Irham · Services Founder**, **Alex · SaaS Founder**) that set the demo profile and launch directly into `/app`.
    - Inspect rendered screenshots in Chromium at `1440×900`, `1280×800`, and `375×812`. Fix every spacing, typography, alignment, or overflow flaw. Commit cleanly.

- [x] **T03 — 1-Click Demo Login (`/login`) & Profile Switching Polish**
  - Evidence: editorial 2-col `/login` with per-profile "Pre-loads on entry" + Active now badge + `?next=` sanitized to `/app...`; typecheck/build/test 10/10/taste PASS; Chromium 1280×800 & 375×812: 0 console errors, 0 overflow, switching Alex↔Irham updates badge/greeting/presets and preserves both saved batches.
  - Make `/login` look like a genuine, confident, minimal startup sign-in page — zero password friction, zero fake forms pretending to send OTPs.
  - Clearly present both 1-click Demo Founder accounts (**Irham · Services Founder** selling HVAC/plumbing automation, **Alex · SaaS Founder** selling dev-tool GTM intelligence) with what each profile pre-loads, a clean "Back to landing" link, and an honest footnote explaining local browser storage & instant reset.
  - Support `?next=/app...` cleanly and verify switching accounts updates active badge, greeting, and default presets everywhere without losing saved batch history. Verify in Chromium (`1280×800` + `375×812`) and commit.

- [x] **T04 — SaaS Sidebar & Persistent Shell (`/app` · `AppShell.tsx`) Craft Upgrade**
  - Evidence: 236px sidebar with Salvo mark→`/`, nav + live `3 Tue` Weekly badge + last-3 recent batches + Demo profile pill; top bar section title, Nexus status pill, How-it-works, Switch demo; mobile 4-tab bar 53px tall/94px wide; Esc closes modal+drawer, Cmd+Enter fires `/api/batch` only in Researcher; typecheck/build/test 10/10/taste PASS; Chromium 1440×900, 1280×800, 375×812: 0 console errors, 0 overflow.
  - Elevate the sidebar and workspace shell to Linear/Raycast standard so a small founder immediately knows where everything lives:
    - Slim, uncluttered desktop sidebar (`220px–240px`) with crisp active indicators, Salvo mark (links to `/`), active Demo Founder profile pill at bottom/top, clear navigation items: **Dashboard**, **Researcher**, **Weekly Plan** (with live subtle badge e.g. `3 Tue` when a batch is active), **Demo Profile** — plus quick list of recent saved batches (last 3) in the sidebar for 1-click jumping!
    - Mobile (`375px`): crisp, thumb-friendly compact tab bar with zero horizontal overflow or crushed labels.
    - Clean top bar showing current section title, active Fireworks Nexus model status pill, `How it works` modal button, and `Switch demo` link.
    - Verify keyboard ergonomics (no stray focus traps; `Esc` closes modals/drawers; `Cmd+Enter` only triggers batch run when in Researcher tab!).
    - Verify in Chromium (`1440×900`, `1280×800`, `375×812`) and commit.

- [x] **T05 — Founder Dashboard (`/app` Overview) — Zero-State & Populated Impact Pass**
  - Evidence: empty state hides zero-KPIs and shows 3-step Quick-Start + 2 launch cards + paste-own-domains; populated state adds ink Continue-this-week banner, Local Angle Performance (only with real marks), Recent table with Top 3 / Skips / Researcher / Weekly Plan / Delete; typecheck/build/test 10/10/taste PASS; Chromium 1280×800 & 375×812: both states 0 overflow, 0 console errors, actions navigate correctly.
  - A small founder opening the Dashboard must feel immediate clarity and momentum:
    - **Empty state (0 batches run yet):** Never look broken or barren with `0 / 0 / 0 / 0` sadness — show a crisp **Founder Quick-Start Guide** (3 concrete steps taking 5 seconds) + prominent 1-click **Launch Services Batch (10 HVAC)** & **Launch SaaS Batch (10 Dev-Tools)** cards + secondary `"Or paste your own 10 domains"` button.
    - **Populated state (1+ real local batches):** 4 honest KPI cards (`Batches Run`, `Accounts Judged`, `Worth Your Tuesday`, `Contacted / Replied` — strictly computed from real `localStorage` runs/marks), a prominent **"Continue This Week's Batch"** banner card (jumps straight to Weekly Plan or Researcher), **Local Angle Performance** card (only shown when real outcomes are marked), and **Recent Weekly Batches** table (showing preset/offer, date, elapsed time, Top 3 vs Skips count, 1-click `Open in Researcher`, `Open Weekly Plan`, and `Delete`).
    - Verify both empty and populated states in Chromium (`1280×800` + `375×812`) and commit.

- [x] **T06 — Weekly Plan Execution Board (`/app` Weekly Plan · `WeeklyPlanBoard.tsx`)**
  - Evidence: header adds batch summary, `X of Y Tuesday shots marked contacted` progress bar from real local marks, Copy Qualified + Export CSV (No Skips) verified marker-free & skip-free; drawer tabs/evidence/score/audit/DM + Contacted logging updates progress 2/3→3/3 and persists on reload; typecheck/build/test 10/10/taste PASS; Chromium 1280×800 & 375×812: 0 overflow, 0 console errors.
  - Turn Weekly Plan into a true **Tuesday/Thursday founder selling cockpit**:
    - Clean header showing active batch summary, execution progress bar strictly from real local marks (`X of Y Tuesday shots marked contacted`), and 1-click **Export CSV (No Skips)** + **Copy Qualified** buttons directly on the Weekly Plan view.
    - Spacious 3-column desktop board (**Today · Tuesday**, **Thursday Wave**, **Skip Entirely**) + clean stacked/tabbed mobile layout at `375px`.
    - Clicking any account opens a crisp right-side **Execution Inspector Drawer** (or split pane) showing full Email 1 / Day 3 / Day 7 tabs with interactive `[[sig:N]]` evidence trace, Copy / Copy 3-Touch, LinkedIn DM, Score Breakdown, Send-Readiness Audit, and 1-click `Contacted` / `Replied` logging that immediately updates board progress and Local Angle Memory.
    - Clean empty state if no batch has been run yet (1-click launch buttons).
    - Verify in Chromium (`1280×800` + `375×812`) and commit.

- [x] **T07 — Demo Profile & Settings (`/app` Demo Profile) Polish**
  - Evidence: 1-click Irham↔Alex switch preserves batches; saved offer/persona pre-fills Researcher; live Nexus ping routed `deepseek-v4p1-flash-1214-ultrafast` (TTFT ~1.0s, ~580 tok/s) via `/api/stream-test`; Clear All Local Data requires inline confirm and wipes batches+memory; typecheck/build/test 10/10/taste PASS; Chromium 1280×800 & 375×812: 0 overflow, 0 console errors.
  - Make Demo Profile crisp and genuinely useful:
    - Switch between **Irham (Services Founder)** and **Alex (SaaS Founder)** in 1 click.
    - Edit & save default Offer and Target Buyer (verified to pre-populate Researcher when starting a new batch!).
    - Live **Fireworks Nexus Status & Speed Test** card (reads `/api/health` + 1-click **"Run 1-Second Nexus Ping"** hitting `/api/stream-test` to show real routed model `deepseek-v4p1-flash-1214-ultrafast`, real TTFT, and tok/s right in settings!).
    - Clear All Local Data button with clean inline confirmation (never accidental 1-click wipe without confirm, cleanly clears both saved batches and angle memory).
    - Verify in Chromium (`1280×800` + `375×812`) and commit.

---

## Phase 3 · Live Fireworks E2E QA & Automated Browser Suite

- [x] **T08 — Live Fireworks Nexus E2E Verification Across Full Multi-Route Flow**
  - Evidence: live `pnpm start` on port 3099 — landing CTA → `/app?preset=founder-services&autorun=1` → URL auto-stripped to `/app`, refresh no-retrigger; services batch 4.9s / 7,289 tok / 1,483 tok/s on `deepseek-v4p1-flash-1214-ultrafast`, roto-rooter + servpro Skip, 3 regional Top 3, `[[sig:N]]` 100% intact, skip followups empty, anti-bump clean, CSV/Copy marker-free; Cost & Margin re-angle 3.8s snapshot, Compare Angles + 104ms cached toggle back + saved history updated (added `updateSavedBatch`); SaaS batch 3.9s with stripe.com Skip; goettl.com HTTP-403 blocked → manual-note recovery synced verdict + saved batch. Added tail-latency hedge (`streamFireworksCompletionHedged`) fixing 7–8s straggler rows (batch ~9–19s → 3.9–4.9s). typecheck/build/test 11/11/taste PASS; 0 console errors.
  - Boot production build (`pnpm build && pnpm start`) with `.env.local` (`UV_THREADPOOL_SIZE=16`, `FIREWORKS_MODEL=nexus`) and test REAL live flows end-to-end:
    - Landing `/` → click `"Run 10 Accounts Live (~5s)"` → lands on `/app?preset=founder-services&autorun=1` → streams 10 real HVAC/plumbing sites → auto-strips `autorun=1` from URL via `router.replace` so refreshing does NOT endlessly re-trigger!
    - Verify real wall time, tokens, tok/s, `roto-rooter.com` & `servpro.com` honestly flagged as Skip, Top 3 regional operators, `[[sig:N]]` 100% highlight integrity, zero raw brackets in Copy/CSV, Day-3/Day-7 anti-bump checks, and auto-save into `localStorage` batch history.
    - Run Whole-Batch Live Re-Angle (`Cost & Margin` or `Missed Demand`) → verify ~2s zero-recrawl rewrite, Compare Angles strip, instant `0ms` cached toggle back, and saved batch history update.
    - Run Preset 2 (`founder-saas`) live → verify `stripe.com` skipped, real signals pulled, saved as 2nd batch in Dashboard Recent Batches.
    - Test bot-block recovery (`goettl.com` + `resend.com`) → verify manual-note recovery works cleanly and syncs to verdict & saved batch.
    - Tune prompts (`src/lib/prompts.ts`) or client state if ANY quality roughness or timing glitch shows up. Commit cleanly.

- [x] **T09 — Repeatable Automated Chromium E2E & Regression Suite**
  - Evidence: added dependency-free `tests/e2e-ui.mjs` (`pnpm test:e2e`, spawns isolated `next start` + headless Chrome/CDP, self-cleans); 11/11 pass covering `/`, `/login`, all 4 `/app` tabs, cold empty states, populated reopen, `[[sig:N]]` click-to-pin, Weekly Plan Contacted logging + reload persistence, profile switch/save-defaults/clear-all-data confirm, Esc modal, 0 overflow at 1440×900/1280×800/375×812 on every route+tab, 0 console/page errors; `pnpm test` 11/11, typecheck/build/taste PASS.
  - Add a repeatable headless Chromium E2E script (`tests/e2e-ui.mjs`, runnable via `pnpm test:e2e`) covering `/`, `/login`, `/app` (all 4 tabs), cold-visit empty states, populated saved-batch reopen, `[[sig:N]]` click-to-pin highlight, Weekly Plan outcome logging & reload persistence, Demo Profile switching & clear-all-data, plus strict assertions for:
    - `0` console errors & `0` uncaught page errors
    - `0` horizontal overflow (`scrollWidth <= clientWidth`) at `1440×900`, `1280×800`, and `375×812` across EVERY route and tab!
  - Run `pnpm test` AND `pnpm test:e2e` cleanly and commit.

---

## Phase 4 · Adversarial Red-Team & Market-Readiness Loops (The Secret Weapon)

- [x] **T10 — Adversarial Red-Team Pass #1: Ruthless Design Director + Solo Founder Critique**
  - Evidence: captured all 8 route/state pairs at 1280×800 & 375×812 (`t10-*`, 0 overflow, 0 console errors); wrote `QA_FINDINGS.md` (2 High, 4 Medium, 5 Low); fixed all High/Medium — HUD compression nowrap + compact Cut stats with `consider` count, cold offer textarea rows=3 + label, sidebar role no-truncate, preset card "Run 10 live" nowrap, removed "SSRF-guarded" jargon from landing proof strip; re-captured & re-inspected; typecheck/build/test 11/11/test:e2e 11/11/taste PASS.
  - Capture real screenshots of EVERY route & state (`/`, `/login`, `/app` Dashboard empty & populated, Researcher cold & live results, Weekly Plan with drawer open, Demo Profile) at `1280×800` and `375×812` into `.qa-screenshots/`.
  - Audit every screen ruthlessly as (a) a tired **Buildathon Startup Judge**, (b) a **non-technical solo founder**, and (c) a **Linear/Stripe Design Director**.
  - Write EVERY concrete weakness found (visual clutter, weak hierarchy, confusing copy, awkward wrapping, slow/janky transitions, missing affordances, anything that feels "demo-ish" instead of launchable) into `QA_FINDINGS.md` ranked High / Medium / Low.
  - Fix **ALL High and Medium visual/UX/copy weaknesses**, re-run `pnpm typecheck && pnpm build && pnpm test && pnpm test:e2e`, re-inspect screenshots to verify every fix actually improved the UI, update `QA_FINDINGS.md` with resolutions, and commit cleanly!

- [x] **T11 — Adversarial Red-Team Pass #2: Edge Cases, Race Conditions, State Resilience & Craft Polish**
  - Evidence: fixed H3 Stop stuck spinners (rows marked stopped+retryable), H4 stale-run race clobbering new telemetry/timer/re-angle (runId guards), M5 corrupt localStorage rows/verdict/snapshots/outcomes crash risk (sanitizers), M6 messy-paste invalid count; live Chromium verified truncated+malformed storage self-heal, Stop→SaaS rapid switch = 1 clean saas batch, tab-switch mid-run completes, 14-line messy paste = `4 invalid skipped · 9 / 10` with 0 SSRF leaks and blocked rows isolated, older batch reopen→re-angle (~1.5–2.1s, updated in place)→CSV columns/formula-escape/no-marker/No-Skips verified; regression tests added (`tests/angle-memory.test.ts`, `tests/domains-csv.test.ts`, malformed-row unit test, 3 new E2E tests); typecheck/build/test 21/21/test:e2e 14/14/taste PASS; 0 console errors. Details in `QA_FINDINGS.md`.
  - Attack the app like a QA breaker:
    - Corrupted/truncated JSON in `localStorage` (`salvo_demo_workspace_v1`, `salvo_angle_memory_v1`) → must self-heal cleanly without crashing.
    - Starting a batch then immediately switching tabs (`Researcher` → `Dashboard` → `Researcher`) or clicking `Stop` or clicking a different preset rapidly → verify zero stuck spinners, zero orphan streams, zero state corruption.
    - Pasting 14 messy inputs (duplicates, `http://localhost:3000`, `127.0.0.1`, `8.8.8.8`, `javascript:alert(1)`, `https://www.LINEAR.app/pricing/`, dead domain `does-not-exist-salvo-9999.xyz`, blocked `goettl.com`) → verify graceful UI counts, zero SSRF leaks, clean per-row isolation.
    - Re-opening an older saved batch from Dashboard, then re-angling it, then exporting CSV → verify CSV columns (`weekly_slot`, `email_body`, `followup_day3`, `followup_day7`, `linkedin_dm`), formula escaping, and zero `[[sig:N]]` artifacts.
    - Inspect all unit + E2E tests and add regression tests for every bug caught!
  - Fix every single issue discovered, verify all tests pass, and commit cleanly!

---

## Phase 5 · Final Launch-Readiness Sign-Off

- [x] **T12 — Final Verification Gate, Docs Alignment & Demo Script Refresh**
  - Evidence: aligned `AGENTS.md`, `README.md`, `docs/product-spec.md`, `docs/taste-and-design.md`, `docs/architecture.md`, `docs/nexus-qa-and-demo.md` with the full multi-route product, hedged streaming, sanitizers, `updateSavedBatch`, `pnpm test:e2e`, verified local Bandung timings (labeled; Vercel US-East re-measure noted), and refreshed multi-route 90s demo script; `/`, `/login`, `/app`, `/icon`, `/opengraph-image`, `/api/health` all HTTP 200; full gate PASS: typecheck + build, `pnpm test` 21/21, `pnpm test:e2e` 14/14, taste grep PASS; `QA_FINDINGS.md` has 0 open High/Medium; git clean, no `.env.local` tracked.
  - Verify `AGENTS.md`, `README.md`, `docs/product-spec.md`, `docs/taste-and-design.md`, `docs/architecture.md`, and `docs/nexus-qa-and-demo.md` accurately reflect the complete multi-route product (`/`, `/login`, `/app` Dashboard / Researcher / Weekly Plan / Demo Profile), updated 90-second demo script (incorporating Landing → 1-click Live Run → Verdict → Evidence Trace → 2s Re-angle → Weekly Plan → Dashboard), and fresh verified local timings (clearly labeled local Bandung; ready for final Vercel US-East numbers when user deploys).
  - Verify `src/app/icon.tsx` and `src/app/opengraph-image.tsx` render HTTP 200 cleanly.
  - Run FULL final verification gate:
    1. `pnpm typecheck && pnpm build`
    2. `pnpm test`
    3. `pnpm test:e2e`
    4. `grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"`
    5. `git status` clean (zero untracked secrets or `.env.local` in git!).
  - Confirm ZERO open High/Medium items in `QA_FINDINGS.md`.
  - Commit cleanly, then change the status marker below from `IN_PROGRESS` to `ALL_TASKS_VERIFIED_AND_DONE`.

---

<!-- AUTONOMOUS LOOP SENTINEL (only change when T01-T12 are ALL [x] and all gates pass) -->
STATUS: ALL_TASKS_VERIFIED_AND_DONE


---

## Phase 6 · Post-Roadmap Evolution (completed after T12)

- [x] **T13 — Full Node Canvas & Single-Page Workspace** — canvas default (pan/zoom/pinch/drag/minimap), account nodes with favicons/score rings/status chains, drawer, toolbar HUD/actions/filters, Sections toggle.
- [x] **T14 — Local Accounts (Register / Login / Recovery)** — PBKDF2 auth, per-account workspace snapshots, recovery codes, change/delete password flows, protected `/app`.
- [x] **T15 — Engine Hardening** — quote grounding verification, prompt-injection wrapping, deterministic score enforcement, 429/5xx retry, timeouts, token budgets, crawler charset/JSON-LD/cache, server-side suppression, API rate/body guards, structured logs.
- [x] **T16 — P0/P1/P2 Feature Completion** — CSV/TXT import, dedupe/suppression, JSON backup/restore, Markdown/ICS/print, evidence links, contact hints, saved offers library, compare batches, CSV formats, draft editing, PWA shell, design/QA audit passes #1–#18.
