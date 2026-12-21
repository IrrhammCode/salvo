# Salvo — Screen Record Runbook

How the demo video is produced end-to-end. Every number shown comes from a real live run — no mock data.

> **Already recorded (English):**
> - [`docs/demo/salvo-demo.mp4`](./demo/salvo-demo.mp4) — **final edit (2:05, 1920×1080, 26 MB)**: animated intro card, clean screen footage (chapter pill + watermark + lower-third caption + progress bar), English voice-over per scene, synthesized royalty-free background music, "Judgment over volume" outro.
> - [`docs/demo/salvo-demo-720p.mp4`](./demo/salvo-demo-720p.mp4) — lightweight copy (7 MB).
> - [`docs/demo/salvo-demo-simple.mp4`](./demo/salvo-demo-simple.mp4) — plain version (no intro/outro/music).
> - Subtitles: [`salvo-demo.srt`](./demo/salvo-demo.srt) · poster: [`salvo-demo-poster.jpg`](./demo/salvo-demo-poster.jpg) · transcript: [`salvo-demo-script.md`](./demo/salvo-demo-script.md).
>
> **Re-record pipeline:**
> 1. `node scripts/gen-bg-music.mjs 152` → `demo-video/public/music.wav`
> 2. `SALVO_DEMO_CLEAN=1 node scripts/demo-record.mjs` → `docs/demo/raw/footage.mp4` + `scenes.json` + `demo-video/public/vo/*.wav` (English VO, macOS `say` voice **Samantha**; override with `SALVO_DEMO_VOICE` / `SALVO_DEMO_RATE`)
> 3. `cp docs/demo/raw/footage.mp4 demo-video/public/footage.mp4 && cp docs/demo/raw/scenes.json demo-video/src/scenes.json`
> 4. `cd demo-video && pnpm exec remotion render src/index.ts SalvoDemo out/salvo-demo-edit.mp4 --codec h264 --crf 18 --browser-executable="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`
> 5. `cp out/salvo-demo-edit.mp4 ../docs/demo/salvo-demo.mp4`
> 6. `node scripts/gen-demo-srt.mjs` (English subtitles)
>
> Remotion composition: `demo-video/src/SalvoDemo.tsx` (edit in Remotion Studio: `pnpm studio`).

---

## 0. Pre-flight

- [ ] Server running with the latest build: `pnpm build && pnpm start` (`http://localhost:3000/api/health` → `fireworksConfigured: true`).
- [ ] Headless Chrome available at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` (or set `CHROME_PATH`).
- [ ] `ffmpeg` / `ffprobe` + macOS `say` (voice **Samantha**, en_US) installed.
- [ ] Nothing else hammering the Fireworks key during recording (keeps latency stable).

## 1. Paste-ready inputs used by the recorder

**Offer**
```
I help early-stage AI SaaS products land their first 100 paying customers with done-for-you outbound: researched ICP, personalized cold email, and follow-up sequences.
```
**Target buyer:** `Founder`

**Domains (5)**
```
signalcut.tech
stripe.com
applewoodfixit.com
cooperclimatecontrol.com
roto-rooter.com
```
Typical live outcome: `signalcut.tech` → **consider** (score ~48–60, 3 grounded signals, draft), the rest → **skip** with reasons; 5/5 done, 0 blocked, 0 ungrounded, ~4–6s.

**Prospect replies**
```
Interested — how much would this cost for a product like ours, and can you share a few brands you'd target?
```
```
Tuesday 10am works. Send over the target list before then and we'll talk.
```

## 2. Storyboard (8 scenes, ~2:05 + intro/outro)

| Time | Scene | What happens |
|---|---|---|
| 0:00–0:03 | Intro | Animated brand card — Salvo mark, wordmark, tagline "The outbound researcher for solo founders", feature chips. VO intro. |
| 0:03–0:19 | 1 · Landing | Scroll hero → workspace → FAQ (opened) → CTA. |
| 0:19–0:30 | 2 · Register | Create account → recovery code → create workspace "SignalCut Outbound" → setup form opens. |
| 0:30–0:37 | 3 · Login | Sign out → sign in → workspace restored → setup form. |
| 0:37–0:50 | 4 · Live run | Fill offer/persona/5 domains → Research These 5 Live → node graph builds (INPUT → CRAWL → JUDGE → OUTREACH → WEEK). |
| 0:50–1:07 | 5 · Results | Drawer SignalCut: CONSIDER, score breakdown, 3-Touch Outreach (subject lint), Evidence Chain, Send-Readiness Audit 7/7, contact hints. |
| 1:07–1:31 | 6 · Send → reply → AI thinks with history | Contacted → Email 1 in thread → Interested reply → triage + editable draft → Log reply as sent → second reply → triage remembers "Tuesday 10am" + "target list" → Apply Replied. |
| 1:31–1:45 | 7 · Today & Reply outcomes | Today inbox (Replies awaiting your answer, follow-up queue), Reply outcomes card in Batches. |
| 1:45–2:02 | 8 · Settings | Sender health DNS `stripe.com` → READY TO SEND, sending pace, Integrations card, Quality lab. |
| 2:02–2:05 | Outro | "Judgment over volume." + feature chips + credit line. |

## 3. Fallbacks & tips

- **A domain gets blocked** (Cloudflare/timeout): the recorder runs a warm-up batch first so crawls hit the 5-minute cache. If a row still blocks, the blocked-row recovery panel (Retry Live Crawl / Judge & Draft From Note) is the fallback.
- **Model slow (>10s)**: press Re-run; Nexus usually routes back to `deepseek-…ultrafast`.
- **Voice**: `SALVO_DEMO_VOICE=Samantha` (default). Other en_US voices: check `say -v '?'`.
- **Reset for a manual take**: Settings → Clear all local data, or use a fresh Incognito window.
- **Do not show**: terminal tabs, real emails/accounts, API keys, devtools.
