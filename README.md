# Salvo

**The outbound researcher for founders who sell it themselves:** the right 10 accounts this week — judged, grounded in live site evidence, and drafted with Day-3/Day-7 follow-ups in ~5 seconds. No Clay budget, no SDR.

Built for the **Fireworks Ultra-fast Buildathon (Startup Track, Dec 14–20, 2026)**.

---

## Why judgment > volume for solo founders

A solo founder or 2–3 person team doing founder-led sales doesn't need 500 leads. Ten accounts is their actual weekly selling capacity. What they lack is the 2.5 hours of research per week — so outreach goes out generic, or doesn't go out at all, and Day-3/Day-7 follow-ups (where most positive replies land) get forgotten.

Salvo leads with judgment instead of volume:

- **Worth Your Tuesday** — the top 3 accounts ranked by explainable fit, with one evidence-backed reason each.
- **Skip — Save Your Shot** — named disqualifiers (e.g. a national franchise with a centralized call center), with Day-3/Day-7 follow-ups omitted and skips excluded from CSV export by default.
- **Explainable scores** — `icpScore = Segment Fit (/30) + Budget Signal (/25) + Timing Signal (/25) + Contact Access (/20)`, summed strictly in TypeScript, never trusted from the model. Missing evidence honestly reads `"No signal found"`.
- **Evidence chains** — every cold email wraps a pulled site quote in `[[sig:N]]…[[/sig]]`; click the highlighted phrase to light up the exact source card.
- **Send-Readiness Audit** — deterministic craft checks (word count, generic openers, hype, link bloat, lazy follow-ups) instead of invented reply-rate percentages.

No login, no database, no sending email. Salvo ends at drafts, a Tuesday/Thursday weekly plan, and CSV/clipboard export. Local outcome memory (`Contacted` / `Replied`) lives only in `localStorage` and is clearable in one click.

---

## Architecture

```
Browser (SalvoWorkspace)
   │  POST /api/batch  (1–10 domains + offer)
   ▼
10-way parallel pipeline (Promise.allSettled per row)
   ├─ crawlDomain()  ·  homepage + ≤2 subpages, SSRF-guarded, 3.0s hard cap
   └─ Fireworks Nexus SSE  ·  stream: true, include_usage, perf_metrics
        model: "nexus"  →  deepseek-v4p1-flash-1214-ultrafast
        reasoning_effort: "none"  →  0 hidden reasoning tokens
   ▼
parseRowJsonOutput()  →  code-summed score  →  row_done (streamed live)
   ▼
POST /api/verdict   →  Editorial Verdict (anchored to code-summed scores)
POST /api/reangle   →  ~2s whole-batch rewrite from cached crawl text (zero re-crawl)
POST /api/row       →  single-row manual-note recovery / ~1s per-account re-angle
```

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
EOF

pnpm dev          # http://localhost:3000
```

Click either founder preset to run a live 10-account batch, or paste your own domains + offer.

**Smoke checks**

```bash
curl http://localhost:3000/api/health          # fireworksConfigured: true
curl -N -X POST http://localhost:3000/api/stream-test -d '{}'
```

---

## Vercel deploy

```bash
npx vercel login
npx vercel link
npx vercel env add FIREWORKS_API_KEY production
npx vercel env add FIREWORKS_MODEL production        # value: nexus
npx vercel env add UV_THREADPOOL_SIZE production     # value: 16
npx vercel --prod
```

All API routes run on the Node.js runtime with `force-dynamic`, streaming SSE (`X-Accel-Buffering: no`), and `maxDuration` set for serverless.

---

## Verification gate

```bash
pnpm typecheck && pnpm build
grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"
```

Design and product contracts live in [`AGENTS.md`](./AGENTS.md) and [`docs/`](./docs).
