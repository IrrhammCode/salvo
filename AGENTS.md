# AGENTS.md — Salvo Engineering & Taste Contract (for Fireworks Nexus & Coding Agents)

Read this file first before modifying anything in this repository.

## 1. What Salvo Is
**Salvo** is the outbound researcher for **solo founders and 2–3 person teams doing founder-led sales** — built for the **Fireworks Ultra-fast Buildathon (Startup Track, Dec 14–20, 2026)**.

- **One-liner:** *"Salvo is the outbound researcher for founders who sell it themselves: the right 10 accounts this week — judged, grounded in live site evidence, and drafted with Day-3/Day-7 follow-ups in ~5 seconds. No Clay budget, no SDR."*
- **Core thesis:** **Judgment over volume.** Ten accounts is a founder's weekly selling capacity, not a demo limit. Salvo wins by naming who is *Worth Your Tuesday*, who to *Skip — save your shot*, and proving every line against live crawled websites at Ultra-fast speed.

Detailed references live in `docs/`:
- `docs/product-spec.md` — Positioning, user persona, feature scope, honesty constitution, outbound copy benchmarks.
- `docs/taste-and-design.md` — Visual design system, exact color/typography tokens, layout rules, anti-AI-slop ban list, founder copy voice.
- `docs/architecture.md` — Streaming SSE pipeline, Fireworks Ultra-fast client, complete file ownership map, hard invariants.
- `docs/nexus-qa-and-demo.md` — Nexus CLI workflow, live Fireworks QA rubric, Vercel deploy steps, 90-second demo script.

---

## 2. Hard Product & Honesty Rules (Never Violate)
1. **No auth, no database, no sending email, no CRM sync.** Everything works on a cold visit and ends at drafts + weekly plan + CSV/clipboard export.
2. **No fake metrics anywhere:** Zero invented reply percentages (`"78% reply chance"`), zero fake user counts, zero testimonials, zero `"Trusted by"`.
3. **Explainable scoring in code:** `icpScore` MUST always be computed in TypeScript (`src/lib/prompts.ts`) as `segmentFit + budgetSignal + timingSignal + reachability` (`30 + 25 + 25 + 20 = 100`). Missing site evidence must say `"No signal found"`. `reachability` strictly means public site contact/booking/team access (never claim email verification).
4. **Judgment over spam:** `Skip` accounts intentionally omit Day-3/Day-7 follow-ups and are excluded from CSV export by default (`No Skips`).
5. **Local memory honesty:** `src/lib/angle-memory.ts` (`localStorage` only) must ONLY display memory banners when the founder actually marked `Contacted` or `Replied`, labeled `Local memory` with a 1-click clear button.

---

## 3. Hard Visual Taste & Anti-AI-Slop Rules
- **Style:** Swiss Editorial Modernism 2.0 × Linear/Raycast utility precision on warm alabaster paper.
- **Exact Tokens (`src/app/globals.css`):**
  - Canvas `#FAFAF8` (`bg-canvas`), Surface `#FFFFFF` (`bg-surface`), Subtle `#F4F3EF` (`bg-surface-subtle`)
  - Ink `#111110` (`text-ink`), Muted `#5C5B57` (`text-ink-muted`), Subtle `#8B8982` (`text-ink-subtle`)
  - Hairline borders `#E6E4DE` (`border-border`), Strong `#D3D0C8` (`border-border-strong`)
  - **Single Accent:** Signal Vermilion `#E54D1F` (`bg-accent` / `text-accent`), Soft `#FFF2ED` (`bg-accent-soft`)
- **Typography:** `Plus Jakarta Sans` (UI) + `JetBrains Mono` (domains, scores, timers, tok/s, source pills). Always apply `tabular-nums` to all timers, scores, and token counters.
- **Strictly BANNED (0 matches allowed in `src/`):**
  - Purple / indigo / violet hues or decorative gradients (`purple-*`, `indigo-*`, `violet-*`, `bg-gradient-to-*`)
  - Glassmorphism (`backdrop-blur-*`)
  - Any emoji in UI (`🔥`, `🚀`, `⚡`, `🤖`, `✅`, `❌`) — use crisp `lucide-react` stroke icons only
  - Marketing hero landing pages in front of the tool

---

## 4. Technical Invariants
- **Speed budgets:** Per-domain crawl hard cap `3000ms` (`src/lib/crawler.ts`); first rows stream `<1s`; full 10-account batch `~5s`; whole-batch re-angle (`POST /api/reangle`) `~2s` using client-cached crawled text (**never re-crawl on re-angle**).
- **SSRF guard:** Domain parsing & validation MUST go through `src/lib/domains.ts` (shared by client + server) blocking private IPs, localhost, raw IP literals, and post-redirect unsafe hosts.
- **Evidence linking:** Cold emails wrap signal references in `[[sig:N]]...[[/sig]]`. Always strip markers via `stripSignalMarkers()` before copy, word-count audit, or CSV export.
- **Race & failure isolation:** Every row in `/api/batch` and `/api/reangle` runs inside `Promise.allSettled`; one blocked domain never breaks the other 9. Keep `runIdRef` + `verdictAbortRef` intact so cancelled/stale runs never overwrite fresh UI state.
- **Fireworks API:** Uses `https://api.fireworks.ai/inference/v1/chat/completions`, default model `"nexus"` (the Nexus-plan router alias serving the current Ultra-fast model, e.g. `deepseek-v4p1-flash-1214-ultrafast`; overridable via `FIREWORKS_MODEL`), fallback chain `["auto", "firerouter"]` (HTTP 404/403 model-not-enabled also triggers fallback), `reasoning_effort: "none"` (with clean retry without the flag if a route rejects it) so hidden reasoning tokens never bloat TTFT or truncate JSON, `perf_metrics_in_response: true`, `stream_options: { include_usage: true }`. The real routed model surfaced from stream chunks (`parsed.model`) is reported to the HUD via `batch_model`.

---

## 5. Mandatory Verification Gate (Run After Every Edit)
```bash
pnpm typecheck && pnpm build
grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"
```
