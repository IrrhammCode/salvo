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
  grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"
  ```

---

## 2. Live Fireworks QA & Prompt-Tuning Checklist (Run Immediately After Adding Key)

Once you set `.env.local` (`FIREWORKS_API_KEY=fw_...`) and run `pnpm dev`, test **these 8 exact criteria** before recording your video:

### Gate 1 — Fireworks Model & Speed Proof
- [ ] Hit `GET /api/health` → `fireworksConfigured: true`.
- [ ] Run `POST /api/stream-test` → confirm the **routed** model surfaced by Nexus (e.g. `deepseek-v4p1-flash-1214-ultrafast` via `model: "nexus"`) and verify real TTFT (`<500ms`), `reasoning_tokens: 0`, and tok/s.
- [ ] **Nexus-plan keys:** `model: "nexus"` (aliases `auto`, `firerouter`) routes to the current Ultra-fast model; direct `accounts/fireworks/...` model IDs return HTTP 403. Keep `FIREWORKS_MODEL=nexus` in `.env.local` + Vercel env (the app falls back through `auto` → `firerouter` automatically and reports the real routed model to the HUD).

### Gate 2 — Preset 1 ("Founder selling services") Live Check
- [ ] Click **Preset 1 (Founder selling services)** cold (zero typing).
- [ ] First row begins streaming in **`<1.5s`**; full 10-account batch finishes around **`4–7s`** (note: Vercel US-East will be noticeably faster than local Bandung WIB!).
- [ ] **Verdict judgment check:** `roto-rooter.com` and/or `servpro.com` appear under **Skip — Save Your Shot** with explicit franchise disqualifiers (NOT blindly marked Contact!).
- [ ] **Top 3 check:** 3 real regional operators appear under **Worth Your Tuesday** with grounded site evidence (`homepage`, `careers`, `services`, `about`).

### Gate 3 — Preset 2 ("Founder selling SaaS") Live Check
- [ ] Click **Preset 2 (Founder selling SaaS)**.
- [ ] `stripe.com` (and ideally `raycast.com`) flagged as Skip or low-fit with honest reasoning; lean dev-tools (`resend.com`, `mintlify.com`, `trigger.dev`, `dub.co`, `posthog.com`, `linear.app`) show real, verifiable pricing/docs/homepage signals.

### Gate 4 — Interactive Evidence Highlight (`[[sig:N]]`) Hit Rate
- [ ] Inspect 4 different accounts: confirm **>= 80%** of qualified emails show clickable vermilion highlighted phrases (`[1]`, `[2]`) that light up the matching Evidence Chain card on hover & click.
- [ ] Click **Copy** and **Copy 3-Touch** → paste into a scratch editor and confirm **zero `[[sig:1]]` or `[[/sig]]` artifacts** leak into copied text or exported CSV.

### Gate 5 — Second Speed Moment (Whole-Batch Re-Angle + Compare Strip)
- [ ] Click **Cost & Margin** (or **Missed Demand**) on the completed batch.
- [ ] Verify all 10 accounts rewrite in parallel in **`~1.5–3s`** with zero re-crawl, Verdict refreshes cleanly, and **Compare Angles** strip appears with grounded counts + strongest hook + winner.
- [ ] Click back to **Evidence-Led** → verify instant **`0ms`** cached swap!

### Gate 6 — Weekly Rhythm, Follow-Ups & Local Angle Memory
- [ ] Switch to **This Week's Plan** → verify clean stacked swimlanes (`Today (Tuesday)` · `Thursday Wave` · `Skip Entirely`) with zero cramped text.
- [ ] Check `Email 1 | Day 3 | Day 7` tabs on a `Contact` account → confirm Day 3 & Day 7 are `<50 words` and pass the **Send-Readiness Audit** (zero *"just bumping"* / *"circling back"*).
- [ ] Click **Contacted** and **Replied** on 1–2 accounts → reload page → verify honest **`Local memory:`** banner appears and auto-selects the winning angle; click **Clear local memory** → disappears completely.

### Gate 7 — Bot-Block Fallback & Failure States
- [ ] Test a custom batch containing 1 blocked domain (e.g., `goettl.com`) + 2 normal domains (`linear.app`, `resend.com`) → confirm the 2 normal rows complete cleanly while `goettl.com` displays the amber **Crawl Blocked** recovery card; paste a 1-line note → **Judge & Draft From Note** succeeds cleanly and updates the Verdict.

### Gate 8 — Cold Visit & Mobile Width (`375px`) Test
- [ ] Open deployed Vercel URL in an **Incognito window** at desktop (`1280×800`) → headline, both presets, and command bar fit cleanly above the fold.
- [ ] Resize to `375px` mobile width → zero horizontal scroll overflow, readable HUD 2×2 grid, clean stacked inspector.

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
1. **The Editorial Verdict + Live Telemetry HUD:** Dark masthead `"THE VERDICT · THIS WEEK'S 10"`, HUD showing `2.5 hrs → [X.X]s` + live `tok/s`, ranked Top 3 *"Worth Your Tuesday"* side-by-side with *"Skip — Save Your Shot"* naming real franchise/enterprise disqualifiers (`roto-rooter.com`, `servpro.com` or `stripe.com`).
2. **Evidence-to-Email Trace + Explainable Score:** Account Inspector showing `Score Breakdown: 84 = 26 + 22 + 20 + 16`, a vermilion-highlighted email phrase (`[1]`) actively lighting up the exact pulled website quote (`PRICING` / `SERVICES`) right below, alongside the `Email 1 | Day 3 | Day 7` tabs and `Send-Readiness Audit`.
3. **Whole-Batch Live Re-Angle + Compare Angles Strip + This Week's Plan:** Side-by-side `Compare Angles` cards (`Evidence-Led` vs `Cost & Margin` rewritten in `[1.X]s`) above the `This Week's Plan` (`Today (Tuesday)` / `Thursday Wave` / `Skip Entirely`) swimlanes.

### 90-Second Beat-by-Beat Demo Script

> **0:00–0:15 · The Problem (in your voice)**
> *"I'm a solo founder in Bandung selling into global markets. I don't have $500 a month for Clay or an SDR — and I don't need 500 leads. I need the right 10 accounts this week. Doing that manually takes 15 open tabs and two and a half hours — so research gets skipped, emails go out generic, and deals die because I forget Day-3 follow-ups. So I built **Salvo**."*

> **0:15–0:40 · Live Demo Act 1 — 10 Accounts Judged & Grounded in ~5 Seconds**
> *(Cold screen on Salvo. Click **"Founder selling services"** — or **"Founder selling SaaS"**.)*
> *"One click loads 10 real sites and my offer. Watch the timer at the top — Salvo crawls live homepages, pricing, careers, and services pages in parallel, and the millisecond a site lands, Fireworks Ultra-fast starts streaming. All 10 accounts researched, scored, and drafted in **[X.X] seconds** — **[X,XXX] tokens** at **[XXX] tok/s**."*
> *(Pause 2 seconds on **The Verdict** panel.)*
> *"Most AI tools just blast 10 spam emails. Salvo leads with judgment: here's the pattern across the batch, the **3 accounts worth your Tuesday**, and the ones to **skip** — calling out national franchises like Roto-Rooter and Servpro so I don't waste my shot."*

> **0:40–0:58 · Live Demo Act 2 — Explainable Score + Interactive Proof + Follow-Ups**
> *(Click Rank #1 account. Point at Score Breakdown, then click the highlighted phrase in Email 1, then click Day 3 tab.)*
> *"Every score is pure math — Segment, Budget, Timing, Contact Access — if a signal isn't on the site, it honestly says 'No signal found.' Click any highlighted phrase in the email and it lights up the exact quote pulled from their live page. And because half of founder replies come from follow-ups, Day-3 and Day-7 drafts are ready right here — never 'just bumping' — checked by a real send-readiness audit."*

> **0:58–1:15 · Live Demo Act 3 — The Second Speed Moment (Re-Angle All 10 in ~2s + Weekly Plan)**
> *(Click **Cost & Margin** or **Missed Demand** in the batch re-angle bar. Wait ~2s. Click **This Week's Plan**, then hover **Export CSV**.)*
> *"Here's what Ultra-fast unlocks that slow models can't: one click re-angles all 10 campaigns in parallel from cached crawl in **[1.X] seconds**, refreshes the verdict, and compares which angle earned stronger hooks. Flip to **This Week's Plan** — Tuesday wave, Thursday wave, skips excluded — export one CSV with all three touches and go sell."*

> **1:15–1:30 · Close**
> *"Salvo is the outbound researcher I couldn't afford to hire — built solo from Bandung using Nexus and Fireworks Ultra-fast. Try either preset live right now with no login."*
