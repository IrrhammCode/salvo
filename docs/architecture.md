# 03 · Technical Architecture & Fireworks Ultra-Fast Engine Spec

This document specifies the exact runtime architecture, Fireworks AI / Nexus API contracts, SSE protocols, file ownership, and non-negotiable engineering invariants in `/Users/irham/documents/code/nexus`.

---

## 1. End-to-End Streaming Architecture

```mermaid
flowchart TD
    UI["SalvoWorkspace (Next.js App Router Client)"] -->|"POST /api/batch (1-10 domains + offer)"| BatchAPI["api/batch/route.ts (Multiplexed SSE)"]

    BatchAPI -->|"10 parallel pipelines (Promise.allSettled)"| Crawl["crawlDomain() · 3.0s Hard Cap"]
    Crawl -->|"SSRF + IP + Redirect Guard"| Domains["domains.ts"]
    Crawl -->|"Blocked / 403 / Timeout"| BlockedEvt["SSE: row_blocked (inline fallback note)"]
    Crawl -->|"Homepage + <=2 subpages (pricing/careers/blog/services/about)"| FW["streamFireworksCompletion()"]

    FW -->|"POST /inference/v1/chat/completions (Ultra-fast router)"| FWCloud["Fireworks AI Ultra-Fast"]
    FWCloud -->|"Live SSE tokens (75ms throttle)"| Preview["extractPartialRowFields() -> row_token"]
    FWCloud -->|"Final JSON + usage + perf_metrics"| Parse["parseRowJsonOutput() (code-summed score) -> row_done"]

    Parse -->|"batch_done"| Snap["Save AngleRunSnapshot in Client Memory"]
    Parse -->|"Compact 10-row JSON (~700 tok)"| VerdictAPI["POST /api/verdict (<0.8s)"]
    VerdictAPI --> VerdictUI["Editorial Verdict Panel"]

    UI -->|"Whole-batch Re-angle (~2s, cached crawled text)"| ReangleAPI["POST /api/reangle (10 parallel rewrites, 0 crawl)"]
    ReangleAPI -->|"reangle_token + reangle_row_done"| Compare["Update Rows + Compare Angles Strip + Verdict"]

    UI -->|"Recover blocked row or ~1s single-row re-angle"| RowAPI["POST /api/row"]
    UI -->|"Export CSV / Copy 3-Touch"| Export["csv.ts (RFC-4180 + formula guard, markers stripped)"]
```

### Why Pipelined Per-Row Execution Protects the ~5-Second Demo
1. **No barrier between crawl and inference:** Each domain launches its Fireworks stream the millisecond its own crawl finishes. Fast domains (`posthog.com` 121ms, `bakerbrothersplumbing.com` 215ms, `dub.co` 242ms) start streaming live tokens in **<400ms** while slower sites finish crawling in parallel.
2. **Strict 3.0s crawl ceiling per domain:** `HOMEPAGE_TIMEOUT_MS = 2600`, `TOTAL_CRAWL_BUDGET_MS = 3000`. Subpages share only the remaining budget (`>= 500ms` required), so slow external servers can never hijack the 5-second total demo.
3. **Zero re-crawl on Whole-Batch Re-Angle:** Crawled excerpts (`crawledContextText`) and verified `signals` stay cached in browser memory; `POST /api/reangle` fires 10 parallel lightweight rewrite streams (~180–280 output tokens each) in **~1.8–2.4s**.

---

## 2. Fireworks AI Inference & Routing Contract

Implemented in [fireworks.ts](../src/lib/fireworks.ts):

- **Base URL:** `https://api.fireworks.ai/inference/v1/chat/completions` (OpenAI-compatible).
- **Primary Model (Nexus Router):**
  `process.env.FIREWORKS_MODEL || "nexus"`
  The Nexus-plan key routes `nexus` (aliases `auto` / `firerouter` also return 200) to the current Ultra-fast model, e.g. `deepseek-v4p1-flash-1214-ultrafast`. Direct `accounts/fireworks/...` model IDs return HTTP 403 on the Nexus plan.
- **Automatic Graceful Fallback Chain** (triggered on HTTP 404, HTTP 403 model-not-enabled, or model-not-found 400; the real routed model from stream chunks (`parsed.model`) is transparently reported to the HUD via `batch_model`):
  1. `auto`
  2. `firerouter`
- **Required Request Flags:**
  - `stream: true`
  - `reasoning_effort: "none"` — DeepSeek Ultra-fast models emit hidden `reasoning_tokens` by default which balloon TTFT and can truncate JSON; `"none"` zeroes them. If a route rejects the flag (400/422 mentioning "reasoning"), the request is retried once cleanly without it.
  - `stream_options: { include_usage: true }` (exact `prompt_tokens` / `completion_tokens` on final chunk)
  - `perf_metrics_in_response: true` (real Fireworks server-side telemetry in final chunk)
- **Live Token Telemetry Honesty:**
  - During stream: estimated incrementally (`Math.max(1, Math.round(text.length / 3.8))`) so counters climb smoothly in real time.
  - On completion: reconciled immediately against exact `usage.completion_tokens` from Fireworks.
  - Aggregate throughput is explicitly labeled `tok/s aggregate` in the HUD; per-row throughput computes decode speed `(completionTokens / decodeSeconds)`.

---

## 3. Complete Repository File Ownership Map

| Path | Responsibility | Key Invariants |
|---|---|---|
| [src/lib/types.ts](../src/lib/types.ts) | All shared TypeScript interfaces (`BatchRowResult`, `ExplainableScore`, `BatchVerdict`, `AngleRunSnapshot`, `ANGLE_OPTIONS`) | Single source of truth for client & API payloads |
| [src/lib/domains.ts](../src/lib/domains.ts) | Isomorphic domain normalizer & SSRF guard (`normalizeDomainInput`, `parseDomainListWithMeta`) | Shared by client + server; blocks localhost, RFC-1918, link-local, raw IPv4/IPv6, non-HTTP schemes |
| [src/lib/crawler.ts](../src/lib/crawler.ts) | Multi-page HTML crawler (`homepage` + up to 2 subpages: `pricing`, `careers`, `services`, `blog`, `about`) | Enforces `3000ms` total budget, 220KB byte cap, WAF/Cloudflare detection, post-redirect SSRF check |
| [src/lib/fireworks.ts](../src/lib/fireworks.ts) | Fireworks SSE streaming generator with fallback chain & real usage/TTFT tracking + `streamFireworksCompletionHedged` (tail-latency hedge) | Never exposes `FIREWORKS_API_KEY`; propagates `AbortSignal` cleanly; hedge fires one duplicate after `hedgeAfterMs` (2000ms batch / 2500ms re-angle) and takes first completion |
| [src/lib/prompts.ts](../src/lib/prompts.ts) | Row, Re-angle, and Verdict prompt builders + `safeParseLlmJson` + `parseRowJsonOutput` + `buildFallbackVerdict` | **Computes `total` strictly in code**; repairs trailing commas & literal newlines; omits follow-ups on `skip` |
| [src/lib/evidence-markup.ts](../src/lib/evidence-markup.ts) | `[[sig:N]]...[[/sig]]` parser, marker stripper, quote fallback matcher, deterministic hook quality score | Strips partial streaming brackets `/\[\[[^\]]*\]?$/` so zero raw tags flicker |
| [src/lib/honesty-check.ts](../src/lib/honesty-check.ts) | Deterministic Send-Readiness Audit (`auditEmailHonesty`) | Zero fake percentages; checks signal citations, word cap, generic openers, hype, links, anti-bump follow-ups |
| [src/lib/csv.ts](../src/lib/csv.ts) | Weekly slot assignment (`assignWeeklySlots`) & RFC-4180 CSV exporter (`buildOutboundCsv`) | Escapes spreadsheet formula injection (`=`, `+`, `-`, `@`); strips `[[sig:N]]` markers |
| [src/lib/presets.ts](../src/lib/presets.ts) | Live-crawl-verified Founder Situation Presets (`FOUNDER_PRESETS`) | Both presets verified 10/10 crawlable with 2 intentional Skip targets each |
| [src/lib/angle-memory.ts](../src/lib/angle-memory.ts) | Local-first `localStorage` (`salvo_angle_memory_v1`) outcome tracker & honest summary builder | SSR-safe; only surfaces memory banners when real `Contacted`/`Replied` marks exist |
| [src/lib/stream-preview.ts](../src/lib/stream-preview.ts) | Safe incremental string extractor from partial JSON stream | Drives live streaming previews across all 10 rows concurrently |
| [src/app/api/health/route.ts](../src/app/api/health/route.ts) | `GET /api/health` | Returns boolean `fireworksConfigured` + active default model (never leaks secret) |
| [src/app/api/stream-test/route.ts](../src/app/api/stream-test/route.ts) | `POST /api/stream-test` | Standalone 1-call Fireworks SSE smoke test endpoint |
| [src/app/api/batch/route.ts](../src/app/api/batch/route.ts) | `POST /api/batch` | Multiplexed 10-way parallel crawl + Fireworks SSE (`batch_start`, `batch_model`, `row_crawling`, `row_crawled`, `row_blocked`, `row_token`, `row_done`, `row_error`, `batch_done`) |
| [src/app/api/verdict/route.ts](../src/app/api/verdict/route.ts) | `POST /api/verdict` | Editorial Verdict synthesis (`<0.8s`), anchoring every score strictly to the row's code-summed score + instant fallback |
| [src/app/api/reangle/route.ts](../src/app/api/reangle/route.ts) | `POST /api/reangle` | 10-way parallel zero-recrawl rewrite SSE (`reangle_start`, `reangle_token`, `reangle_row_done`, `reangle_row_error`, `reangle_done`) |
| [src/app/api/row/route.ts](../src/app/api/row/route.ts) | `POST /api/row` | Single-row bot-block recovery (manual note or recrawl) + ~1s per-row angle switch |
| [src/components/SalvoWorkspace.tsx](../src/components/SalvoWorkspace.tsx) | Main state orchestrator & responsive workspace | Guards stale verdicts with `verdictAbortRef` + `runIdRef`; keeps `rowsRef` fresh; syncs recovered rows into `angleSnapshots` |
| [src/components/VerdictPanel.tsx](../src/components/VerdictPanel.tsx) | Editorial Verdict Masthead + Top 3 + Skips + Local Memory strip | Click any account card to focus it in Inspector |
| [src/components/BatchReangleBar.tsx](../src/components/BatchReangleBar.tsx) | Whole-batch ~2s re-angle toolbar + Compare Angles strip | Instant `0ms` restore for cached angles; auto-computes strongest angle winner |
| [src/components/ScoreBreakdownPanel.tsx](../src/components/ScoreBreakdownPanel.tsx) | Expandable 4-component score equation card | Explicit `"No signal found"` pills when `signalFound === false` |
| [src/components/EvidenceEmailPanel.tsx](../src/components/EvidenceEmailPanel.tsx) | `Email 1 \| Day 3 \| Day 7` tabs + interactive `[[sig:N]]` highlighting + Evidence Chain | Bidirectional hover & click-to-pin; `effectiveTab` prevents stale tab on `skip` rows |
| [src/components/HonestyChecklist.tsx](../src/components/HonestyChecklist.tsx) | Send-Readiness Audit card | Renders deterministic craft checks from `honesty-check.ts` |
| [src/components/WeeklyRhythmPanel.tsx](../src/components/WeeklyRhythmPanel.tsx) | `This Week's Plan` 3-wave swimlane view | Stacked `Today (Tuesday)`, `Thursday Wave`, `Skip Entirely` with 2-col internal grid |
| [src/lib/demo-workspace.ts](../src/lib/demo-workspace.ts) | SSR-safe `localStorage` demo workspace store (zero DB): 1-click demo founder profiles (`services` = Irham, `saas` = Alex), per-profile default offer/persona, Saved Weekly Batches (last 8 real runs) | Exports `loadDemoWorkspace`, `switchDemoProfile`, `updateProfileDefaults`, `saveBatchToHistory`, `updateSavedBatch`, `deleteSavedBatch`, `resetDemoWorkspace`, `sanitizeNextPath`; sanitizers (`sanitizeRow`, `sanitizeVerdict`, `sanitizeAngleSnapshots`) coerce/drop malformed stored data; never seeds fake history |
| [src/app/page.tsx](../src/app/page.tsx) | `/` Editorial Landing Page (Swiss editorial restraint) | Hero above the fold on 1280×800, honest proof strip, Before/After band, static product anatomy, 1-click Judge Demo Access band, footer `Built with Nexus / Fireworks Ultra-fast`; zero fake social proof |
| [src/app/login/page.tsx](../src/app/login/page.tsx) | `/login` 1-click demo account entry | Editorial two-column layout, per-profile "Pre-loads on entry", `Active now` badge, honest local-session footnote; `DemoProfileLauncher` honors sanitized `?next=/app...` and redirects to `/app` |
| [src/app/app/page.tsx](../src/app/app/page.tsx) | `/app` route entry | Wraps `AppShell` in `Suspense` (supports `?preset=&autorun=1` query params) |
| [src/components/DemoProfileLauncher.tsx](../src/components/DemoProfileLauncher.tsx) | 1-click profile entry cards/stack shared by `/` and `/login` | Calls `switchDemoProfile` then `router.push("/app")` |
| [src/components/AppShell.tsx](../src/components/AppShell.tsx) | Single-page Signal Flow workspace shell for `/app` | Top bar + sticky `SectionJumpBar`; hero KPIs / Quick-Start; `NodePipeline` fed by `SalvoWorkspace`'s `onProgressChange`; auto-loads latest saved batch; `WeeklyPlanBoard`; Recent Batches; Settings (Nexus ping + inline clear-data confirm); KPIs strictly from real local runs & outcome marks |
| [src/components/WeeklyPlanBoard.tsx](../src/components/WeeklyPlanBoard.tsx) | Dedicated full-width 3-column Weekly Plan board + right-side Account Inspector drawer | Header batch summary + Tuesday execution progress bar from real marks + `Copy Qualified` + `Export CSV (No Skips)`; reuses `ScoreBreakdownPanel`, `EvidenceEmailPanel`, `HonestyChecklist`; outcome marks wired to `angle-memory.ts`; Esc closes drawer |
| [tests/demo-workspace.test.ts](../tests/demo-workspace.test.ts) | Unit tests for `demo-workspace.ts` (`pnpm test`) | Covers SSR safety, profiles, profile switching, defaults, 8-batch cap, `updateSavedBatch`, `sanitizeNextPath`, malformed row/verdict/snapshot sanitization, delete, reset, corrupt storage fallback |
| [tests/angle-memory.test.ts](../tests/angle-memory.test.ts) | Unit tests for `angle-memory.ts` (`pnpm test`) | Truncated/malformed storage self-heal, outcome sanitization, replied-as-contacted summary, clear |
| [tests/domains-csv.test.ts](../tests/domains-csv.test.ts) | Unit tests for `domains.ts` + `csv.ts` (`pnpm test`) | SSRF guard, messy 14-line parsing meta, CSV required columns, `[[sig:N]]` stripping, formula escaping, weekly slots |
| [src/components/NodePipeline.tsx](../src/components/NodePipeline.tsx) | 5-node Signal Flow overview | Derives Input/Crawl/Judge/Outreach/Week metrics from batch rows, live progress, and angle memory; SVG dot-grid + port dots + animated connectors |
| [src/components/StatusChain.tsx](../src/components/StatusChain.tsx) | Inline outreach status chain | `Not contacted → Contacted → Replied` buttons with `aria-pressed`, persisted through the existing `setDomainOutcome` path |
| [src/components/SectionJumpBar.tsx](../src/components/SectionJumpBar.tsx) | Sticky in-page section navigation | IntersectionObserver active section, opaque `h-10`, horizontal scroll on mobile |
| [tests/e2e-ui.mjs](../tests/e2e-ui.mjs) | Repeatable headless-Chromium E2E suite (`pnpm test:e2e`) | Spawns isolated `next start` + Chrome/CDP, self-cleans; covers `/`, `/login`, all `/app` single-page sections (pipeline, status chain, filters), empty/populated states, `[[sig:N]]` click-to-pin, Weekly outcome persistence, profile switch/save-defaults/clear-all, corrupted storage, messy paste, older-batch CSV, 0 overflow at 1440/1280/375, 0 console/page errors |
| [QA_FINDINGS.md](../QA_FINDINGS.md) | Adversarial red-team log (Pass #1 design critique, Pass #2 edge cases/races) | All High/Medium findings resolved with evidence and regression tests |

---

## 4. Non-Negotiable Engineering Invariants (Do Not Break)

> [!CAUTION]
> Any Nexus turn or human edit that violates one of these invariants introduces a silent regression that can fail live judging:

1. **Score-sum invariant:** Never trust `data.icpScore` from the LLM. `parseRowJsonOutput` MUST always set `total = segmentFit.score + budgetSignal.score + timingSignal.score + reachability.score`, and `/api/verdict` MUST replace any verdict `icpScore` with `matchedRow.icpScore`.
2. **Row isolation invariant:** Every row inside `/api/batch` and `/api/reangle` MUST execute inside `Promise.allSettled` with independent `try/catch` so 1 blocked domain or malformed response NEVER aborts the other 9 rows.
3. **Run-cancellation invariant:** `handleStop` and starting a new `runBatch` MUST increment `runIdRef.current` and abort `abortRef`, `reangleAbortRef`, and `verdictAbortRef` so stale SSE chunks or late verdicts never overwrite fresh state. Every cleanup path (`runBatch` end/catch, re-angle finally, single-row finally) MUST guard on `runIdRef.current === currentRunId`; `handleStop` MUST move non-terminal rows out of `queued/crawling/streaming` (marked `error` with a retry hint) so no spinner is left stuck.
3b. **Tail-latency hedge invariant:** `/api/batch` and `/api/reangle` use `streamFireworksCompletionHedged`; do not remove the hedge or lower the thresholds below ~2000ms / ~2500ms or healthy rows will duplicate needlessly. A hedged completion still obeys row isolation and the code-summed score invariant.
4. **No-re-crawl re-angle invariant:** `/api/reangle` MUST NEVER call `crawlDomain`. It rewrites strictly from client-cached `crawledContextText` + `signals` to preserve the ~2-second second speed moment.
5. **Streaming smoothness invariant:** Throttle `row_token` / `reangle_token` emissions to `~65–75ms` per row server-side so 10 concurrent Ultra-fast streams stay 60fps in React without choking the main thread.
6. **Vercel serverless compatibility:** All API routes declare `export const runtime = "nodejs"; export const dynamic = "force-dynamic"; export const maxDuration = 60;` (30s for `/api/verdict`) and set `X-Accel-Buffering: no` on SSE responses so Vercel streams immediately without buffering.
7. **Storage resilience invariant:** `loadDemoWorkspace` / `loadAngleMemory` MUST never throw on truncated or malformed `localStorage`; sanitizers coerce or drop bad rows, verdicts, angle snapshots, and outcome entries. Re-angle and single-row recovery persist through `updateSavedBatch` (in place, preserving id/order/`savedAt`) so saved history never duplicates or drifts from the visible batch.
