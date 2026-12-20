# 04 · Nexus Agent Playbook, Live QA Rubric & Demo Script Kit

This document is your step-by-step operating runbook for:
1. Running **Fireworks Nexus** on this repository (maximizing Nexus judging criteria without breaking taste or invariants),
2. Verifying real Fireworks Ultra-fast live output and tuning prompts before deployment,
3. Shipping cleanly to Vercel, and
4. Recording the **90-second HackerSquad demo video** (Phase 3).

---

## 1. Running Fireworks Nexus on This Repository

**Fireworks Nexus** (`model: "auto"`) routes coding-agent turns to Fireworks' ultra-fast open models (`deepseek-v4p1-flash-1017-ultrafast`, `kimi-k3p1-pro-ultrafast`, etc.) while keeping frontier fallback available for deep architecture turns.

### Official Nexus Setup (Mac / zsh)
```bash
# 1. Install Fireworks Nexus CLI
curl -fsSL https://nexus.fireworks.ai/install.sh | bash

# 2. Authenticate with your Fireworks account / API key
nexus login

# 3. Connect your coding harness (e.g., Claude Code, Cursor, Codex)
nexus claude
# (To revert later: nexus claude off)
```

### How to Direct Nexus Open Models for High-Taste Output
Fast open models routed through Nexus perform dramatically better when given **tight, scoped turns anchored to our repo docs** ([AGENTS.md](../AGENTS.md) and `docs/`):
- **Always point Nexus at `AGENTS.md` on turn 1:** *"Read `AGENTS.md` and `docs/taste-and-design.md` before editing. Never add purple gradients, glassmorphism, emojis, or fake metrics."*
- **Keep each Nexus turn to 1 concrete slice** (e.g., *"Tune prompt JSON compliance for `[[sig:N]]` markers in `src/lib/prompts.ts`"* or *"Polish mobile 375px spacing in `VerdictPanel.tsx`"*).
- **End every Nexus turn with the verification gate:**
  ```bash
  pnpm typecheck && pnpm build
  pnpm test
  pnpm test:e2e
  grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"
  ```

---

## 2. Live Fireworks QA & Prompt-Tuning Checklist (Run Immediately After Adding Key)

Once you set `.env.local` (`FIREWORKS_API_KEY=fw_...`) and run `pnpm dev`, test **these 8 exact criteria** before recording your video:

### Gate 1 — Fireworks Model & Speed Proof
- [ ] Hit `GET /api/health` → `fireworksConfigured: true`, `defaultModel: "nexus"`.
- [ ] In `/app` → **Settings**, click **Run 1-Second Nexus Ping** (or `POST /api/stream-test`) → confirm the **routed** model surfaced by Nexus (`deepseek-v4p1-flash-1214-ultrafast` via `model: "nexus"`), real TTFT, and decode tok/s. **Verified local Bandung (2026-12-17):** TTFT **~1.0–1.1s**, **420–860 tok/s**, 21–43 tokens, 0.97–1.14s total. (Vercel US-East should be faster; re-measure after deploy.)
- [ ] **Nexus-plan keys:** `model: "nexus"` (aliases `auto`, `firerouter`) routes to the current Ultra-fast model; direct `accounts/fireworks/...` model IDs return HTTP 403. Keep `FIREWORKS_MODEL=nexus` in `.env.local` + Vercel env (the app falls back through `auto` → `firerouter` automatically and reports the real routed model to the HUD).
- [ ] **Tail-latency hedge:** `/api/batch` and `/api/reangle` use `streamFireworksCompletionHedged` (duplicate after 2.0s / 2.5s, first completion wins). Without it a single provider-throttled straggler stretched batches to 9–19s; with it, verified local 10-account batches land at **3.9–5.3s**.

### Gate 2 — Landing → Preset 1 ("Founder selling services") Live Check
- [ ] Open `/` at 1280×800 → hero, both CTAs, and honest proof strip fit above the fold; click **Run 10 Accounts Live (~5s) →**.
- [ ] Lands on `/app?preset=founder-services&autorun=1`, streams 10 real HVAC/plumbing sites, and auto-strips the query to `/app` via `router.replace` (refreshing `/app` must NOT re-trigger a run).
- [ ] **Verified local Bandung:** full 10-account batch **4.3–4.9s** (7,100–7,300 tokens, ~1,480–1,650 tok/s aggregate, routed `deepseek-v4p1-flash-1214-ultrafast`); first rows stream within ~1.5s. Re-measure on Vercel US-East for the video.
- [ ] **Verdict judgment check:** `roto-rooter.com` and `servpro.com` appear under **Skip — Save Your Shot** with explicit franchise disqualifiers (NOT blindly marked Contact!).
- [ ] **Top 3 check:** 3 real regional operators appear under **Worth Your Tuesday** with grounded site evidence (`homepage`, `careers`, `services`, `about`).

### Gate 3 — Preset 2 ("Founder selling SaaS") Live Check
- [ ] From `/app` click **Founder selling SaaS** (or open `/app?preset=founder-saas&autorun=1`).
- [ ] **Verified local Bandung:** **3.9–5.3s**; `stripe.com` flagged **Skip** with enterprise disqualifier; lean dev-tools (`resend.com`, `dub.co`, `trigger.dev`, `mintlify.com`, `raycast.com`, `linear.app`, `posthog.com`, `supabase.com`, `cal.com`) show real, verifiable pricing/docs/homepage signals; saved as Alex's batch in Dashboard → Recent Weekly Batches.

### Gate 4 — Interactive Evidence Highlight (`[[sig:N]]`) Hit Rate
- [ ] Inspect 4 different accounts: confirm **>= 80%** of qualified emails show clickable vermilion highlighted phrases (`[1]`, `[2]`) that light up the matching Evidence Chain card on hover & click.
- [ ] Click **Copy** and **Copy 3-Touch** → paste into a scratch editor and confirm **zero `[[sig:1]]` or `[[/sig]]` artifacts** leak into copied text or exported CSV.
- [ ] Check `Email 1 | Day 3 | Day 7` tabs → Day 3/Day 7 are `<50 words`, pass the **Send-Readiness Audit**, and contain zero *"just bumping"* / *"circling back"*; Skip rows have empty follow-ups.

### Gate 5 — Second Speed Moment (Whole-Batch Re-Angle + Compare Strip)
- [ ] Click **Cost & Margin** (or **Missed Demand**) on the completed batch.
- [ ] Verify all 10 accounts rewrite in parallel with zero re-crawl, Verdict refreshes cleanly, and **Compare Angles** strip appears with grounded counts + strongest hook + winner. **Verified local Bandung:** **1.5–3.8s** snapshot (UI wall ~2–4s incl. verdict).
- [ ] Click back to **Evidence-Led** → verify instant cached swap (**~104ms** UI, no `/api/reangle` request).
- [ ] Confirm saved batch history updated in place (same batch id/order; `angleSnapshots` now has both `default` + `cost`).

### Gate 6 — Weekly Plan, Follow-Ups & Local Angle Memory
- [ ] Open **Weekly Plan** in `/app` → verify 3-column `Today (Tuesday)` · `Thursday Wave` · `Skip Entirely` board, `X of Y Tuesday shots marked contacted` progress bar from real marks, `Copy Qualified`, and `Export CSV (No Skips)`.
- [ ] Click an account → Inspector drawer opens (Score Breakdown, `Email 1 | Day 3 | Day 7`, evidence trace, Send-Readiness Audit, LinkedIn DM). Esc closes it.
- [ ] Click **Contacted** / **Replied** on 1–2 accounts → progress bar updates immediately; reload → progress persists; Dashboard shows **Local Angle Performance**; Researcher shows honest **`Local memory:`** banner; **Clear local memory** removes it.
- [ ] **Dashboard:** with 0 batches → Quick-Start guide + 2 launch cards + paste-own-domains (no 0/0/0/0 KPIs); with batches → KPIs, ink Continue banner, Local Angle Performance, Recent Weekly Batches with Top 3 / Skips / Researcher / Weekly Plan / Delete.

### Gate 7 — Bot-Block Fallback, Messy Inputs & Failure States
- [ ] Test a custom batch containing 1 blocked domain (e.g., `goettl.com`) + 2 normal domains (`linear.app`, `resend.com`) → confirm normal rows complete cleanly while `goettl.com` displays the amber **Crawl Blocked** recovery card; paste a 1-line note → **Judge & Draft From Note** succeeds cleanly and syncs to Verdict + saved batch.
- [ ] Paste 14 messy lines (duplicates, `http://localhost:3000`, `127.0.0.1`, `8.8.8.8`, `javascript:alert(1)`, `https://www.LINEAR.app/pricing/`, dead domain) → counter shows `N invalid skipped` + `9 / 10`; zero private-host rows; dead/blocked rows isolated while others finish.
- [ ] Start a batch then click **Stop** → no stuck spinners; rows show the stopped/retry message; 0 batches saved. Start a run, switch Canvas ↔ Sections → run finishes cleanly.

### Gate 8 — Auth, Single-Page Workspace & Mobile Width (`375px`) Test
- [ ] Incognito cold visit: `/` (hero + proof strip above fold at 1280×800) → `/app` redirects to `/login` → register a local account (recovery code shown once) → `/app` canvas opens with the setup form.
- [ ] Sign out → sign in again (data isolated per account), reset password with the recovery code, change password in Settings, delete account (password-confirmed).
- [ ] **Settings:** save default offer/persona, run **Run 1-Second Nexus Ping** → routed model + TTFT + tok/s, **Reset data** (with Undo toast) wipes batches + memory + offers + suppression.
- [ ] Canvas ↔ Sections toggle; verify 0 horizontal overflow at 375px and the PWA manifest link + icons.
- [ ] `pnpm test:e2e` passes (14 checks incl. 0 horizontal overflow at `1440×900`, `1280×800`, `375×812` across every route and tab, 0 console/page errors).

---

## 3. Vercel Production Deploy Commands

```bash
# 1. Authenticate Vercel CLI
npx vercel login

# 2. Link project & push Fireworks key to Production
npx vercel link
npx vercel env add FIREWORKS_API_KEY production
# (Optional if overriding default model:)
# npx vercel env add FIREWORKS_MODEL production

# 3. Deploy to production
npx vercel --prod
```

> **Threadpool note:** `next dev` / `next start` run with `UV_THREADPOOL_SIZE=16` so 10 parallel crawls never serialize on Node's default 4-thread DNS lookup pool (from Bandung, cold DNS lookups can take ~1s each → 3 waves > 2.6s homepage cap). On Vercel, add `UV_THREADPOOL_SIZE=16` to Production env as cheap insurance (US-East DNS is fast, so cold runs are already well inside the 3.0s cap there).

After deploy, immediately smoke-test `https://<your-url>/api/health` and run one full Preset 1 + Re-angle + Weekly Plan timed under 90 seconds.

---

## 4. Phase 3 · 90-Second Demo Video Script & HackerSquad Submission Kit

*(Update the bracketed `[X.Xs]` / `[X,XXX tok/s]` numbers with your exact live Vercel production run right before recording!)*

### Submission Metadata
- **Project Title:** `Salvo — The 5-Second Outbound Researcher for Solo Founders`
- **2-Sentence HackerSquad Description:**
  > Salvo is the outbound researcher for founders who sell it themselves: paste up to 10 prospect domains and your offer, and watch Salvo crawl live websites in parallel, score fit transparently, name who to skip, and draft site-grounded emails with Day-3 and Day-7 follow-ups in ~5 seconds on Fireworks Ultra-fast. One click re-angles the entire week's campaign in ~2 seconds with zero re-crawl and organizes everything into a Tuesday/Thursday founder plan ready for CSV export — no $500/mo Clay budget, no SDR.

### 3 Screenshot-Worthy States to Capture
1. **Landing `/` (before the demo):** editorial hero *"You don't need 500 leads. You need the right 10 this week."* + honest proof strip + Before/After band — establishes the product in <5s.
2. **The Editorial Verdict + Live Telemetry HUD:** Dark masthead `"THE VERDICT · THIS WEEK'S 10"`, HUD showing `2.5 hrs → [X.X]s` + live `tok/s`, ranked Top 3 *"Worth Your Tuesday"* side-by-side with *"Skip — Save Your Shot"* naming real franchise/enterprise disqualifiers (`roto-rooter.com`, `servpro.com` or `stripe.com`).
3. **Evidence-to-Email Trace + Explainable Score:** Account Inspector showing `Score Breakdown: 84 = 26 + 22 + 20 + 16`, a vermilion-highlighted email phrase (`[1]`) actively lighting up the exact pulled website quote (`PRICING` / `SERVICES`) right below, alongside the `Email 1 | Day 3 | Day 7` tabs and `Send-Readiness Audit`.
4. **Whole-Batch Live Re-Angle + Compare Angles Strip + Weekly Plan + Dashboard:** Side-by-side `Compare Angles` cards (`Evidence-Led` vs `Cost & Margin`), the 3-column **Weekly Plan** with execution progress + `Export CSV (No Skips)`, and the **Dashboard** Continue banner + honest KPIs + Recent Weekly Batches.

### 90-Second Beat-by-Beat Demo Script (Multi-Route Product)

> **Verified local Bandung numbers (2026-12-17, `pnpm start` on localhost):** Services batch **4.3–4.9s** · 7,100–7,300 tokens · ~1,480–1,650 tok/s aggregate · routed `deepseek-v4p1-flash-1214-ultrafast`; SaaS batch **3.9–5.3s**; Cost & Margin re-angle **1.5–3.8s** snapshot, cached toggle **~104ms**; Nexus ping **~1.0–1.1s TTFT**, **420–860 tok/s**. Replace bracketed numbers with your Vercel US-East production run right before recording.

> **0:00–0:12 · The Problem (in your voice, over the Landing page `/`)**
> *"I'm a solo founder in Bandung selling into global markets. I don't have $500 a month for Clay or an SDR — and I don't need 500 leads. I need the right 10 accounts this week. Doing that manually takes 15 open tabs and two and a half hours — so research gets skipped, emails go out generic, and deals die because I forget Day-3 follow-ups. So I built **Salvo**."*

> **0:12–0:30 · Landing → 1-Click Live Run (~5s)**
> *(On `/`, click the vermilion secondary CTA **"Run 10 Accounts Live (~5s) →"**. It lands on `/app?preset=founder-services&autorun=1`, streams 10 real HVAC/plumbing sites, and strips the query to `/app`.)*
> *"One click from the landing page loads 10 real sites and my offer. Watch the timer — Salvo crawls live homepages, pricing, careers, and services pages in parallel, and the millisecond a site lands, Fireworks Nexus Ultra-fast starts streaming. All 10 accounts researched, scored, and drafted in **[4.9] seconds** — **[7,289] tokens** at **[1,483] tok/s**."*
> *(Pause 2 seconds on **The Verdict** panel.)*
> *"Most AI tools just blast 10 spam emails. Salvo leads with judgment: here's the pattern across the batch, the **3 accounts worth your Tuesday**, and the ones to **skip** — calling out national franchises like Roto-Rooter and Servpro so I don't waste my shot."*

> **0:30–0:46 · Evidence Trace + Explainable Score + Follow-Ups**
> *(Click Rank #1 account. Point at Score Breakdown, click the highlighted phrase in Email 1, then click Day 3 tab.)*
> *"Every score is pure math — Segment, Budget, Timing, Contact Access — if a signal isn't on the site, it honestly says 'No signal found.' Click any highlighted phrase in the email and it lights up the exact quote pulled from their live page. And because half of founder replies come from follow-ups, Day-3 and Day-7 drafts are ready right here — never 'just bumping' — checked by a real send-readiness audit."*

> **0:46–1:02 · Second Speed Moment — Re-Angle All 10 in ~2s (Zero Re-Crawl)**
> *(Click **Cost & Margin** in the batch re-angle bar. Wait ~2s for Compare Angles.)*
> *"Here's what Ultra-fast unlocks that slow models can't: one click re-angles all 10 campaigns in parallel from cached crawl in **[2.1] seconds**, refreshes the verdict, and compares which angle earned stronger hooks. Click back to Evidence-Led and it's instant — cached, zero milliseconds."*

> **1:02–1:20 · Weekly Plan Execution + Dashboard**
> *(Open **Weekly Plan** in the sidebar. Click an account → Inspector drawer. Log **Contacted** → progress bar moves. Close, open **Dashboard** → Continue banner, KPIs, Local Angle Performance, Recent Weekly Batches.)*
> *"Flip to **Weekly Plan**: Tuesday wave, Thursday wave, skips excluded. Mark who you contacted — the progress bar is real, straight from my local marks. Copy all qualified drafts, or export one CSV with all three touches and no skips. Back on the Dashboard, everything is computed from real runs in this browser — no seeded numbers."*

> **1:20–1:30 · Close (Settings + Account)**
> *(Briefly show **Settings** → Run 1-Second Nexus Ping → routed model + TTFT, or the local account / recovery code.)*
> *"No server database, no sending — local accounts and drafts stay in your browser, and you can test the live Nexus ping yourself. Salvo is the outbound researcher I couldn't afford to hire — built solo from Bandung using Nexus and Fireworks Ultra-fast."*
