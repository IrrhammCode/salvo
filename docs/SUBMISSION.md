# Salvo — Submission Pack

**Fireworks Ultra-fast Buildathon · Startup Track · Dec 2026** · **Live:** https://salvo-snowy.vercel.app · **Repo:** https://github.com/IrrhammCode/salvo

> The outbound researcher for solo founders: judges 10 accounts a week against their live websites with grounded evidence, drafts a 3-touch email sequence in ~5 seconds, then handles the replies — with conversation memory.

---

## 1. The problem

Solo founders know they should do outbound, but:
- manual research takes 15–30 minutes per prospect and still comes out generic;
- AI email writers hallucinate facts ("congrats on the Series B" when there wasn't one), destroying credibility;
- 70% of people stop after one email, yet 42% of replies come from follow-ups;
- replies get mishandled (unsubscribe not suppressed, out-of-office kills the sequence, "not now" vanishes without a reminder);
- enterprise tools (Clay / Instantly / lemlist / Smartlead) are expensive and heavy for one person.

## 2. The solution

Salvo is a **local-first outbound researcher + reply desk** for a single founder:

| Area | Features |
|---|---|
| **Research & scoring** | Live crawl (hedged apex/www race, subpages pricing/careers/services, JSON-LD/OG, charset detection, 5-minute cache, SSRF guard), 3–5 verbatim signals, explainable score `Segment Fit /30 + Budget Signal /25 + Timing Signal /25 + Contact Access /20` summed deterministically in code, verdict `contact / consider / skip` + reason. |
| **Drafting** | 3-touch email (Day 0 / Day 3 / Day 7) + LinkedIn DM + **alt subject A/B**, clickable `[[sig:N]]` citations back to the source, **grounding verification** (quotes not found in crawled text are dropped), prompt-injection hardening, **Send-Readiness Audit** (brevity, clichés, hype, links, subject lint 36–50 chars, opt-out footer), CAN-SPAM compliance. |
| **Engine** | Fireworks Nexus (`deepseek-v4p1-flash-1214-ultrafast`), SSE streaming, 2s hedging, 429/5xx retry, per-row timeouts, token budgets, one retry on empty/unparseable output, verdict domain anti-hallucination. |
| **Conversation loop** | Local thread per account: Email 1 (on **Contacted**), Day 3/7/break-up (on **Mark sent**), sent replies, prospect replies + **AI triage** (Interested / Not now / Not interested / Unsubscribe / Out of office / Referral / Unclear) + summary + next step + editable draft. **Multi-turn memory**: the model reads the last 8 messages; status/suppression decisions are deterministic (unsubscribe & OOO always win). Manual class override. Reconnect reminders for "not now". |
| **Daily cockpit** | Today inbox (Replies awaiting your answer, reconnect reminders, follow-up queue, re-check contacted sites), Batches (Angle × outcome, Reply outcomes: median first reply, winning touch, triage distribution). |
| **Quality & deliverability** | Sender health (MX/SPF/DKIM/DMARC over DNS-over-HTTPS) + 7-day sending pace, contact quality (Named/Free-mail/Shared inbox/Invalid) + Check MX, subject lint, Quality Lab (golden evals + trace log), Engine scorecard CLI. |
| **Integrations (optional, in-app)** | Configure in **Settings → Integrations** (saved in the browser, sent per request; server env vars remain a fallback): **SMTP** to send Email 1 & replies from your own mailbox, **IMAP** to sync incoming replies into threads + auto-triage, **HubSpot** to push contacts + outcomes. Without them everything still works (copy/export + manual log). |
| **Data** | Local PBKDF2 accounts, single workspace, JSON backup/restore, CSV/Markdown/ICS export, webhook, suppression, right-to-erasure, retention purge, PWA. |

## 3. Demo video (English)

| File | Content |
|---|---|
| `docs/demo/salvo-demo.mp4` | **Final edit (2:05, 1920×1080, 26 MB)** — Remotion: animated intro, live footage + chapter pills + lower-third captions + progress bar, English voice-over per scene, synthesized background music, outro. |
| `docs/demo/salvo-demo-720p.mp4` | Lightweight upload copy (7 MB). |
| `docs/demo/salvo-demo-simple.mp4` | Plain version without intro/outro/music. |
| `docs/demo/salvo-demo-poster.jpg` | Thumbnail. |
| `docs/demo/salvo-demo.srt` | Subtitles (English). |
| `docs/demo/salvo-demo-script.md` | Transcript + timestamps + edit notes. |
| `demo-video/` | Remotion project (`pnpm studio` to edit). |
| `scripts/demo-record.mjs` | Automated recorder (headless Chrome + CDP). |

Video flow: Landing → Register (local account + workspace "SignalCut Outbound") → Sign out & Sign in → Live run **signalcut.tech** + 4 more domains → Results (SignalCut considered, 4 skipped) → Drawer (score, evidence, audit) → Contacted → Interested reply → editable draft → second reply multi-turn (AI remembers "Tuesday 10am" + "target list") → Replied → Today inbox → Reply outcomes → Sender health DNS → Integrations → Quality lab.

## 4. Run locally

```bash
pnpm install
cp .env.example .env.local   # set FIREWORKS_API_KEY (required); SMTP/IMAP/HUBSPOT optional (or configure in-app)
pnpm build && pnpm start     # http://localhost:3000
```

Architecture: `docs/architecture.md` · design: `docs/taste-and-design.md` · recording runbook: `docs/screen-record-runbook.md`.

## 5. Verification evidence (all run on the final branch)

| Suite | Coverage | Result |
|---|---|---|
| `pnpm typecheck && pnpm build` | TypeScript + Next production build | clean |
| `pnpm test` | Unit/regression (engine, grounding, prompts, auth, workspace, threads, reply triage, reminders, integrations: mock SMTP, mock HubSpot, IMAP parser, crawler helpers) | **98/98** |
| `pnpm test:e2e` (`tests/e2e-ui.mjs`) | Headless Chromium: landing, auth, canvas, drawer, conversation loop, OOO, reminders, override, pacing, analytics, overflow at 3 viewports, 0 console errors | **21/21** |
| `node scripts/live-e2e.mjs` | Live Fireworks, 4 domains: batch, verdict, re-angle, recovery, CSV, auth reload | **17/17** |
| `node scripts/signalcut-e2e.mjs` | Full live lifecycle on `signalcut.tech` (register → research → send → reply → triage → multi-turn → outcome → reload) | **18/18** |
| `node scripts/feature-audit.mjs` | Live feature audit (settings, export/backup, PWA, quality lab, etc.) | **41/41** |
| `node scripts/integrations-e2e.mjs` | Mock SMTP + mock HubSpot + isolated Next server + browser: browser-entered credentials, send Email 1, push CRM, IMAP unconfigured, site-check | **18/18** |
| `node scripts/engine-scorecard.mjs` | Live output quality: grounding, honesty, subject lint, skip leaks | **CLEAN** |
| Production (https://salvo-snowy.vercel.app) | Smoke API 21 + UI E2E 21 + lifecycle 18 + live E2E 17 + feature audit 41 + integration UI 4 | **122/122** |
| Taste gate (`AGENTS.md`) | Anti AI-slop grep | **PASS** |

## 6. Honest limitations

- **Salvo does not send email unless you connect SMTP yourself** (Settings → Integrations, stored in the browser — or server env). Same for IMAP (reply sync) and HubSpot. Default: local-first, copy drafts, log to thread.
- **IMAP sync** is tested for parsing/matching/dedupe + route behavior; connecting to a real IMAP mailbox requires your credentials.
- **Paid lead databases & enrichment** (Clay/Apollo) are intentionally not included; Salvo enriches from the prospect's website (emails/phones/socials/text).
- **Accounts & data are local to the browser** — no server sync / multi-device yet (needs a backend + server auth).
- **Model variance**: scores/verdicts can shift a few points between runs (e.g. signalcut.tech 48–60, consider).

## 7. Highlighted technical decisions

- Scores & verdicts are computed in TypeScript, never trusted from the model; missing-signal caps are enforced in code; contact requires score ≥70 + ≥1 grounded signal.
- Grounding: quotes are checked with fuzzy token overlap ≥0.8 (configurable via `SALVO_GROUNDING_MIN_OVERLAP`) against crawled text; failures are dropped.
- Reply triage: classes & status/suppress are deterministic; high-confidence unsubscribe/OOO rules win over the model; the model only sharpens summary & draft.
- Crawler: hedged apex/www + globalThis cache + 3s budget per domain → 5-domain batch in ~4–6 seconds.
- All user state lives in `localStorage` with sanitizers + right-to-erasure + backup/restore; nothing leaves the device except Fireworks (LLM) and DoH (DNS checks).
