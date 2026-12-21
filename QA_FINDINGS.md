# QA_FINDINGS.md — Salvo Adversarial Red-Team Log

Screens reviewed (real headless Chromium captures in `.qa-screenshots/t10-*` at `1280×800` and `375×812`):
`/`, `/login`, `/app` Dashboard (empty + populated), Researcher (cold + results), Weekly Plan (board + inspector drawer open), Demo Profile.

Review lenses: (a) tired Startup Track judge, (b) non-technical solo founder, (c) Linear/Stripe design director.

Re-verified after fixes: fresh `.qa-screenshots/t10-*` captures at 1280×800 and 375×812 (0 overflow, 0 console errors), `pnpm typecheck && pnpm build && pnpm test` (11/11) and `pnpm test:e2e` (11/11) all pass.

---

## Pass #1 — Design Director + Solo Founder Critique (T10)

### High

- **H1 — Telemetry HUD loses scannability at the "aha" moment (Researcher results, 1280 + 375).**
  - `Research Compression` broke mid-equation (`2.5 hrs →` on line 1, `4.8s` on line 2) at 1280, and `This Week's Cut` stacked `3 / worth / Tuesday` across three lines at 375 because the flex row was squeezed in a 2-column grid.
  - **Resolution (fixed):** Compression readout now uses a responsive `text-lg sm:text-xl` with `sm:whitespace-nowrap`; Cut card uses compact non-breaking stat pairs (`3 worth Tue · 5 skip · 2 consider`), adds the previously missing `consider` count, and wraps cleanly as pairs on mobile.

- **H2 — "This Week's Cut" counts did not add up to 10 (Researcher results).**
  - Showed `3 worth Tuesday · 5 skip` on a 10-account batch while silently omitting 2 `consider` accounts, which reads like a counting bug to a founder.
  - **Resolution (fixed):** Added a `consider` stat (amber) whenever `considerCount > 0`, and the helper line now reads *"Judgment over volume — contact first, consider later, skip the rest."*

### Medium

- **M1 — Cold Researcher offer textarea clipped the pre-filled preset offer mid-line (1280).**
  - `rows={2}` cut the preset offer after *"…so owner-"* at the bottom edge, making the pre-filled copy look broken on first impression. Label also promised "1–2 lines" while presets are longer.
  - **Resolution (fixed):** Textarea now `rows={3}` and the label reads `What You Sell` — the full preset offer is visible without scrolling.

- **M2 — Sidebar active-profile role truncated to "Solo Services Found…" (all `/app` tabs, desktop).**
  - The role line clipped under the chevron on the 236px sidebar.
  - **Resolution (fixed):** Sidebar pill now shows the short role (`Services Founder` / `SaaS Founder`) with the full role preserved in the `title` tooltip; no ellipsis clipping.

- **M3 — Cold Researcher preset cards wrapped "Run 10 live" into two lines on 375px.**
  - Preset tag and the run affordance both wrapped unpredictably in the narrow card header.
  - **Resolution (fixed):** Run affordance is `shrink-0 whitespace-nowrap`; the preset tag wraps cleanly on its own with `leading-snug`.

- **M4 — Landing proof strip used jargon ("SSRF-guarded") for a non-technical solo founder.**
  - Real architecture proof is good, but "SSRF-guarded" is developer-speak on the first screen; it belongs in the workspace/docs, not the founder-facing proof cell.
  - **Resolution (fixed):** Proof cell now reads *"crawled in parallel (3s cap per domain)"*; the SSRF guard remains documented in `docs/architecture.md` and enforced in `src/lib/domains.ts`.

### Low (noted, accepted as-is)

- **L1 — Mobile landing header hides `How it works` / `Demo accounts` links** (only `Sign in` + vermilion `Open Demo App →` remain). Acceptable progressive disclosure at 375px; both sections remain reachable by scrolling.
- **L2 — Weekly Plan header actions wrap to two rows at 375px** (`Copy Qualified` + summary pill on line 1, `Export CSV (No Skips)` on line 2). Still fully readable, thumb-sized, zero overflow.
- **L3 — Demo Profile "Fireworks Nexus status & speed test" sits below the fold at 1280×800.** Intentional order (profile switch → defaults → diagnostics); reachable with one scroll.
- **L4 — Login profile card's `Active now` badge wraps below the name on 375px.** Clean two-line rhythm, no clipping.
- **L5 — Sidebar "Recent batches" shows identical `Services · HVAC` labels when two batches share a preset.** Dates disambiguate; full offer is in the hover `title` and on the Dashboard table.

---

## Pass #2 — Edge Cases, Race Conditions & State Resilience (T11)

### High

- **H3 — `Stop` left rows stuck on "Crawling live site" / "Streaming · tok" spinners forever.**
  - `handleStop` aborted the fetch but never moved non-terminal rows out of `queued` / `crawling` / `streaming`, so the matrix looked frozen after stopping.
  - **Resolution (fixed):** `handleStop` now marks every non-terminal row as `error` with *"Run stopped before this account finished. Open the row to retry live crawl or draft from a note."* (and clears row-reangle / re-angle state). Verified live: Stop mid-run → no `LIVE`, no spinners, stopped message visible, 0 batches saved.

- **H4 — Stale aborted runs could clobber a newer run's telemetry, timer, and re-angle state.**
  - After `Stop` or a rapid preset switch, the old `runBatch` catch/finally called `stopTimer()` and `setTelemetry(running: false)` unconditionally, and the old re-angle/row `finally` cleared `batchReangling` / `reanglingRowId` even if a newer run owned them.
  - **Resolution (fixed):** Guarded every cleanup path with `runIdRef.current === thisRunId` (runBatch end/catch, re-angle finally, single-row finally). Verified live: Stop → immediately launch SaaS preset → exactly 1 saved batch (`founder-saas`, 10 rows), no stuck spinners, verdict rendered, 0 console errors; tab switch mid-run (Researcher → Dashboard → Researcher) completes cleanly.

### Medium

- **M5 — Corrupted `localStorage` sub-structures could crash the UI even when JSON parsed.**
  - `loadDemoWorkspace` only checked that `rows` was an array; malformed rows (`null`, strings, missing `signals`), a verdict with non-array `contactFirst`, or a snapshot with non-object `rowDrafts` would throw in `VerdictPanel` / re-angle restore. `loadAngleMemory` accepted `null` / invalid-status entries that broke `summarizeAngleMemory`.
  - **Resolution (fixed):** Added `sanitizeRow`, `sanitizeVerdict`, `sanitizeAngleSnapshots` in `demo-workspace.ts` and `sanitizeOutcome` in `angle-memory.ts` (invalid entries dropped, fields coerced, ICP score clamped 0–100). Verified in Chromium: truncated JSON and malformed nested objects both self-heal to a working empty/partial workspace across all 4 tabs with 0 console errors.

- **M6 — Messy domain paste silently dropped invalid inputs with no count.**
  - Pasting 14 mixed lines (duplicates, `http://localhost:3000`, `127.0.0.1`, `8.8.8.8`, `javascript:alert(1)`, mixed-case URL) only showed `9 / 10` and overflow count; the 4 SSRF-blocked tokens vanished silently.
  - **Resolution (fixed):** Added a muted `N invalid skipped` counter beside the domain count with an SSRF-guard tooltip. Verified live: UI shows `4 invalid skipped · 9 / 10`, run button reads `Research These 9`; live batch contains 9 normalized domains (zero localhost/private-IP/JS-scheme leakage), dead domain + `goettl.com` isolated as blocked rows while other rows completed normally.

### Low (noted, accepted as-is)

- **L6 — Re-angle Compare Angles strip requires ≥2 cached angle snapshots.** A hand-seeded batch with no baseline snapshot shows only 1 tested angle after re-angle (real batches always save the baseline snapshot, so the strip appears as designed).
- **L7 — Older-batch re-angle + CSV export verified live:** older batch reopened from Dashboard table, re-angled in ~1.5–2.1s, updated in place (same id, order preserved, `default` + `cost` snapshots), and exported CSV includes `weekly_slot`, `email_body`, `followup_day3`, `followup_day7`, `linkedin_dm`, excludes Skips, contains zero `[[sig:N]]`, and escapes `=HYPERLINK`/`=SUM` formulas with a leading `'`.

### Regression tests added

- `tests/angle-memory.test.ts` — truncated/malformed storage self-heal, outcome sanitization, replied-as-contacted summary, clear.
- `tests/domains-csv.test.ts` — SSRF guard (localhost, private IPs, raw IPs, unsafe schemes), messy 14-line parsing meta, CSV required columns, marker stripping, formula escaping, weekly slot assignment.
- `tests/demo-workspace.test.ts` — malformed rows / verdict / angle snapshots sanitized; `updateSavedBatch` in-place update.
- `tests/e2e-ui.mjs` — corrupted/malformed localStorage self-heal across all tabs; messy 14-line paste UI counts; older saved-batch reopen + CSV export integrity (columns, no markers, formula escaping, No Skips).

Re-verified: `pnpm typecheck && pnpm build && pnpm test` (21/21), `pnpm test:e2e` (14/14), taste grep gate PASS, live T11 Chromium run 0 console errors.


---

## Pass #3 — Brand, Typography & Landing Comprehension Overhaul

### Changes shipped

- **Type system:** replaced Plus Jakarta Sans / Instrument Serif experiments with a single bold grotesk — `Archivo` (variable, 400–900) — for display + UI, keeping `JetBrains Mono` for data. Headlines are extrabold with tight tracking; global baseline keeps `h1/h2` at 800, `h3` at 700, buttons 600, labels 600.
- **Logo:** new custom Salvo mark (three ascending volley strokes, leading stroke vermilion) + `Salvo.` wordmark; favicon and OG image updated to match.
- **Landing comprehension:** hero two-column layout with an auto-cycling **How a batch runs** preview (Crawl → Judge → Draft, clickable phases, pause control, reduced-motion safe); interactive **Product Anatomy** stepper; **Who it's for** scope band; **FAQ** accordion; closing ink CTA band; mobile secondary section nav; scroll-progress line; active-section nav highlighting.
- **App polish:** bolder panel typography across Researcher / Weekly Plan / Demo Profile, animated KPI + column + verdict entry, loading skeleton, drawer/modal/tab transitions, global focus-visible ring, skip-to-content link.
- **Fixes found during QA:**
  - `metadataBase` warning → added `metadataBase`, `openGraph`, and `twitter` metadata to `layout.tsx` (URL overridable via `NEXT_PUBLIC_SITE_URL`).
  - Subtle ink `#8B8982` failed WCAG AA (3.35:1 on canvas) → darkened to `#75736D` (4.54:1 on canvas, 4.74:1 on white); tokens and docs updated.
  - Archivo loaded as six static weights → switched to the variable font build.

### Verification

- `pnpm typecheck && pnpm build` clean (no metadata warning).
- Taste grep gate PASS.
- `pnpm test` 21/21; `pnpm test:e2e` 15/15 including new landing interaction test (hero phases, stepper, FAQ, scroll progress, mobile nav, skip link).
- Visual QA captured at 1440×900, 1280×800, 375×812 across landing, login, populated Dashboard, Researcher results, Weekly Plan, inspector drawer, Demo Profile, and How-it-works modal — zero overflow, zero console errors.
- Performance (headless Chromium, 1280×800, local prod build): `/` LCP 732ms · CLS 0 · 15 resources · 249KB transfer · 2 font files; `/login` LCP 684ms · CLS 0; `/app` LCP 400ms · CLS 0.0002.
- Live Fireworks re-check on port 3000: `/api/health` `fireworksConfigured: true`; `/api/stream-test` 0.91s TTFT 900ms (routed `deepseek-v4p1-flash-1214-ultrafast`); 10-domain services batch 5.87s — 9 rows done, 1 blocked (SSRF/crawl guard), 6,776 tokens, Nexus router reported `glm-5p3-flash`.


---

## Pass #4 — Single-Page Signal Flow Workspace (Node Theme)

### Changes shipped

- **One page instead of four tabs:** removed the 236px sidebar, mobile 4-tab bar and `NAV_ITEMS`; `/app` is now one scrollable page with a slim top bar and a sticky `SectionJumpBar` (`Flow · Results · This week · Batches · Settings`).
- **Node theme:** new `NodePipeline` (5 connected nodes on an SVG dot-grid canvas, port dots, idle/running/done states, live step counts, dash-flow connectors) + `StatusChain` (`Not contacted → Contacted → Replied` on every qualified account node) + node-style account rows with port dots and filter chips with counts.
- **Results are immediate:** the latest saved batch auto-loads into the workspace on hydrate and profile switch; status changes persist synchronously before notifying parents so the pipeline, KPIs and filters update in the same tick.
- **Shared progress contract:** `SalvoWorkspace` gained `onProgressChange` (coarse snapshot: running, crawled, judged, completed, blocked) feeding the pipeline without re-rendering per token.
- **Docs & tests:** E2E migrated from tab navigation to section scrolling + new Signal Flow test (pipeline metrics, status chain persistence, aria-pressed, filters) — 16/16. AGENTS, taste-and-design, architecture and README updated.

### Verification

- `pnpm typecheck && pnpm build` clean; taste grep gate PASS; `pnpm test` 21/21; `pnpm test:e2e` 16/16.
- Visual QA at 1280×800 and 375×812: cold + populated top, flow, results, weekly plan, settings — zero horizontal overflow (`scrollWidth === clientWidth`).


---

## Pass #5 — Living Node Graph (Visual + Animated Node Theme)

### Research-backed direction

- NN/g animation guidance: motion must be unobtrusive, brief, subtle, and serve feedback/status — not decoration.
- React Flow / CSS-Tricks: curved SVG edges with `stroke-dashoffset` dash-flow and `<animateMotion>` pulses for travelling signal dots.
- MDN `prefers-reduced-motion`: hide travelling pulses/pings entirely for reduced-motion users.
- Sankey/flow convention: keep direction left → right, minimal labels with numeric emphasis.

### Changes shipped

- **NodePipeline rebuilt as a real graph canvas:** five circular icon nodes on an SVG dot-grid, joined by curved bezier edges with travelling vermilion signal pulses (slower when idle/saved, faster while running, hidden under reduced motion); each node shows an icon orb, step badge, done check, one-word label, single numeric stat and a micro-caption — no paragraphs. Mobile renders a vertical spine with connector lines.
- **Account nodes:** replaced score bars with SVG `ScoreRing` gauges (animated arc draw, colour by verdict), added a vertical tree rail with a travelling pulse while running, port dots, staggered entry, and the compact node-style `StatusChain` (circular step nodes with connecting hairlines, active ping, labels kept for clarity).
- **StatusChain restyle:** three connected circular nodes (`Not contacted → Contacted → Replied`) with icons, active ring/ping, `aria-pressed` and existing persistence path unchanged.
- **Tests:** E2E assertions updated for the visual pipeline (aria-label metrics, score rings); 16/16 pass.

### Verification

- `pnpm typecheck && pnpm build` clean; taste gate PASS; `pnpm test` 21/21; `pnpm test:e2e` 16/16; zero horizontal overflow at 1280×800 and 375×812.


---

## Pass #6 — Full Node Canvas (default `/app` view)

### Research-backed direction

- React Flow / n8n patterns: canvas with pan, zoom, draggable nodes, curved edges, minimap, fit-to-view.
- NN/g: animation should be brief and serve state; keep motion limited to running signals so multiple pulses do not compete.
- MDN `prefers-reduced-motion`: travelling pulses hidden; CSS transitions collapse.

### Changes shipped

- **`NodeCanvas`** — full interactive node graph as the default `/app` view:
  - Stages (`Input → Crawl → Judge → Outreach → Week`) connected to a Verdict hub, account nodes grouped by verdict (contact / consider / skip), and week-lane nodes (Tuesday / Thursday / Skip) with curved SVG edges and travelling signal pulses.
  - Pan (drag background), zoom (wheel + buttons + fit), draggable nodes, live minimap, status chip, keyboard-accessible node buttons.
  - Account nodes embed the `ScoreRing` + compact `StatusChain`; clicking opens the new `AccountNodeDrawer` (score breakdown, 3-touch evidence email, honesty audit, LinkedIn DM, outcome chain).
  - Cold state renders a Start node with both founder presets + Workspace node.
  - Compact (<640px) layout: single vertical spine at width-fit scale (91% on 375px) so nodes stay readable; pan vertically.
- **View toggle** `Canvas / Sections` in a slim sticky bar; sections view keeps the existing detailed workspace (pipeline, verdict, filters, weekly board, batches, settings) mounted but hidden so live runs keep streaming while switching.
- **Tests:** new full-node-canvas E2E (15 canvas nodes, zoom control, account-node drawer, status chain persistence updating the outreach stage stat, view toggle, overflow) — 17/17.

### Verification

- `pnpm typecheck && pnpm build` clean; taste gate PASS; `pnpm test` 21/21; `pnpm test:e2e` 17/17; zero horizontal overflow at 1440/1280/375; screenshots verified for cold/populated canvas, drawer, and mobile spine.


---

## Pass #7 — Full Feature Parity on the Node Canvas

### Changes shipped

- **Canvas toolbar** (sits above the canvas, stays one-screen): live status pill, Elapsed, Tokens, Compression, Cut; `Re-run / Stop`, `New week`, `Edit inputs`; `Copy Qualified`, `Export CSV (No Skips)`, status filter chips with counts (`All / Worth Tue / Consider / Skip / Not contacted / Contacted / Replied`), and `Clear memory`.
- **New canvas nodes:** `Re-angle` node with all 5 angle pills (batch re-angle via the engine, active angle highlighted, disabled while running) and `Batches` node listing the 3 most recent saved batches (1-click reopen) + link to all batches.
- **Filters dim non-matching account nodes** (opacity + pointer-events) without breaking the graph.
- **Account drawer upgrades:** per-account re-angle pills (~1s) and blocked/error recovery (manual fallback note → Judge & Draft From Note, Retry Live Crawl) wired through a new imperative `WorkspaceApi` bridge (`runBatch`, `stop`, `newWeek`, `reangle`, `openInputs`, `runSingleRow`, `clearMemory`).
- **Layout:** right-side utility column (Workspace, Re-angle, Batches); accounts reflow in bands of max 3 so 10-account batches still fit one screen.

### Verification

- `pnpm typecheck && pnpm build` clean; taste gate PASS; `pnpm test` 21/21; `pnpm test:e2e` 17/17 — canvas test now covers toolbar controls, 5-angle re-angle node, batches node, filter dimming, CSV export content, and Edit-inputs jump.
- 10-account canvas fits one screen at 1920×1015 (79%) and 1280×800 (59%), zero overflow.


---

## Pass #8 — Remove All Mock / Static-Preview Content

- Deleted the mock hero demo (`HeroFlowDemo`) and the static Product Anatomy previews (`AnatomyStepper` + hardcoded sample companies/scores) from the landing page; removed both component files.
- Hero restored to a full-width editorial layout; `#how` anchor now points to the Before/After section so navigation stays intact.
- Landing now shows only honest architecture facts and real demo-entry links; every account/score appears only after a real live batch in the workspace.
- E2E landing test updated to assert no "static preview" / "Product anatomy" / mock company names remain (17/17); docs aligned.


---

## Pass #9 — Clean-Slate Storage + Canvas Reset Data

- **One-time storage cleanup** (`salvo_storage_reset_v2` flag in AppShell hydration): on first load after this update, previously saved batches (`salvo_demo_workspace_v1`) and outcome marks (`salvo_angle_memory_v1`) are removed so the canvas starts from the Start node. Presets and demo profiles remain.
- **Canvas `Reset data` button** in the toolbar (always visible, red-tinted): two-step confirm dialog (`Reset all local data?` → Cancel / Yes, clear everything) clears workspace + memory and returns the canvas to the Start node. Settings' Clear All Local Data remains.
- E2E: new reset-flow test (18/18) covering cancel, confirm, storage wipe and Start node; existing fixtures set the cleanup flag so seeded tests stay deterministic.


---

## Pass #10 — Single Personal Workspace (demo profiles & presets removed)

### Changes shipped

- **Removed demo profiles everywhere:** deleted `DemoProfileLauncher`, removed Irham/Alex cards from landing & `/login`, removed profile badge/initials/"Switch demo" from `/app`, removed profile-switch section from Settings, removed per-profile filtering of saved batches. `/login` is now a one-click "Open workspace" page; landing has a single "Fill setup form / Open workspace" band.
- **Removed preset UI:** no founder preset cards/buttons in the workspace; the cold canvas shows a Start node that opens the setup form. `?preset=` handling removed; landing CTAs now use `/app?setup=1`.
- **New `WorkspaceSetupDrawer`:** one place to fill all four fields — What you sell, Who you sell to, 10 domains (live count + invalid/overflow hints), Starting angle — with validation and a single "Research These N Live (~5s)" button. Opens automatically on a clean first visit, from the Start node, from canvas `Edit inputs`, and from landing `?setup=1`.
- **New `WorkspaceApi.startBatch`** runs the live batch directly from the setup form (sets engine inputs + runs with overrides in one call).
- **Single workspace defaults:** Settings keeps "Workspace defaults · offer & target buyer" (saved locally and pre-filled into the setup form), Nexus status & speed test, and Clear All Local Data.

### Verification

- `pnpm typecheck && pnpm build` clean; taste gate PASS; `pnpm test` 21/21; `pnpm test:e2e` 18/18 (cold auto setup form + validation/count, login entry + `?next=`, workspace defaults prefill, clear data, canvas features, reset flow, 0 overflow, 0 console errors).


---

## Pass #11 — Remove AI-Slop Copy, Real Favicons, Real Screenshot, Useful Finishing Touches

- **Real domain icons:** new `DomainIcon` renders each account's real favicon (proxied via `/api/favicon?domain=…` with SSRF validation, 2.5s timeout, transparent-PNG 200 fallback and letter-monogram fallback) in canvas account nodes, sections matrix rows, Weekly Plan cards, account drawer and inspector — no more generic colored dots.
- **Real product image on landing:** captured a real screenshot of the empty workspace (canvas + setup form, no sample data) to `public/workspace-setup.png` and embedded it in the landing workspace band with an honest caption.
- **Removed AI-slop / invented numbers:** replaced the "Research Compression 2.5 hrs → 4.8s vs ~15 min…" tile with the real **Routed Model**; canvas toolbar "Compression" pill → **Judged x/y**; HUD subtext no longer says "Judgment over volume"; landing Before/After dropped "2.5 hrs", "45 minutes" and "15 tabs open. 2.5 hours of notes" claims.
- **Removed dead preset code** from `SalvoWorkspace` (`presetRequest`, `applyPreset`, `activePresetId`, `FOUNDER_PRESETS` usage) and saved batches now record `presetId/presetTag = null`.
- **Useful finishing touches:** `Edit inputs` now prefills the setup form from the active batch (offer, buyer, domains, angle); the setup form supports **Cmd/Ctrl + Enter** to run; clean workspaces still start from blank fields + saved defaults.
- E2E updated (18/18) with real-screenshot, favicon-image, prefill and no-slop assertions; taste gate PASS; docs aligned.


---

## Pass #12 — P0 + P1 Feature Completion (deep-research roadmap)

- **Import CSV/TXT + spreadsheet paste:** `extractDomainsFromTabular` detects tab/comma delimiters and the domain/website/url column; setup form has an **Import CSV / TXT** file button, paste interception for multi-column clipboard data, and deduped merge.
- **Suppression & cross-batch dedupe:** setup form lists domains already in local memory / saved batches (contacted / replied / seen) with dates, and a default-on **"Skip domains already contacted or replied"** toggle adjusts the run count.
- **Backup / restore / export:** Settings "Export & backup" card — JSON backup (workspace + memory), import/restore with reload, weekly plan **Markdown**, **ICS** calendar for Day-3/Day-7 follow-ups, and Print. Weekly Plan header also has Export Markdown.
- **Evidence links:** evidence cards show **Open live page ↗** linking to the exact crawled page URL (homepage/pricing/…), passed through all inspectors.
- **Canvas search / sort / shortcuts / pinch:** account search box (dims non-matches), By Fit / Input order sort, F = fit, +/− zoom, Esc handling; two-finger pinch-to-zoom on touch.
- **Undo delete batch:** deleting a saved batch shows a 7s "Batch deleted — Undo" toast (`restoreSavedBatch`).
- **Real dates & overdue follow-ups:** Weekly Plan shows the upcoming Tuesday/Thursday dates; account nodes and weekly cards show **Day 3 due / Day 7 due** from the real Contacted/Replied timestamp.
- **Batch funnel:** Sections hero shows Researched → Worth Tuesday → Contacted → Replied computed strictly from this batch + local marks.
- **Contact hints:** public emails literally found on crawled pages are listed in the inspector/drawer labeled "not verified".
- **Saved offers library:** save multiple offers in Settings; pick one in the setup form.
- Tests: unit 28/28 (new `tests/features.test.ts`), E2E 20/20 (new export/backup/ICS/funnel/undo and setup dedupe/offers/CSV-paste tests).


---

## Pass #13 — P2 + Cleanup Sprint (all remaining roadmap items)

- **Internal demo code removed:** deleted `src/lib/presets.ts` and all `DEMO_PROFILES` / `getDemoProfile` / `switchDemoProfile` / `profileIdForPreset` code; `demo-workspace` is now a single `WorkspaceStore` (`{ version: 2, defaults, savedBatches }`) with automatic migration from the legacy demo-profile shape. Unit tests rewritten (22/22).
- **`/login` removed:** landing links now point straight to `/app` / `/app?setup=1`; `/login` route, tests, and docs references deleted.
- **Print stylesheet:** `@media print` hides chrome/buttons/dialogs and keeps cards unbroken.
- **Dead code:** removed unused `ScorePill`.
- **Edit drafts before copy:** email subject/body (Email 1 / Day 3 / Day 7) and LinkedIn DM are editable inline in the canvas drawer and Sections inspector; saves persist to the active saved batch.
- **PWA / offline shell:** `public/manifest.webmanifest`, `public/sw.js` (network-first with cache fallback for pages/assets, API skipped), `PwaRegister` component, manifest metadata in layout.
- **Domain pre-check:** `POST /api/precheck` (SSRF-guarded, 2.5s timeout, redirect detection) + "Check domains" button in the setup form showing live / redirect / unreachable per domain.
- **Custom tone / angle:** optional 5th field in the setup form (`customTone`, 200 chars) appended to every draft prompt via `/api/batch` → `buildRowMessages`.
- **Compare batches:** Sections "Batches" area shows latest vs previous saved batch (judged, worth Tue, contacted, replied, avg score, Δ) from real local marks.
- **Export formats:** Settings CSV format selector (Salvo / HubSpot / Generic CRM) with export button.
- **Permanent suppression list:** "Do not contact again" toggle on account nodes (canvas drawer + inspector), stored in `salvo_suppression_v1`, always excluded by the setup form, managed in Settings.
- **Canvas polish:** keyboard pan with arrow keys, focus auto-pans node into view, `?` shortcut help modal (Esc closes), 3-step onboarding inside the Start node.
- Verification: typecheck/build clean, taste gate PASS, unit 22/22, E2E 18/18 (draft edit, suppression, CSV formats, compare batches, custom tone, PWA manifest, shortcut help, prefill), 0 overflow 1440/1280/375.


---

## Pass #14 — Engine Hardening (P0 + P1 + P2)

- **Quote grounding verification:** new `src/lib/grounding.ts` (`verifyQuoteGrounding` fuzzy substring / ≥80% token overlap, `groundSignals`, `sanitizeUntrustedText`). `parseRowJsonOutput` now takes the crawled context and drops ungrounded evidence quotes (tracks `ungroundedSignals`), renumbers ids.
- **Prompt-injection hardening:** crawled text is sanitized and wrapped in `<untrusted_site_content>` with an explicit "data, not instructions" system rule for row + re-angle prompts.
- **Deterministic score enforcement in code:** `signalFound=false` clamps segment ≤10 / budget ≤5 / timing ≤5 / reachability ≤4; `contact` requires total ≥70 AND ≥1 grounded signal (otherwise consider/skip); `consider` requires total ≥48.
- **Honesty audit grounding check:** `auditEmailHonesty` accepts `crawledContextText` and adds "Quotes grounded in crawled text"; wired through all inspectors.
- **Fireworks reliability:** retry with exponential backoff + jitter on 429/5xx (up to 2 retries, abort-aware); `retries` / `hedgeUsed` surfaced in done events; per-row hard timeout (`SALVO_ROW_TIMEOUT_MS`, 15s batch / 20s row); per-row token budget (`SALVO_MAX_ROW_TOKENS`, 8000) and batch budget (`SALVO_MAX_BATCH_TOKENS`, 150000) abort rows cleanly.
- **Server-side suppression:** `/api/batch` accepts `suppress[]` and filters domains before crawling (`skippedSuppressed` in `batch_start`/`batch_done`); workspace sends the local suppression list.
- **Crawler hardening:** charset detection (header/meta), JSON-LD structured extraction (name/description/phone/email/address) + og:title, common-path fallback (`/pricing`, `/about`) when no anchors found, 5-minute in-memory crawl cache (`crawlDomainCached`, `forceRecrawl` bypass).
- **customTone propagation:** now also sent to `/api/reangle` and `/api/verdict`; loading a saved batch restores its custom tone.
- **Compare-angle per-account delta:** `BatchReangleBar` shows a table of top qualified accounts × tested angles with deterministic craft score, best angle and Δ vs baseline.
- **Engine unit tests:** new `tests/engine.test.ts` (grounding, injection sanitize, prompt wrapping, score enforcement, honesty grounding, evidence markup, stream preview, JSON repair, model names) — unit 34/34, E2E 18/18, taste gate PASS.


---

## Pass #15 — Full Design & Copy Audit (all routes × 3 viewports)

- Captured 29 screenshots (1440×900, 1280×800, 375×812) across landing, cold setup form, populated canvas (10 accounts), account drawer, shortcut help modal, and Sections (top, flow, results, weekly, batches, settings). Verified `Archivo` active and zero horizontal overflow at every viewport.
- **Fixed stale demo-era copy:** FAQ answer (no `/login`/demo founder), Weekly Plan manual-note hint ("Sections → Results"), NodePipeline/NodeCanvas setup captions, empty-batches hint, setup-drawer intro ("fields", custom tone optional).
- **Fixed layout issues found in screenshots:**
  - Canvas toolbar rows now wrap on ≥sm (no more clipped "Reset data" at 1280) while staying horizontally scrollable on mobile.
  - Setup form field 3 header no longer wraps awkwardly ("Check domains" + "Import CSV" stay on one line).
  - Weekly Plan subtitle no longer reads "Local workspace's local workspace".
  - Sections collapsed summary bar stacks cleanly on mobile; jump-bar badge hidden below sm.
- Gate: typecheck/build clean, taste PASS, unit 34/34, E2E 18/18, 0 console errors.


---

## Pass #16 — Working Local Accounts (Register + Login)

- New `src/lib/auth.ts`: local accounts stored in `salvo_accounts_v1` with PBKDF2-SHA256 (100k iterations, random 16-byte salt) password hashes via Web Crypto; session in `salvo_session_v1`; per-account workspace data snapshots (`salvo_account_data_v1`) swap on login/logout so batches, memory, offers, suppression, and defaults are isolated per account. Plaintext passwords are never stored.
- New `/login` page (editorial two-column, bold Archivo) with `AuthForm`: **Create account** tab (name, email, password, confirm) and **Sign in** tab; inline validation/errors (duplicate email, wrong password, mismatch, weak password); `?next=/app...` honored; auto-redirects to `/app` when already signed in.
- `/app` is now protected: unauthenticated visits redirect to `/login`; header shows `Workspace · name · email` plus **Sign out**; Settings gains an **Account** card; sign-out stashes the account's data and clears active workspace keys.
- Landing nav/footer restored **Sign in** link to `/login`.
- E2E: new auth test (register → hashed storage/no plaintext, sign out, protected redirect, wrong password, login, duplicate email, mismatch) + `/login` overflow checks; auth seeded for existing suites — 19/19 pass, unit 34/34, taste PASS.


---

## Pass #17 — P0 Hardening: live verification, API guards, account controls

- **Live Fireworks verification after engine hardening:** real 10-domain batch on :3000 → 4.5s, 7 rows done / 3 blocked, 0 errors, 0 retries/hedge, model `deepseek-v4p1-flash-1214-ultrafast`, and **0 ungrounded quotes** (all 3 signals per row passed grounding verification); verdicts sane (contact 80/86, consider 53, skips 22–47). Grounding threshold 80% works on real model output.
- **API guards (`src/lib/api-guard.ts`):** sliding-window rate limits per IP+route + Content-Length body caps on `/api/batch` (10/min, 200KB), `/api/row` (30/min, 200KB), `/api/reangle` (20/min, 400KB), `/api/verdict` (20/min, 300KB), `/api/precheck` (20/min, 50KB), `/api/stream-test` (10/min, 20KB) → 429 + Retry-After / 413.
- **Auth controls:** `deleteAccount(password)` (verifies PBKDF2 hash, removes account + snapshot, restores guest data) with inline Settings UI; show/hide password toggle; secure-context warning banner when `crypto.subtle` is unavailable (e.g. plain http on a LAN IP); backup JSON now includes offers library + suppression list and restores them.
- **UI copy cleanup:** "Open in Researcher"/"Researcher" buttons renamed to "Open results"/"Results".
- Tests: unit 41/41 (new `tests/auth.test.ts` + `tests/api-guard.test.ts`), E2E 19/19 (auth test now also covers show-password + delete-account flow), taste PASS.


---

## Pass #18 — Engine Re-Verification (live endpoints + edge cases)

### Live checks (against `next start` on :3000 with real Fireworks key)
- `/api/health` → configured; `/api/stream-test` → 200 stream.
- **SSRF guard:** `/api/batch` with `127.0.0.1` / `localhost` → 400; `/api/precheck` private host → 400.
- **Validation:** short offer → 400 with clear message.
- **Guards:** 60KB body to `/api/precheck` → **413**; 21st quick precheck request → **429** (rate window works).
- **Batch with suppression + customTone:** 5 domains with 1 suppressed → 4 crawled (`skippedSuppressed: 1`), 3 done + 1 blocked, 0 errors, all signals grounded (0 ungrounded), customTone applied.
- **Re-angle:** 1.2s, 1 done, subject/body rewritten, `[[sig:N]]` markers preserved, customTone accepted.
- **Verdict:** 1.3s, 200 with contactFirst/skipList/pattern keys, customTone accepted.
- **Row manual fallback:** dead domain + manual note → drafted in 1.4s with grounded signals.
- **Crawl cache:** batch → row same domain → row `crawlMs: 0` (shared cache hit across route bundles), 1.4s.
- **Precheck:** live domain → redirect/live; dead domain → unreachable.
- **Favicon proxy:** real domain → image/png 990B; dead domain → 200 transparent PNG fallback.

### Issues found & fixed
- Crawl cache lived in per-route module copies → moved to `globalThis` so batch/row share it; cache hits now report `crawlMs: 0` (honest telemetry).
- Row-route timeout variable scoping → moved `rowAbort` to stream scope; batch/row now emit friendly `Row timed out after Xs.` / `Batch exceeded the N-token budget…` instead of raw abort errors.
- Fireworks retry backoff now cleans up its abort listener on resolve.
- Hedge delay configurable via `SALVO_HEDGE_MS` (default 2000 batch / 2500 re-angle).

### Notes (not bugs)
- Router variance: one batch routed to `glm-5p3-flash` took ~13s with 3 hedges (all rows hedged because the routed model was slower than the 2s hedge threshold); the deepseek ultra-fast route runs 4.5s. `SALVO_HEDGE_MS` / `SALVO_MAX_ROW_TOKENS` / `SALVO_MAX_BATCH_TOKENS` / `SALVO_ROW_TIMEOUT_MS` allow tuning per deployment.
- Unit 41/41, E2E 19/19, taste gate PASS.


---

## Pass #19 — Remaining P0/P1/P2 Completion

- **PWA install-ready:** generated PNG icons (`icon-192`, `icon-512`, `icon-maskable-512`, `apple-touch-icon`), manifest updated, layout icons metadata; verified live: manifest/sw/icons all 200 and service worker registered + controlling (`regs=1 controller=true`).
- **Accessibility:** polite `aria-live` region announces batch start/finish counts; verified keyboard/focus behaviours already in place (focus-visible ring, canvas focus auto-pan, arrow-key pan, `?` help modal).
- **Auth completeness:** one-time recovery code shown after registration (hashed + stored), "Forgot password? Use recovery code" reset flow, Change password in Settings, Switch account (`/login?switch=1`), secure-context warning, show/hide password; delete account remains password-confirmed.
- **Rate limit persistence + logging:** `guardApi` is async and uses Upstash Redis REST (`UPSTASH_REDIS_REST_URL/TOKEN`) when configured, falling back to in-memory; structured JSON `logEvent` for rejections and batch start/done.
- **Performance (1280×800 prod):** `/login` LCP 664ms · CLS 0 · 2 fonts; `/app` canvas LCP 68ms · CLS 0.0003 (sections toggle re-render 2.6s LCP sample is post-load interaction, not initial paint).
- **Live batch #2 with customTone:** 4.22s, 4/4 done, 0 retries/hedge, model `deepseek-v4p1-flash-1214-ultrafast`, 0 ungrounded quotes, custom tone respected (58/53-word drafts).
- **P2 cleanup:** `src/lib/demo-workspace.ts` renamed to `src/lib/workspace.ts` (imports + tests updated; storage key kept for migration); removed unused `profileName` prop from WeeklyPlanBoard; Reset data now has an **Undo reset** toast (8s) and clears offers + suppression too; Compare batches supports selecting any two batches when >2 saved; `.env.example`, README (deploy/HTTPS/PWA/cross-browser), AGENTS, TASKS (T13–T16), and `docs/nexus-qa-and-demo.md` refreshed; final screenshots saved to `docs/screenshots/`.
- Gate: typecheck/build clean, taste PASS, unit 42/42, E2E 19/19.


---

## Pass #20 — Full Live Browser E2E (real Fireworks) on branch (not merged to main)

Ran `scripts/live-e2e.mjs` (headless Chromium, fresh profile, `next start` on :3000, real Fireworks key): **17/17 checks passed**.

- Landing `Open Workspace` → `/app` redirects to `/login` when logged out ✅
- Register → recovery code shown → `/app` with setup form auto-open ✅
- Setup form live count `Research These 4 Live (~5s)` → live batch saved (model routed `glm-5p3-flash` this run: 7.7s; earlier deepseek route 4.2–4.6s) ✅
- 3 done rows with 3 grounded signals each (0 ungrounded), 1 dead domain blocked; verdict synthesized (1 contact / 3 skip) ✅
- Canvas renders 3 account nodes; account drawer opens; status chain Contacted persists to local memory ✅
- Re-angle (Cost & Margin) rewrote drafts and updated saved batch (6.3s on glm route; 1.2s on deepseek route) ✅
- Blocked row recovery panel → manual note → `Judge & Draft From Note` → row done (3.1s) ✅
- CSV export valid (weekly_slot headers, excludes skips, no `[[sig:` markers) ✅
- Reload keeps session + loads saved batch (4 account nodes incl. recovered) ✅
- Sign out → sign in restores account data (header + 4 nodes + 1 saved batch) ✅
- Zero browser console/page errors during the whole flow ✅

Notes:
- One earlier run failed at the crawl step (all 4 domains returned blocked in 3.0s, `model: null`) — a transient outbound-network/DNS failure on the sandbox; immediate re-run and `/api/row` diagnostic both crawled normally. No code change needed, but the batch route counts any crawl failure in `blockedRows`.
- Nexus router model variance affects wall-clock times (`deepseek-v4p1-flash-1214-ultrafast` ≈4.2–4.6s vs `glm-5p3-flash` ≈7.7s; re-angle 1.2s vs 6.3s).
- Branch `design/bold-landing-motion` left unmerged as requested.


---

## Pass #21 — Full Feature Audit (24/24) + bugs fixed

Ran `scripts/feature-audit.mjs` (headless Chromium, seeded fixtures, 1280×800) covering every UI feature not already in the main E2E suite: **24/24 passed** after fixes.

Coverage: canvas node drag, arrow-key pan + F refit, Copy Qualified (clean drafts), Reset data clears workspace+memory+offers+suppression, Undo reset restores all four, Clear memory, New week returns canvas to Start node while keeping saved batches, setup suppression + skip-known interaction, saved-offer picker, live precheck, section jump bar scroll, Compare batches selectors (>2 batches), weekly real dates + Day 7 overdue chip + Markdown export, Compare Angles + per-account delta table, CSV formats (HubSpot/Generic), JSON backup includes workspace+memory+offers+suppressed, backup import via file input restores everything, suppression remove in Settings, PWA manifest + SW registered, 0 console/page errors.

### Bugs found & fixed
- **Backup JSON omitted offers + suppression** (`buildWorkspaceBackup`) → Undo reset and backup import silently lost the saved-offer library and suppression list. Added `offers` + `suppressed` to the backup payload.
- **New week didn't reset the canvas** — the workspace engine cleared rows but the canvas kept showing the previous batch (fallback to latest saved batch). Added `onNewWeek` callback + `batchHidden` flag so New week returns the canvas to the Start node while saved batches remain in Batches.

Gate after fixes: typecheck/build clean, taste PASS, unit 42/42, E2E 19/19, feature audit 24/24. Branch unmerged.


---

## Pass #22 — Auth-aware Workspace CTA + final completions

- **Auth-aware "Open Workspace"**: new `AuthAwareLink` checks the local session on click — logged-in visitors go straight to the destination, logged-out visitors are routed to `/login?next=<destination>` so after register/sign-in they land exactly where they intended (e.g., `/app?setup=1` opens the setup form). Applied to landing nav, hero CTAs, workspace band and closing CTA; href attributes unchanged for no-JS fallback (the `/app` guard still redirects).
- **Favicon route** now runs the shared `guardApi` limiter (120 req/min per IP).
- **Observability UI**: batch retries/hedges from SSE (`retries`, `hedgeUsed`, `retriesTotal`, `hedgeTotal`) are tracked and surfaced as an amber "Retries · Hedge" pill in the canvas toolbar when > 0.
- **CI**: `.github/workflows/ci.yml` runs install → typecheck → build → taste gate → unit → E2E (Chromium) on every push/PR.
- E2E auth test now verifies logged-out landing CTA lands on `/login` directly; feature audit re-run 24/24; unit 42/42; E2E 19/19; taste PASS.


---

## Pass #23 — Workspace Creation Flow (create + name workspace first)

- New `WorkspaceStore.name` field (`src/lib/workspace.ts`) + `updateWorkspaceName()`; defaults blank.
- **First-run "Create your workspace" dialog** after login/registration when the workspace has no name: Step 1 · Workspace → name input (`#workspace-name`) → Create workspace → then the setup form auto-opens. Existing accounts/data without a name are prompted once.
- **Canvas Workspace node** now shows the workspace name (`QA Workspace`) instead of "Nexus"; header shows `{workspace} · {user}`; canvas status chip uses the workspace name.
- **Settings → Workspace name** card to rename anytime (saved to the local account); **Reset data** keeps the workspace name while clearing batches/memory/offers/suppression.
- Fixed stale-closure bug in `handleClearAllLocalData` (`store.name` missing from useCallback deps) found by the feature audit.
- Tests: unit 43/43 (updateWorkspaceName), E2E 19/19 (cold visit + auth flows create workspace; reset keeps name), feature audit 24/24, live E2E 17/17 with real Fireworks (register → create workspace → setup → batch → drawer → re-angle → blocked recovery → CSV → reload → sign-in). Live script made resilient to transient crawl timeouts (asserts >=2 done + >=1 blocked).
- Screenshots refreshed (`docs/screenshots/canvas-1280.png` shows the workspace-named node).


---

## Pass #24 — Deep-research roadmap: P0 + P1 + local P2 features

- **Follow-up Queue (`#today`)**: `src/lib/followups.ts` computes due Day 3 / Day 7 / break-up touches across saved batches from Contacted marks + configurable cadence (`WorkspaceStore.cadence`, defaults 3/7/14); `FollowUpQueue` UI with Copy, Mark sent, Snooze 2d, Not interested (sets outcome Lost + auto-suppress + logs activity). Today badge in jump bar, hero banner, canvas toolbar pill.
- **Notes + Activity timeline**: `src/lib/activity.ts` local notes per domain + activity log (status changes, notes, follow-ups, suppression); `AccountNotesPanel` in drawer & inspector.
- **Site change detection**: `src/lib/site-changes.ts` stores crawl snapshots and diffs new/removed pages, token similarity, notable new lines; recorded on `row_crawled`; `SiteChangeNote` shown in drawer/inspector.
- **Contact person**: `src/lib/contacts.ts` + `ContactPersonCard` (name/title/email/phone, "Use hint" from crawled emails) in drawer & inspector.
- **Extended outcome stages**: `FounderOutcomeStatus` adds `meeting | won | lost`; stage buttons in drawer & inspector (Lost auto-suppresses); StatusChain visuals + memory summary updated.
- **Cadence + notifications + webhook + backup reminder**: Settings cadence editor, local browser notifications (one per day while open), webhook JSON export to a user URL, last-backup timestamp + reminder; **Batch trend** table + CSV export in Batches.
- **Command palette (⌘K/Ctrl+K)** with account/batch/section search; header Search button.
- **Security headers**: CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy in `next.config.ts`.
- **Tests**: unit 48/48 (new `tests/workspace-features.test.ts`), E2E 19/19, feature audit **30/30** (queue, mark-sent, notes, contacts, palette, stage buttons), taste gate PASS.
- **Deferred (need backend/credentials)**: server-side auth + Neon/Postgres sync, WebAuthn passkeys (needs server challenge verification), Web Push VAPID, multi-workspace + team invites.


---

## Pass #25 — P0 from research #3: Quality Lab, compliance kit, WCAG 2.2

- **Quality Lab / eval harness:** `src/lib/quality-eval.ts` with 5 golden fixtures (grounded contact, fabricated quote dropped + contact downgraded, missing-signal score clamps, skip rows without follow-ups, malformed JSON repair) run deterministically via `runGoldenEvals()`; local trace log (`salvo_quality_log_v1`) records every live row (verdict/score/signals/ungrounded/honesty pass-rate) plus draft edits; Settings → Quality lab shows golden pass-rate (5/5), rows logged, grounded %, avg honesty, draft edits, Clear trace log. Unit tests in `tests/evals.test.ts`.
- **Draft compliance kit (CAN-SPAM-ready):** `src/lib/compliance.ts` + `WorkspaceStore.compliance` (sender name, physical address, opt-out line, append toggle) editable in Settings → Draft compliance. Footer appended at copy/export time (evidence copy, Copy Qualified, CSV, Markdown) when enabled; honesty audit gains "Opt-out + physical address footer" check when enabled; suppressed domains never drafted.
- **WCAG 2.2:** keyboard alternative to node dragging (arrow keys move the focused node, Shift = 40px; canvas pan untouched) + Help modal line; `scroll-padding-top: 7.5rem` + focus scroll-margin so sticky header/view bar never obscure focus (2.4.11); minimum 24×24 pointer targets for standalone buttons (2.5.8); login header gains consistent Help · FAQ link; recovery code has a Copy button.
- Tests: unit 50/50, E2E 19/19, feature audit 34/34 (keyboard node move, compliance save + footer on copy, quality lab 5/5), taste gate PASS.


---

## Pass #26 — P1/P2 completion: data controls & retention, contextual onboarding, angle × outcome analytics

- **Data controls & retention (`Settings → Data controls & retention`):**
  - **Erase one domain** (right-to-erasure): removes its rows from saved batches (dropping empty batches), outcome mark, notes, activity, contact person, crawl snapshots/changes, follow-up log, suppression entry, and quality trace — with two-step confirm and a summary message (`src/lib/data-controls.ts:purgeDomainData`).
  - **Retention purge**: configurable days (0 = keep forever) purging crawl snapshots/site-change records/notes/activity/follow-up log/quality trace older than the cutoff — saved batches untouched (`purgeOlderThan`).
- **Contextual onboarding (pull revelations)**: `ContextHint` dismissible tips at the moment of need (Flow: setup form + shortcuts; Today: queue actions; Batches: compare/trend), seen-state remembered locally, and Settings → "Show onboarding tips again" resets them.
- **Angle × outcome analytics**: Batches card aggregating accounts/contacted/replied+ (replied/meeting/won) per angle from real local marks, with reply rate and **Export angle CSV**.
- Unit **54/54** (new `tests/data-controls.test.ts`: purge single domain, empty-batch drop, retention purge, persistence), E2E 19/19, feature audit **41/41** (added angle card/CSV, hint show/dismiss/reset, data-controls card, erase domain, retention purge), taste gate PASS.
- Deferred (need backend/credentials): server-side auth + Neon sync, passkeys, Web Push VAPID, multi-workspace/team, Chrome extension.


---

## Pass #27 — Live pipeline run untuk signalcut.tech (+ crawler fix)

- **Bug ditemukan & diperbaiki:** domain milik user `signalcut.tech` 308-redirect ke `www.signalcut.tech`; crawler hanya me-retry `www.` pada kegagalan DNS/TLS, bukan timeout — sehingga redirect chain menghabiskan budget 2.6s dan row selalu blocked. Fix: homepage timeout diturunkan ke 2.0s dan retry `www.` kini juga berlaku untuk timeout/redirect stall (dalam budget total 3s).
- **Pipeline penuh setelah fix (semua via server :3000 + Fireworks asli):**
  - Precheck: `signalcut.tech` → redirect 308 → `www.signalcut.tech` ✅
  - Batch (1 domain, customTone): **2.52s**, crawl homepage+pricing 926ms, model `deepseek-v4p1-flash-1214-ultrafast`, TTFT 949ms, 1.219 tok/s ✅
  - Row: company "SignalCut", verdict **contact**, skor **76**, 3 signals **0 ungrounded**, customTone dipatuhi (draft blunt, pendek) ✅
  - Re-angle (Cost & Margin): **1.17s**, subject "Cut wasted outbound spend", marker `[[sig:2]]` utuh ✅
  - Verdict: **1.0s**, editorial pattern + contactFirst ✅
- Gate: typecheck/build clean, taste PASS, unit 43/43→(dengan file lama) 43, E2E 19/19.

## Pass #28 — Engine hardening (output model invalid, validasi verdict, test crawler)

- **Retry sekali saat output model kosong/tidak bisa di-parse:** `parseRowJsonOutput` kini melempar error jelas untuk output non-JSON atau objek kosong (`{}`), dan route `/api/batch` + `/api/row` me-retry stream Fireworks satu kali (`row_retrying` event) sebelum jatuh ke `row_error` — sebelumnya objek kosong diam-diam tersimpan sebagai row skip tanpa bukti.
- **Verdict anti-halusinasi domain:** `contactFirst` dan `skipList` dari `/api/verdict` kini hanya menerima domain yang benar-benar ada di rows batch (pick karangan model dibuang, fallback deterministik dipakai).
- **Grounding threshold configurable:** `SALVO_GROUNDING_MIN_OVERLAP` (default 0.8, clamp 0.5–1.0).
- **Test crawler baru:** `tests/engine-crawler.test.ts` — ekstraksi title/meta/OG, pembersihan HTML (strip nav/script/footer, budget `maxChars`), `discoverSubpages` (prioritas + cap 2 subpage, tolak eksternal/aset), `guessCompanyName`, `decodeHtmlEntities`, env grounding, dan guard parse.
- **Probe live (4 domain asli):** done 4/4, blocked 0, 0 ungrounded, total **3.9s**, routed `deepseek-v4p1-flash-1214-ultrafast`, token 2632, retries 0.
- Gate: typecheck/build clean, unit **62/62**, live E2E **17/17**, taste PASS.

## Pass #29 — Reliabilitas crawler (hedged apex/www) + kualitas output live + engine scorecard

- **Crawler hedged homepage:** apex `https://domain` dan `https://www.domain` kini di-race — gagal cepat (DNS/TLS/HTTP) langsung coba www; apex yang menggantung >900ms memicu request www paralel, mana yang sukses duluan dipakai. Situs dengan redirect lambat (mis. signalcut.tech) turun dari 2447ms → 2198ms.
- **Quote tidak terpotong mid-word:** `htmlToCleanText` memotong di batas kata/baris — sebelumnya excerpt terpotong menghasilkan kutipan seperti `"Applewood is ALWAYS seeking c"` yang lolos grounding tapi jelek sebagai bukti.
- **Skip row tidak bocorkan draft:** `parseRowJsonOutput` mengosongkan `emailSubject/emailBody/linkedinDm` untuk verdict skip, dan subject tanpa body ikut dibuang — export tidak pernah menampilkan setengah draft.
- **Engine scorecard (`scripts/engine-scorecard.mjs`):** tool CLI untuk menilai kualitas engine live — grounding, honesty audit 6 cek, spam flags, verdict spread, timing, retries/hedge, leak draft. Run terakhir (5 domain asli): done 5/5, 0 blocked, 0 ungrounded, 0 truncated quotes, honesty 6/6, spam flags 0, batch 3.8s, avg crawl 1015ms / infer 1440ms → **VERDICT: CLEAN**.
- Gate: typecheck/build clean, unit **64/64**, live E2E **17/17**, taste PASS.

## Pass #30 — P0 founder-outbound features (deep research → build)

- **Reply triage** (`/api/reply`, `ReplyTriagePanel` in canvas drawer + sections inspector): deterministic rules classify Interested / Not now / Not interested / Unsubscribe / Unclear; Fireworks sharpens summary + draft reply (untrusted wrapper, no invented pricing); status + suppression decisions are always derived from the final classification in code, never trusted from the model. Apply button sets Replied or Lost (+ permanent suppression for Unsubscribe / Not interested), logs activity, persists per domain. Live probe: 5/5 replies classified correctly in ~1.0–1.2s.
- **Subject line lint** (`src/lib/subject-lint.ts` → Send-Readiness Audit): 36–50 char mobile window, ≤10 words, spam-trigger words, ALL CAPS, "!", emoji, and AI-cliché subjects ("Quick question", "Following up", "Checking in", "Touching base"). Wired into all honesty-audit call sites (drawer, inspector, weekly board, quality log, scorecard).
- **Sender health** (`/api/dns-check`, `SenderHealthCard` in Settings): DNS-over-HTTPS (Cloudflare → Google fallback) checks MX, SPF (flags ~all softfail), DKIM across common selectors or a user-supplied selector, DMARC policy; plain-language fix list + warmup/daily-cap guide. Live: stripe.com → READY TO SEND (all 4 pass), signalcut.tech → NEEDS WORK (DKIM selector + DMARC p=none guidance).
- **Contact quality** (`src/lib/contact-quality.ts`): hint chips + contact card email labelled Named mailbox / Free-mail / Shared inbox / Invalid; hints ranked named → free-mail → shared → invalid; "Use hint" picks the best.
- **Prompt calibration:** row + re-angle prompts now cite the 2 strongest grounded signals when ≥2 exist (1 if only 1) and demand a specific 36–50 char subject. Scorecard live: cooper draft deep(2) cited, 71 words, 7/7 honesty checks, subject 43 chars clean; batch 3.1s, 0 ungrounded, 0 truncated quotes, 0 skip leaks → **VERDICT: CLEAN**.
- **DKIM selectors:** added s1/s2/titan/resend/sendgrid to the common list.
- Gate: typecheck/build clean, unit **76/76** (new `tests/p0-features.test.ts`), UI E2E **20/20** (new P0 flow: reply triage → apply Lost + suppress, DNS check → verdict badge), live E2E **17/17**, taste PASS.

## Pass #31 — Design pass untuk fitur P0 (screenshot-driven)

- **Sender health card:** header disamakan dengan kartu Settings lain (h2 polos, tanpa ikon), label "DKIM selector" tidak wrap lagi sehingga input domain/selector/button sejajar di desktop & mobile; kotak rekomendasi kini netral "Optional polish" saat verdict READY dan amber "Fix next" saat NEEDS WORK; `aria-live` pada hasil.
- **EvidenceEmailPanel:** lint subject live tepat di bawah subject (view + edit mode) — hijau "26 chars · 4 words — fits mobile, no spam triggers" atau amber dengan detail masalah + jumlah warning lain.
- **ContactPersonCard:** tombol "Use hint" yang wrap dua baris diganti baris penuh yang rapi (email di kiri, "USE HINT · SHARED INBOX" di kanan) — lebih terbaca di drawer sempit & mobile.
- **ReplyTriagePanel:** `aria-live` pada kartu hasil; badge/next-step/draft/apply sudah sesuai sistem visual (hairline border, mono labels, ink/vermilion, tanpa slop).
- Verifikasi visual: 12 screenshot (drawer triage empty/result/apply, subject hint, contact person, honesty audit, sender health ready/needs-work/open, mobile 375px) — 0 horizontal overflow di 375px.
- Gate: unit 76/76, UI E2E 20/20, live E2E 17/17, typecheck/build clean, taste PASS.

## Pass #32 — Conversation threads + memori AI multi-turn + uji hidup penuh di signalcut.tech

- **Riset:** reply harus menghentikan sequence (Woodpecker), balasan ditangani cepat dengan konteks percakapan + human-in-the-loop + activity feed (Instantly Reply Agent), follow-up selalu bawa sudut baru.
- **Thread percakapan lokal (`src/lib/threads.ts`, key `salvo_threads_v1`):** pesan keluar (Email 1 saat Contacted, Day 3/7/break-up saat Mark sent, balasan terkirim) + pesan masuk dengan triage AI menempel (kelas, ringkasan, next step, draft). Idempoten per step, marker `[[sig:N]]` di-strip, cap 60 pesan/domain, event `salvo-thread-change` untuk sinkron UI. Ikut di JSON backup, right-to-erasure, dan retention purge.
- **Memori multi-turn:** `/api/reply` menerima `history` (maks 8 pesan, dibungkus `<untrusted_thread_history>`), prompt mewajibkan model memakai riwayat (tidak mengulang, menepati janji/next step sebelumnya, melanjutkan percakapan). Keputusan status/suppression tetap deterministik dari klasifikasi.
- **UI (`ReplyTriagePanel` → "Conversation · reply triage"):** riwayat percakapan (out/in, step, subjek, waktu, expand untuk pesan panjang, badge triage + ringkasan + next step + details draft AI lama), textarea balasan prospek, draft balasan **editable** + Copy + **Log reply as sent**, Apply status, tombol "Log Email 1 as sent".
- **Auto-log outbound:** Contacted (drawer & inspector) → Email 1; Mark sent di Follow-up Queue → Day 3/7/break-up. Queue sudah berhenti otomatis untuk status replied.
- **Uji hidup penuh di `signalcut.tech` (`scripts/signalcut-e2e.mjs`) — 17/17:**
  - Offer: "I help early-stage AI SaaS products land their first 100 paying customers with done-for-you outbound…" → verdict **consider**, skor 54–60, 3 sinyal grounded, 0 ungrounded, subject bersih, batch ~1.7–2.6s, model `deepseek-v4p1-flash-1214-ultrafast`.
  - Contacted → thread 1 msg → balasan 1 ("Interested — how much…") → **interested**, draft jujur soal harga ("Pricing depends on scope… Tuesday 10am or Thursday 2pm?") → Log sent → thread 3 msg → balasan 2 ("Tuesday 10am works. Send over the target list…") → **interested**, ringkasan "confirmed Tuesday 10am and asked for the target list before the call", draft "Tuesday 10am it is — invite is on its way. I'll send the target list by Monday…" (memakai riwayat) → Apply → replied → follow-up queue berhenti → re-angle tidak merusak thread → reload thread tetap 4 msg → CSV bersih → 0 console error.
- **Scorecard (offer SignalCut, domain signalcut.tech + stripe.com + applewoodfixit.com):** consider 1 / skip 2, 0 blocked, 0 ungrounded, 0 truncated, honesty **7/7** (deep 2 sinyal), subject lint bersih → **VERDICT: CLEAN**. Scorecard kini mengaudit draft `consider` juga.
- Gate: unit **81/81** (`tests/threads.test.ts` baru), UI E2E **20/20** (alur percakapan penuh di drawer), live E2E **17/17**, feature audit **41/41**, signalcut lifecycle **17/17**, typecheck/build clean, taste PASS.

## Pass #33 — P0 + P1 dari deep research kompetitor (Instantly / lemlist / Smartlead / Clay)

- **Today inbox (unibox):** bagian Today kini punya **Replies awaiting your answer** (thread dengan pesan terakhir inbound yang belum dijawab; unsubscribe/not-interested dikecualikan) + tombol "Open conversation" yang pindah ke canvas dan membuka drawer akun (`openAccountRequest`), **Reconnect reminders due**, dan follow-up queue. Header jadi "Today · N waiting".
- **Kelas balasan baru:** `out_of_office` (auto-reply — status tetap Contacted, tidak suppress, draft "check back after…") dan `referral` (salah orang — draft minta nama/email kontak yang benar). Aturan deterministik `unsubscribe` & `out_of_office` high-confidence selalu menang atas kelas model yang bertentangan. Live probe: OOO → contacted (draft "check back Tuesday"/"after Jan 5"), referral → replied (draft minta email Dana), balasan "back from OOO" dengan riwayat → interested + recap offer.
- **Override manual:** baris "Wrong class?" di kartu triage; mengubah kelas memperbarui status/next-step deterministik + menempel ulang triage ke pesan inbound di thread + activity log.
- **Reconnect reminders (`salvo_reminders_v1`):** tombol Remind me (2 minggu / 1 bulan / 3 bulan) untuk balasan "not now"; muncul di Today saat jatuh tempo (Open / Snooze 7d / Done); ikut backup, right-to-erasure, retention purge.
- **Bounce + MX check:** `/api/email-check` (DoH MX) + tombol "Check MX" di Contact person (live: info@cooperclimatecontrol.com → accepts mail; hello@does-not-exist… → "No MX records — will bounce"; gmail → free-mail + MX OK). Tombol **Bounced** di drawer & inspector → Lost + suppress + activity.
- **A/B subject:** prompt row + re-angle meminta `emailSubjectAlt`; parse menyimpan alt (dibuang untuk skip); sanitizer workspace mempertahankannya; EvidenceEmailPanel menampilkan blok Alt subject dengan lint live, "Use as subject", dan Copy.
- **Compliance links:** `bookingUrl` + `unsubscribeUrl` (hanya http/https, di-sanitize) masuk footer copy/export + form Settings.
- **Pacing tracker:** Sender health menghitung email keluar dari thread → bar chart 7 hari + "Sent today N · last 7 days M" + peringatan >40/hari.
- **Reply outcomes analytics:** kartu di Batches — threads, got a reply, median first reply, first reply by touch (Email 1/Day 3/Day 7/Break-up), distribusi kelas triage.
- **LinkedIn DM** kini bisa di-"Log as sent" ke thread (step `linkedin`, tidak dihitung pacing email).
- Gate: unit **89/89**, UI E2E **21/21** (tes baru: OOO keeps sequence, Replies inbox → Open conversation, reminder → due → Done, override, pacing, reply outcomes), signalcut lifecycle **18/18**, live E2E **17/17**, feature audit **41/41**, typecheck/build clean, taste PASS.

## Pass #34 — P2: kirim email sungguhan (SMTP), sync balasan (IMAP), HubSpot CRM, enrichment kontak, re-check situs

- **SMTP send (`src/lib/email-send.ts`, `/api/send-email`):** nodemailer via env `SMTP_HOST/PORT/USER/PASS/FROM/FROM_NAME`; validasi penerima/subjek/body, strip `[[sig:N]]`, tolak placeholder `[Your Name]`. UI `SendViaSmtpButton` (dua langkah konfirmasi) di panel Conversation: **Send Email 1 via SMTP** (otomatis log day0 ke thread + status Contacted) dan **Send reply via SMTP** (pakai draft editable + log outbound reply). Settings → Integrations: status + test-send.
- **IMAP reply sync (`src/lib/imap-sync.ts`, `/api/sync-replies`):** imapflow + mailparser; envelope pass dulu untuk filter domain (termasuk subdomain), lalu fetch body hanya untuk yang cocok; client "Sync replies from mailbox" di Today → `recordInboundReply` dengan `externalId` (Message-ID) untuk dedupe → auto-triage `/api/reply` dengan history → activity log. Unit test: parsing RFC822, matching domain, dedupe; route test: unconfigured → 503 `imap_unconfigured`. (Koneksi ke mailbox IMAP asli butuh kredensial user.)
- **HubSpot CRM sync (`src/lib/crm-sync.ts`, `/api/crm-sync`):** upsert contact by email (search → PATCH/POST), `hs_lead_status` dipetakan dari outcome, `description` berisi verdict/angle/score/outcome/note. Tombol **Push to HubSpot** di drawer & inspector. Diuji terhadap mock HubSpot API (create lalu update).
- **Enrichment kontak:** crawler `extractContactLines` (social links LinkedIn/IG/FB/X/TikTok/YouTube + `tel:`/telepon) masuk ke crawled text; client `extractPhoneHints` + `extractSocialLinks`; Contact person card menampilkan **Phone hints** (klik untuk isi) dan **Socials** (link keluar).
- **Re-check situs:** `/api/site-check` re-crawl fresh (maks 10 domain), Today menampilkan tombol **Re-check contacted sites (N)** → `recordCrawlSnapshot` diff → daftar perubahan situs (halaman baru/terhapus/baris baru) dengan link ke percakapan.
- **Integrations card** di Settings menampilkan status SMTP/IMAP/HubSpot (Connected / Not configured + nama env).
- **Uji mock penuh (`scripts/integrations-e2e.mjs`) — 14/14:** mock SMTP menerima Email 1 & reply (tanpa marker), mock HubSpot create→update, IMAP unconfigured 503, site-check live stripe.com OK, UI: enrichment phone/social tampil, konfirmasi penerima, Send Email 1 via SMTP → thread + Contacted, Send reply via SMTP → thread 3 msg, Push to HubSpot dari drawer, Integrations card akurat, 0 console error.
- Gate: unit **96/96** (`tests/integrations.test.ts`), UI E2E **21/21**, integrations E2E **14/14**, live E2E **17/17**, feature audit **41/41**, signalcut lifecycle **18/18**, typecheck/build clean, taste PASS.

## Pass #35 — Rekaman demo otomatis (video + narasi + caption)

- `scripts/demo-record.mjs`: Chrome headless (1920×1080) menjalankan alur penuh — landing scroll + FAQ, register (akun lokal + recovery + buat workspace "SignalCut Outbound"), sign out → sign in (restore), isi setup (offer outbound AI SaaS, persona Founder, 5 domain termasuk signalcut.tech), run live, drawer SignalCut (score → 3-touch → evidence → audit → contact hints), Contacted → balasan Interested → log reply → balasan kedua (multi-turn) → Apply Replied, Today inbox, Reply outcomes, Sender health DNS stripe.com → READY TO SEND, Integrations, Quality lab.
- Frame capture ~7fps dengan timestamp → ffmpeg concat VFR → H.264; narasi `say -v Damayanti` per scene di-align `adelay` + `amix` ke timestamp scene; caption overlay DOM + click ripple; crawl cache di-pre-warm sebelum rekam.
- Hasil: `docs/demo/salvo-demo.mp4` — 135.1s, 1920×1080, h264+aac, 10 MB, 1031 frame, **0 page error**; run live: SignalCut **consider 54** (3 sinyal grounded, 0 ungrounded), 4 lainnya skip; multi-turn draft "Tuesday 10am it is — invite is on its way. I'll send the target list by Monday…"; transkrip `docs/demo/salvo-demo-script.md`.
- Verifikasi frame di 12 titik (landing/register/workspace/login/setup/drawer/triage/today/reply outcomes/DNS/integrations/quality) — semua sesuai.

## Pass #36 — Remotion edit: intro/outro, lower-third, VO baru, background music

- `demo-video/` (subproject Remotion 4, terpisah dari tsconfig Next): `src/SalvoDemo.tsx` + `Root.tsx` — 1920×1080 @30fps, 4241 frame (141.4s): Intro brand card animasi (spring tile/wordmark/chips), FootageLayer (OffthreadVideo + slow push-in + chapter pill + watermark + lower-third caption card + progress bar dengan tick scene), Outro "Judgment over volume."; font Archivo + JetBrains Mono di-bundle lokal (`public/fonts/*.woff2`).
- Audio: VO `say -v Damayanti` per scene + intro/outro di-align ke timestamp scene (`scenes.json`); background music royalty-free hasil sintesis `scripts/gen-bg-music.mjs` (pad Am9–Fmaj7–Cmaj7–G6, bass, pluck, pulse; 152s stereo 44.1k), volume 0.42 dengan fade in/out.
- `scripts/demo-record.mjs` dapat mode `SALVO_DEMO_CLEAN=1`: footage bersih (tanpa caption/brand bawaan, ripple klik tetap) + `docs/demo/raw/scenes.json` + VO wav ke `demo-video/public/vo/`.
- Render via Chrome lokal (`--browser-executable`), hasil `docs/demo/salvo-demo.mp4` — 141.4s, 1920×1080, h264+aac, 27.3 MB, audio mean -17.4 dB; versi polos disimpan sebagai `docs/demo/salvo-demo-simple.mp4`.
- Verifikasi frame: intro (t=2s), footage scene 5 (t=78s, caption + pill + progress + audit 7/7), outro (t=139s) sesuai.

## Pass #37 — Final deliverables + full verification battery + merge ke main

- Video deliverables: `docs/demo/salvo-demo.mp4` (2:21, Remotion edit; intro VO dipendekkan ke 3.19s agar tidak tumpang tindih dengan scene 1), `salvo-demo-720p.mp4` (7.1 MB), `salvo-demo-poster.jpg`, `salvo-demo.srt` (`scripts/gen-demo-srt.mjs`, 10 cue), `salvo-demo-simple.mp4`, `docs/SUBMISSION.md`, README demo section.
- Full verification pada build final: typecheck + build bersih · unit **96/96** · UI E2E **21/21** · live E2E **17/17** · feature audit **41/41** · integrations E2E **14/14** · signalcut lifecycle **18/18** · engine scorecard **CLEAN** (run terakhir: signalcut.tech **contact**, draft 73 kata deep(2), 7/7 honesty, 0 ungrounded) · taste PASS.
- Merge `design/bold-landing-motion` → `main` (fast-forward, lokal; tidak ada remote).

## Pass #38 — Integrasi diatur dari web (Settings → Integrations), tanpa env Vercel

- **`src/lib/integrations-store.ts`:** kredensial SMTP/IMAP/HubSpot milik user disimpan di `localStorage` (`salvo_integrations_v1`, di-sanitize, per-akun di DATA_KEYS auth, ikut wipe di data-controls) dan dikirim per-request ke API Salvo — tidak pernah disimpan di server. Env server tetap jadi fallback.
- **Override server:** `resolveSmtpConfig` / `resolveImapConfig` / `resolveCrmToken` — body request (`smtp`/`imap`/`crm`) menang atas env; route `/api/send-email`, `/api/sync-replies`, `/api/crm-sync` menerima override; GET tetap melaporkan status env saja.
- **UI Settings → Integrations:** form lengkap SMTP (host/port/user/pass/from/from name + test send), IMAP (host/port/user/pass/mailbox), HubSpot token; badge status "Connected · this browser" / "Connected · server env" / "Not connected"; Save + Disconnect + notice.
- **Komponen pemakai:** `SendViaSmtpButton`, `CrmPushButton`, AppShell sync-replies kini membaca store lokal + event `salvo-integrations-change`; payload kredensial ikut di POST.
- **Tes:** unit **98/98** (override precedence + store sanitize/clear); integrations E2E **18/18** — server terisolasi tanpa env SMTP/HubSpot: API tanpa kredensial → 503, override per-request → mock SMTP menerima & mock HubSpot create/update; browser: isi form SMTP + HubSpot di Settings → badge Connected, kredensial hanya di localStorage (GET server tetap unconfigured), Send Email 1 via SMTP & Push to HubSpot dari drawer berhasil. Regresi: UI E2E **21/21** (0 overflow 375px), live E2E **17/17**, feature audit **41/41**, signalcut **18/18**, typecheck/build clean.

## Pass #39 — Verifikasi production di Vercel (https://salvo-snowy.vercel.app)

- **Smoke API (21/21):** health (fireworksConfigured true, nexus), landing + security headers (CSP/XFO/nosniff/Referrer/Permissions), manifest/sw/icon/OG image, /login, /app, GET status integrasi (unconfigured — sesuai, kredensial diisi user di browser), `/api/reply` live (interested, 1.2s), `/api/dns-check` stripe.com → ready, `/api/email-check` MX, `/api/site-check` crawl signalcut.tech, `/api/precheck`, `/api/batch` SSE live (signalcut.tech **consider 54–60**, 3 sinyal, 0 ungrounded, ~1.9s, `deepseek-v4p1-flash-1214-ultrafast`), `/api/verdict` live, `/api/reangle` SSE live ("Cut wasted spend on outbound").
- **UI E2E di production (21/21):** semua alur + overflow 3 viewport + 0 console error.
- **SignalCut lifecycle di production (18/18):** register → workspace → live batch signalcut.tech → Contacted → balasan Interested → triage → log sent → balasan kedua multi-turn (AI ingat Tuesday 10am + target list) → Replied → follow-up berhenti → Replies inbox → CSV → reload 4 msg.
- **Live E2E di production (17/17)** dan **feature audit di production (41/41)** (termasuk PWA service worker terdaftar di HTTPS).
- **Bug ditemukan & diperbaiki saat tes prod:** `SendViaSmtpButton` tidak menampilkan pesan error saat kirim gagal karena masih di tampilan konfirmasi ("Send now?") — error hanya dirender di tampilan normal. Fix: pesan error (`role="alert"`) tampil inline di state konfirmasi + Cancel membersihkan status. Di-deploy ulang; tes prod: kredensial SMTP browser tersimpan → Connected · this browser → send gagal ke host tak terjangkau menampilkan "connect ECONNREFUSED 127.0.0.1:1" tanpa log thread (4/4).
- `scripts/live-e2e.mjs` & `scripts/feature-audit.mjs` kini menerima `SALVO_BASE` untuk dijalankan lawan production.
- Total cek production: **122/122**.

## Pass #40 — Fully English demo video + English docs + stale copy fix

- Demo video re-recorded in English: narration voice Samantha (en_US) for intro, 8 scenes and outro; English scene titles/subtitles/captions; Remotion intro tagline "The outbound researcher for solo founders", outro chips "10 accounts/week · grounded evidence · 3-touch drafts in ~5s · reply triage with memory"; English SRT (10 cues) + English transcript.
- Fresh clean footage recorded live (117.4s, 890 frames, 0 page errors): signalcut.tech considered (3 grounded signals, 0 ungrounded), 4 domains skipped, multi-turn reply remembers "Tuesday 10am" + "target list".
- Fixed stale landing copy found while reviewing frames: FAQ "Does Salvo send emails or sync my CRM?" now explains optional in-app integrations (Settings → Integrations: SMTP/IMAP/HubSpot, browser-local credentials, approve every send); CTA + how-it-works footer updated to match. Deployed to Vercel (verified on prod HTML).
- Final deliverables refreshed: `docs/demo/salvo-demo.mp4` (2:05, 1080p, 26 MB, mean audio -19.1 dB), `salvo-demo-720p.mp4` (7 MB), poster, `salvo-demo.srt`, `salvo-demo-script.md`.
- Docs translated to English: `docs/SUBMISSION.md`, `docs/DEPLOY-VERCEL.md`, `docs/screen-record-runbook.md`. (`QA_FINDINGS.md` older passes remain an internal Indonesian QA log.)
