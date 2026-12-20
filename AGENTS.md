# AGENTS.md — Salvo Engineering & Taste Contract (for Fireworks Nexus & Coding Agents)

Read this file first before modifying anything in this repository.

## 1. What Salvo Is
**Salvo** is the outbound researcher for **solo founders and 2–3 person teams doing founder-led sales** — built for the **Fireworks Ultra-fast Buildathon (Startup Track, Dec 14–20, 2026)**.

- **One-liner:** *"Salvo is the outbound researcher for founders who sell it themselves: the right 10 accounts this week — judged, grounded in live site evidence, and drafted with Day-3/Day-7 follow-ups in ~5 seconds. No Clay budget, no SDR."*
- **Core thesis:** **Judgment over volume.** Ten accounts is a founder's weekly selling capacity, not a demo limit. Salvo wins by naming who is *Worth Your Tuesday*, who to *Skip — save your shot*, and proving every line against live crawled websites at Ultra-fast speed.

### Multi-Route Product Architecture
Salvo is a complete startup product with three routes:
- **`/` — Editorial Landing Page:** Slim header (Salvo mark · `How it works` · `Demo accounts` · `Sign in` · vermilion `Open Demo App →`), hero above the fold on 1280×800, an **honest proof strip** (real architecture/benchmark facts only), a Before/After band, a "Who it's for" scope band, a 1-click **Judge Demo Access** band (`#demo`), an FAQ accordion, a closing CTA band, and a quiet footer (`Built with Nexus / Fireworks Ultra-fast`). **No mock or static-preview sample data on the landing page** — sample accounts/scores appear only in the live workspace. Swiss editorial restraint — Linear/Resend discipline, zero AI slop.
- **`/login` — Local Account Entry:** Create-account / sign-in tabs with name, email, password (+ confirm, show/hide), a one-time **recovery code** shown after registration (hashed + stored for password reset), "Forgot password? Use recovery code" reset flow, and `?switch=1` to show the form while signed in. Passwords are salted + hashed with PBKDF2-SHA256 in the browser (Web Crypto, 100k iterations); accounts/session live in `localStorage` (`src/lib/auth.ts`), no server and no database. Each account gets an isolated workspace data snapshot; sign-out stashes the account data and clears active keys; Settings has Account (sign out / switch account / delete account with password) and Change password. Honors a sanitized `?next=/app...` path.
- **`/app` — Full Node Canvas + Sections Workspace:** First run after auth prompts **Create your workspace** (name stored in `WorkspaceStore.name`, renameable in Settings, shown on the canvas Workspace node and header; Reset data keeps the name). Default view is an interactive node canvas (`NodeCanvas`: pan, zoom, draggable nodes, curved animated edges, minimap) with stages → verdict → account nodes → week lanes; `Canvas / Sections` toggle switches to the single-page detailed view (no sidebar, no tabs) with a slim sticky top bar (Salvo mark → `/`, local workspace label, live Fireworks Nexus status pill → Settings, `How it works`) and a compact sticky section jump bar (`Flow` · `Results` · `This week` · `Batches` · `Settings`). Sections top-to-bottom: **Hero** (greeting, 4 honest local KPI cards, ink Continue banner, Local Angle Performance; cold visit = 3-step Quick-Start guide), **Flow** (5-node `NodePipeline` — Input → Crawl → Judge → Outreach → This week — on an SVG dot-grid canvas with live progress/step counts, followed by the full `SalvoWorkspace` engine whose latest saved batch auto-loads), **Results** (verdict + HUD + re-angle strip + account node cards with inline `StatusChain` `Not contacted → Contacted → Replied`, filter chips with counts, and the inline Account Inspector), **This week** (`WeeklyPlanBoard` 3-column board + progress bar + export + inspector drawer), **Batches** (Recent Weekly Batches table), **Settings** (workspace defaults, export & backup: JSON backup/restore, Markdown plan, ICS follow-ups, CSV formats, print; saved offers library; suppressed domains; Nexus health + `Run 1-Second Nexus Ping`; Clear All Local Data). There are no demo profiles, no presets, and no `/login` route: a cold visit opens the workspace canvas with the **setup form** (offer, target buyer, 10 domains with CSV/TXT import + paste parsing, angle, optional custom tone) and `?setup=1` opens it directly.

Detailed references live in `docs/`:
- `docs/product-spec.md` — Positioning, user persona, feature scope, honesty constitution, outbound copy benchmarks.
- `docs/taste-and-design.md` — Visual design system, exact color/typography tokens, layout rules, anti-AI-slop ban list, founder copy voice.
- `docs/architecture.md` — Streaming SSE pipeline, Fireworks Ultra-fast client, complete file ownership map, hard invariants.
- `docs/nexus-qa-and-demo.md` — Nexus CLI workflow, live Fireworks QA rubric, Vercel deploy steps, 90-second demo script.

---

## 2. Hard Product & Honesty Rules (Never Violate)
1. **No server auth/database, no sending email, no CRM sync.** Accounts are local-only: register/sign in on `/login`, passwords salted + PBKDF2-hashed in the browser, session + per-account workspace data in `localStorage` (`src/lib/auth.ts`, `src/lib/demo-workspace.ts`, zero DB). `/app` redirects unauthenticated visitors to `/login`. No demo profiles, no sample accounts. Ends at drafts + weekly plan + CSV/clipboard export.
2. **No fake metrics anywhere:** Zero invented reply percentages (`"78% reply chance"`), zero fake user counts, zero testimonials, zero `"Trusted by"`. Dashboard KPIs are computed strictly from real `localStorage` runs and founder outcome marks — never seeded or invented. Saved Weekly Batches are strictly real runs executed in this browser (cap: last 8), NEVER fake history.
3. **Explainable scoring in code:** `icpScore` MUST always be computed in TypeScript (`src/lib/prompts.ts`) as `segmentFit + budgetSignal + timingSignal + reachability` (`30 + 25 + 25 + 20 = 100`). Missing site evidence must say `"No signal found"`. `reachability` strictly means public site contact/booking/team access (never claim email verification).
4. **Judgment over spam:** `Skip` accounts intentionally omit Day-3/Day-7 follow-ups and are excluded from CSV export by default (`No Skips`).
5. **Local memory honesty:** `src/lib/angle-memory.ts` and `src/lib/demo-workspace.ts` (`localStorage` only) must ONLY display memory banners / history when the founder actually marked `Contacted` or `Replied` or ran a real batch, labeled `Local memory` with a 1-click clear button. **Reset data** on the canvas / Clear All Local Data in Settings clears saved batches and angle memory; the suppression list is managed separately in Settings.

---

## 3. Hard Visual Taste & Anti-AI-Slop Rules
- **Style:** Swiss Editorial Modernism 2.0 × Linear/Raycast utility precision on warm alabaster paper.
- **Exact Tokens (`src/app/globals.css`):**
  - Canvas `#FAFAF8` (`bg-canvas`), Surface `#FFFFFF` (`bg-surface`), Subtle `#F4F3EF` (`bg-surface-subtle`)
  - Ink `#111110` (`text-ink`), Muted `#5C5B57` (`text-ink-muted`), Subtle `#75736D` (`text-ink-subtle`)
  - Hairline borders `#E6E4DE` (`border-border`), Strong `#D3D0C8` (`border-border-strong`)
  - **Single Accent:** Signal Vermilion `#E54D1F` (`bg-accent` / `text-accent`), Soft `#FFF2ED` (`bg-accent-soft`)
- **Typography:** `Archivo` (display headlines at weight 800–900, tight tracking; UI at 400–600) + `JetBrains Mono` (domains, scores, timers, tok/s, source pills). Always apply `tabular-nums` to all timers, scores, and token counters.
- **Brand Mark & Motion:** Custom Salvo mark (`src/components/SalvoLogo.tsx`) — three ascending volley strokes on an ink tile, leading stroke vermilion. Motion is tasteful and stateful: staggered hero fade-up, scroll reveals (`Reveal`), route transition (`src/app/template.tsx`), drawer/modal transitions, card hover lift, animated pipeline connectors (dash-flow when running) and score bars. All motion respects `prefers-reduced-motion`. No decorative blobs, loops, or bounce gimmicks.
- **Strictly BANNED (0 matches allowed in `src/`):**
  - Purple / indigo / violet hues or decorative gradients (`purple-*`, `indigo-*`, `violet-*`, `bg-gradient-to-*`)
  - Glassmorphism (`backdrop-blur-*`)
  - Any emoji in UI (`🔥`, `🚀`, `⚡`, `🤖`, `✅`, `❌`) — use crisp `lucide-react` stroke icons only
  - AI-slop landing patterns: fake testimonials, fake user/logo counts, `"Trusted by"`, pricing tiers, hype superlatives, animated decorative blobs
  - Dark-mode/purple dashboard chrome, neon glow, glassy cards

The `/` route is deliberately a **restrained Swiss Editorial Landing Page** (editorial typography + hairline grids + one vermilion accent), NOT a generic SaaS marketing template. `/app` is a working workspace, not a landing page: a cold visit lands on the node canvas with the setup form open.

---

## 4. Technical Invariants
- **API guards:** every POST route runs `guardApi` (`src/lib/api-guard.ts`): Content-Length body caps + sliding-window rate limits per IP (in-memory, or Upstash Redis when `UPSTASH_REDIS_REST_URL/TOKEN` are set), structured JSON logging via `logEvent`.
- **PWA:** `public/manifest.webmanifest` (icons 192/512/maskable), `public/sw.js` offline shell (network-first, API skipped), `PwaRegister` in layout.
- **Speed budgets:** Per-domain crawl hard cap `3000ms` (`src/lib/crawler.ts`); first rows stream `<1s`; full 10-account batch `~5s`; whole-batch re-angle (`POST /api/reangle`) `~2s` using client-cached crawled text (**never re-crawl on re-angle**).
- **SSRF guard:** Domain parsing & validation MUST go through `src/lib/domains.ts` (shared by client + server) blocking private IPs, localhost, raw IP literals, and post-redirect unsafe hosts.
- **Evidence linking:** Cold emails wrap signal references in `[[sig:N]]...[[/sig]]`. Always strip markers via `stripSignalMarkers()` before copy, word-count audit, or CSV export.
- **Race & failure isolation:** Every row in `/api/batch` and `/api/reangle` runs inside `Promise.allSettled`; one blocked domain never breaks the other 9. Keep `runIdRef` + `verdictAbortRef` intact so cancelled/stale runs never overwrite fresh UI state (all cleanup paths — runBatch end/catch, re-angle finally, single-row finally — are guarded by `runIdRef.current === currentRunId`). `Stop` must move non-terminal rows out of `queued/crawling/streaming` so no spinner is ever stuck.
- **Tail-latency hedge:** `/api/batch` and `/api/reangle` use `streamFireworksCompletionHedged` (`src/lib/fireworks.ts`): if a stream hasn't finished after `hedgeAfterMs` (2000ms batch / 2500ms re-angle), one duplicate request is fired and whichever completes first wins. Normal rows (~1.4–2.0s) never trigger it; a single provider-throttled straggler no longer stretches the 10-account batch past ~5s.
- **Storage resilience:** `src/lib/demo-workspace.ts` (`sanitizeRow`, `sanitizeVerdict`, `sanitizeAngleSnapshots`) and `src/lib/angle-memory.ts` (`sanitizeOutcome`) coerce/drop malformed persisted entries so truncated or corrupted `localStorage` self-heals without crashing the UI. `updateSavedBatch` updates a saved batch in place after re-angle / single-row recovery.
- **Fireworks API:** Uses `https://api.fireworks.ai/inference/v1/chat/completions`, default model `"nexus"` (the Nexus-plan router alias serving the current Ultra-fast model, e.g. `deepseek-v4p1-flash-1214-ultrafast`; overridable via `FIREWORKS_MODEL`), fallback chain `["auto", "firerouter"]` (HTTP 404/403 model-not-enabled also triggers fallback), `reasoning_effort: "none"` (with clean retry without the flag if a route rejects it) so hidden reasoning tokens never bloat TTFT or truncate JSON, `perf_metrics_in_response: true`, `stream_options: { include_usage: true }`. The real routed model surfaced from stream chunks (`parsed.model`) is reported to the HUD via `batch_model`.

---

## 5. Mandatory Verification Gate (Run After Every Edit)
```bash
pnpm typecheck && pnpm build
grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"
pnpm test
pnpm test:e2e   # headless Chromium suite (spawns isolated next start on :3099)
```
