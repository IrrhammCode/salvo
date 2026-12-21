# Salvo

**The outbound researcher for founders who sell it themselves:** the right 10 accounts this week — judged, grounded in live site evidence, and drafted with Day-3/Day-7 follow-ups in ~5 seconds. No Clay budget, no SDR.

Built for the **Fireworks Ultra-fast Buildathon (Startup Track, Dec 14–20, 2026)**.

**Live demo:** https://salvo-snowy.vercel.app

## Demo video (2:21)

- **[`docs/demo/salvo-demo.mp4`](./docs/demo/salvo-demo.mp4)** — final edit (Remotion): animated intro/outro, live footage with chapter pills + lower-third captions + progress bar, Indonesian voice-over, synthesized background music.
- Lightweight upload copy: [`docs/demo/salvo-demo-720p.mp4`](./docs/demo/salvo-demo-720p.mp4) · poster: [`salvo-demo-poster.jpg`](./docs/demo/salvo-demo-poster.jpg) · subtitles: [`salvo-demo.srt`](./docs/demo/salvo-demo.srt) · transcript: [`salvo-demo-script.md`](./docs/demo/salvo-demo-script.md).
- Submission pack (problem → solution → verification evidence → honest limitations): [`docs/SUBMISSION.md`](./docs/SUBMISSION.md).

---

## Why judgment > volume for solo founders

A solo founder or 2–3 person team doing founder-led sales doesn't need 500 leads. Ten accounts is their actual weekly selling capacity. What they lack is the 2.5 hours of research per week — so outreach goes out generic, or doesn't go out at all, and Day-3/Day-7 follow-ups (where most positive replies land) get forgotten.

Salvo leads with judgment instead of volume:

- **Worth Your Tuesday** — the top 3 accounts ranked by explainable fit, with one evidence-backed reason each.
- **Skip — Save Your Shot** — named disqualifiers (e.g. a national franchise with a centralized call center), with Day-3/Day-7 follow-ups omitted and skips excluded from CSV export by default.
- **Explainable scores** — `icpScore = Segment Fit (/30) + Budget Signal (/25) + Timing Signal (/25) + Contact Access (/20)`, summed strictly in TypeScript, never trusted from the model. Missing evidence honestly reads `"No signal found"`.
- **Evidence chains** — every cold email wraps a pulled site quote in `[[sig:N]]…[[/sig]]`; click the highlighted phrase to light up the exact source card.
- **Send-Readiness Audit** — deterministic craft checks (word count, generic openers, hype, link bloat, lazy follow-ups, plus a **subject-line lint**: 36–50 chars, no spam-trigger words, no "Quick question"/"Following up" clichés) instead of invented reply-rate percentages.
- **Conversation thread + reply triage (full loop)** — the whole send → reply → respond cycle lives in a per-account thread: marking **Contacted** logs Email 1 (markers stripped), **Mark sent** in the follow-up queue logs Day 3 / Day 7 / break-up touches, and pasting a prospect reply appends it as *Reply received* with the AI triage attached (Interested / Not now / Not interested / Unsubscribe / Unclear + summary + next step + editable suggested reply). The triage model reads the prior thread as context, so second and third replies stay coherent (e.g. it remembers the Tuesday 10am call it proposed and the target list it promised). **Log reply as sent** appends your edited reply to the thread; **Apply** updates the outcome (Unsubscribe / Not interested → Lost + permanent suppression) and the follow-up queue stops automatically for replied accounts. Threads are local, backed up in JSON export, purged by right-to-erasure and retention.
- **Sender health (deliverability)** — checks your sending domain's MX, SPF, DKIM (common selectors or your own), and DMARC via DNS-over-HTTPS, with plain-language fixes and a warmup / daily-cap sending guide.
- **Contact quality** — emails found on crawled pages are labelled Named mailbox / Free-mail / Shared inbox / Invalid so `info@` inboxes don't silently waste sends. **Check MX** verifies the mailbox domain actually accepts mail (DoH) before you send; **Bounced** marks Lost + suppresses in one click.
- **Today inbox (unibox)** — the Today section is the daily cockpit: **Replies awaiting your answer** (threads whose latest message is an open inbound reply, with AI class + summary, "Open conversation" jumps to the canvas drawer), **Reconnect reminders due** (from "not now" replies — snooze 7d or Done), and the follow-up queue.
- **Reply classes beyond the basics** — Interested / Not now / Not interested / Unsubscribe / **Out of office** (auto-reply — never stops the sequence, status stays Contacted) / **Referral** (wrong person — draft asks for the right contact) / Unclear; high-confidence unsubscribe & OOO rules always win over a conflicting model class; **Wrong class?** lets you override manually and re-attach the corrected triage to the thread.
- **Reconnect reminders** — "Not now" replies offer Remind me (2 weeks / 1 month / 3 months); the reminder resurfaces in Today when due so the lead never goes cold.
- **Subject A/B variant** — every draft carries a second subject (`emailSubjectAlt`, different angle, same lint rules) with "Use as subject" + Copy + live lint.
- **Sending pace tracker** — Sender health counts every email you log (Contacted, Mark sent, Log reply) into a 7-day bar chart with today's count and the warmup ceiling warning.
- **Reply outcomes analytics** — computed from local threads: threads, got a reply, median first-reply time, which touch earned the first reply (Email 1 / Day 3 / Day 7 / Break-up), and the triage-class distribution.
- **Compliance links** — optional booking link + unsubscribe URL appended to the CAN-SPAM footer (http/https only).
- **Integrations — connect in the app (Settings → Integrations)** — no server setup needed: fill your own SMTP mailbox, IMAP mailbox, and HubSpot token in the Settings forms. Credentials stay in this browser's localStorage and are sent to Salvo's own API per request (never stored server-side); server env vars remain an optional fallback.
  - **SMTP:** "Send Email 1 via SMTP" / "Send reply via SMTP" on drafts and triage replies (two-step confirm, strips `[[sig:N]]`, logs to the thread, marks Contacted) + test-send box.
  - **IMAP:** "Sync replies from mailbox" in Today pulls prospect replies into conversation threads (deduped by Message-ID) and auto-triages them.
  - **HubSpot:** "Push to HubSpot" upserts the contact (lead status mapped from outcome, description carries verdict/angle/score/note) from every account drawer.
- **Contact enrichment from the site** — crawled pages now surface social profile links (LinkedIn/Instagram/Facebook/X/TikTok/YouTube) and phone numbers alongside emails; phone hints fill the contact card in one click.
- **Site-change re-check** — Today can re-crawl contacted accounts on demand (fresh crawl) and surfaces changed sites (new pages / new lines) with a jump to the conversation.

No real auth, no database, no sending email. Salvo ends at drafts, a Tuesday/Thursday weekly plan, and CSV/clipboard export. Saved weekly batches, workspace defaults, and outcome memory (`Contacted` / `Replied`) live only in `localStorage` and are clearable in one click via **Reset data**.

---

## Product routes

| Route | What it is |
|---|---|
| **`/`** | Bold editorial landing page — hero with two CTAs, honest architecture proof strip, Before/After band, "Who it's for" scope band, 1-click Judge Demo Access, FAQ accordion, closing CTA band, and a vermilion scroll-progress line. Zero mock/static sample data — every number shown comes from the live workspace. |
| **`/login`** | Local account entry — **Create account** (name, email, password) or **Sign in**. Passwords are salted + PBKDF2-SHA256 hashed in the browser; accounts, session, and per-account workspace snapshots live in `localStorage` (no server, no database). Honors sanitized `?next=/app...`. |
| **`/app`** | **Single local workspace** — **Full node canvas** by default (pan/zoom/pinch, draggable nodes, curved animated edges, minimap, search/sort, shortcut help) + `Canvas / Sections` toggle. Empty workspace opens the **setup form** (offer, buyer, 10 domains with CSV/TXT import + spreadsheet paste, starting angle, optional custom tone, domain reachability check, saved-offer picker, suppression/dedupe against local memory). Account nodes show real favicons, score rings, inline `Not contacted → Contacted → Replied` chain, Day 3/7 overdue badges, and a drawer with editable drafts + DM, re-angle, contact hints with quality labels, conversation history + reply triage, blocked-row recovery, and permanent suppression. Follow-up Queue (`Today`: Day 3 / Day 7 / break-up due with Copy, Mark sent, Snooze, Not interested), notes + activity timeline, site-change detection between crawls, contact person per account, extended stages (Meeting / Won / Lost), command palette (⌘K), Batch trend + CSV, Settings: JSON backup/restore, Markdown plan, ICS calendar, CSV formats, print, offers library, suppression, cadence + notifications, webhook export, Sender health DNS check + sending pace + warmup guide, booking/unsubscribe links in compliance footer, Nexus ping, reset. |

---

## Brand & design system

- **Conversation memory:** threads live in `localStorage` under `salvo_threads_v1` (`src/lib/threads.ts`); `threadHistoryForPrompt` feeds the last 8 messages (oldest first, markers stripped, 900-char cap) into `/api/reply` as untrusted context. Reply triage is human-in-the-loop: the founder edits and logs the reply, and status/suppression decisions are always derived deterministically from the classification.
- **Engine guarantees:** every evidence quote is verified against the crawled text (ungrounded quotes dropped), crawled content is treated as untrusted data, scores are clamped/summed deterministically in code, Fireworks calls retry 429/5xx with per-row timeouts and token budgets, crawls are cached for 5 minutes, the homepage is fetched with a hedged apex/www race (slow 308 redirects never eat the budget), empty/unparseable model output is retried once before failing, excerpts cut on word boundaries, and suppression is enforced server-side.

- **Typography:** `Archivo` (weights 400–900, variable) for both display headlines (extrabold, tight tracking) and UI copy, paired with `JetBrains Mono` for domains, scores, timers, tok/s, and source pills. All numerals use `tabular-nums`.
- **Logo:** custom Salvo mark (`src/components/SalvoLogo.tsx`) — three ascending volley strokes on an ink tile with the leading stroke in Signal Vermilion — plus the extrabold `Salvo.` wordmark. The same mark drives the favicon (`src/app/icon.tsx`) and Open Graph image (`src/app/opengraph-image.tsx`).
- **Palette:** warm alabaster canvas `#FAFAF8`, white surfaces, ink `#111110`, muted `#5C5B57`, subtle `#75736D`, hairline `#E6E4DE`, and a single Signal Vermilion accent `#E54D1F`. No gradients, no glassmorphism, no emoji.
- **Motion:** staggered hero fade-up, scroll reveals (`Reveal`), route transitions (`src/app/template.tsx`), drawer/modal transitions, card hover lift, animated pipeline connectors and score bars, and the auto-cycling landing demos — all disabled under `prefers-reduced-motion`, with pause controls on the hero preview.
- **Accessibility:** skip-to-content link, `:focus-visible` rings in Signal Vermilion, `aria-current` on active nav, `aria-expanded` FAQ, `aria-pressed` steppers, WCAG-AA contrast for subtle text.

---

## Architecture

```
Browser (SalvoWorkspace)
   │  POST /api/batch  (1–10 domains + offer)
   ▼
10-way parallel pipeline (Promise.allSettled per row)
   ├─ crawlDomain()  ·  homepage + ≤2 subpages, SSRF-guarded, 3.0s hard cap
   └─ Fireworks Nexus SSE (hedged tail-latency stream)  ·  stream: true, include_usage, perf_metrics
        model: "nexus"  →  deepseek-v4p1-flash-1214-ultrafast
        reasoning_effort: "none"  →  0 hidden reasoning tokens
        hedge: one duplicate after 2.0s if a stream stalls → first completion wins
   ▼
parseRowJsonOutput()  →  code-summed score  →  row_done (streamed live)
   ▼
POST /api/verdict   →  Editorial Verdict (anchored to code-summed scores)
POST /api/reangle   →  ~2–4s whole-batch rewrite from cached crawl text (zero re-crawl; saved batch updated in place)
POST /api/row       →  single-row manual-note recovery / ~1s per-account re-angle (synced to verdict + saved batch)
```

**Verified local timings (Bandung WIB, `pnpm start` on localhost, 2026-12-17):** Preset 1 services batch **4.3–4.9s** (7,100–7,300 tokens, ~1,480–1,650 tok/s aggregate); Preset 2 SaaS batch **3.9–5.3s**; Cost & Margin re-angle **1.5–3.8s** with zero re-crawl and **~104ms** cached toggle back; `/api/stream-test` ping **~1.0–1.1s TTFT**, **420–860 tok/s** on routed `deepseek-v4p1-flash-1214-ultrafast`. Vercel US-East numbers should be measured after deploy and substituted into the demo script.

Key invariants:

- **Fireworks Nexus router:** `FIREWORKS_MODEL` defaults to `"nexus"` (aliases `auto`, `firerouter`). Direct `accounts/fireworks/...` model IDs return HTTP 403 on Nexus-plan keys, so the fallback chain is the router aliases, and 403 is fallback-eligible. The real routed model from stream chunks (`parsed.model`) is surfaced to the HUD.
- **`reasoning_effort: "none"`:** DeepSeek Ultra-fast models emit hidden reasoning tokens by default, which inflates TTFT and can truncate JSON; `"none"` zeroes them (with a clean retry without the flag if a route rejects it).
- **Crawl budget:** `TOTAL_CRAWL_BUDGET_MS = 3000` per domain; subpages share only the remaining budget. One blocked domain never stalls the other nine.
- **`UV_THREADPOOL_SIZE=16`:** set in `dev` / `start` scripts so 10 parallel crawls don't serialize on Node's default 4-thread DNS lookup pool. Add the same env var in Vercel Production.
- **SSRF guard:** all domain parsing/validation goes through `src/lib/domains.ts` (blocks private IPs, localhost, raw IPs, non-HTTP schemes, unsafe redirects).
- **No re-crawl on re-angle:** `/api/reangle` only rewrites from client-cached `crawledContextText` + verified signals.

---

## Local setup

```bash
pnpm install

# Create .env.local
cat > .env.local <<'EOF'
FIREWORKS_API_KEY=fw_your_key_here
FIREWORKS_MODEL=nexus
NEXT_PUBLIC_SITE_URL=http://localhost:3000
EOF

pnpm dev          # http://localhost:3000
```

Open `/login`, create a local account (name + email + password; save the recovery code), create + name your workspace, then fill the setup form (offer, buyer, 10 domains, angle) and run a live batch. Accounts are local to this browser and require a secure context (`http://localhost` or HTTPS) for Web Crypto hashing.

**Smoke checks**

```bash
curl http://localhost:3000/api/health          # fireworksConfigured: true
curl -N -X POST http://localhost:3000/api/stream-test -d '{}'
```

---

## Vercel deploy

Repo: `https://github.com/IrrhammCode/salvo` · Panduan lengkap: [`docs/DEPLOY-VERCEL.md`](./docs/DEPLOY-VERCEL.md).

```bash
npx vercel login
npx vercel link
npx vercel env add FIREWORKS_API_KEY production
npx vercel env add FIREWORKS_MODEL production        # value: nexus
npx vercel env add UV_THREADPOOL_SIZE production     # value: 16
npx vercel env add NEXT_PUBLIC_SITE_URL production   # value: https://<your-domain>
# optional: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN for persistent rate limits
# optional integrations: SMTP_HOST/PORT/USER/PASS/FROM, IMAP_HOST/USER/PASS, HUBSPOT_ACCESS_TOKEN
npx vercel --prod
```

All API routes run on the Node.js runtime with `force-dynamic`, streaming SSE (`X-Accel-Buffering: no`), and `maxDuration` set for serverless.

**Production notes**
- **HTTPS is required** for local-account auth (Web Crypto `crypto.subtle`), the PWA service worker, and install prompts.
- Accounts are **local to each browser** (PBKDF2-hashed, per-account workspace snapshots). For cross-device accounts you would add a server database.
- **Rate limits** default to an in-memory per-instance limiter; set Upstash env vars for multi-instance deploys. Server logs are structured JSON (`logEvent`).
- **PWA:** `public/manifest.webmanifest` + `public/sw.js` (network-first shell cache) + icons 192/512/maskable/apple-touch.
- **Cross-browser QA:** automated suite runs Chromium; before release do a manual pass in Safari/iOS (pinch-zoom canvas, clipboard, Web Crypto) and Firefox (pointer events, service worker).

---

## Verification gate

```bash
pnpm typecheck && pnpm build
pnpm test          # unit/regression tests (workspace, auth, api-guard, engine, features, angle-memory, domains + CSV)
pnpm test:e2e      # repeatable headless-Chromium E2E (spawns isolated next start on :3099, self-cleans)
node scripts/live-e2e.mjs        # live Fireworks E2E (4 domains, 17 checks)
node scripts/signalcut-e2e.mjs   # live full lifecycle on signalcut.tech: research → send → reply → triage → multi-turn → outcome (17 checks)
node scripts/feature-audit.mjs   # live feature audit (41 checks)
node scripts/engine-scorecard.mjs  # live engine quality scorecard (grounding, honesty, subject lint)
node scripts/integrations-e2e.mjs  # SMTP send + HubSpot CRM sync against local mock servers + isolated Next server (14 checks)
grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"
```

> Tip: if a `next dev` server is running in this folder concurrently, rebuild (`pnpm build`) right before `pnpm test:e2e` — dev and production share `.next/`.

Design and product contracts live in [`AGENTS.md`](./AGENTS.md) and [`docs/`](./docs); adversarial QA history and resolutions live in [`QA_FINDINGS.md`](./QA_FINDINGS.md). For recording a demo, follow [`docs/screen-record-runbook.md`](./docs/screen-record-runbook.md) — paste-ready inputs, scene-by-scene storyboard, and fallbacks.
