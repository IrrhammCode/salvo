# Deploying Salvo to Vercel

Repo: `https://github.com/IrrhammCode/salvo` · Framework: Next.js 15 (App Router) · API runtime: Node.js (SSE streaming, `maxDuration` 30–60s).

---

## 0. Prerequisites

- A Vercel account connected to GitHub `IrrhammCode/salvo`.
- `FIREWORKS_API_KEY` from https://fireworks.ai/account/api-keys (Nexus-plan key).
- (Optional) `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` for cross-instance rate limiting.

## 1. Import the repo (dashboard — easiest)

1. Open https://vercel.com/new → **Import Git Repository** → pick `IrrhammCode/salvo`.
2. Framework Preset: **Next.js** (auto-detected). Root Directory: `./`.
   - Install Command: `pnpm install` (automatic via `pnpm-lock.yaml`).
   - Build Command: `pnpm build` (default). Output: `.next`.
   - Node.js Version: **22.x** (recommended) or 20.x.
3. **Environment Variables** (Production + Preview):

| Variable | Required | Value / Type |
|---|---|---|
| `FIREWORKS_API_KEY` | yes | `fw_...` — type **Secret** |
| `FIREWORKS_MODEL` | yes | `nexus` — type **Config** |
| `NEXT_PUBLIC_SITE_URL` | yes | `https://<your-domain>` — type **Config** (the `NEXT_PUBLIC_` prefix is public by design; Vercel rejects it as Secret) |
| `UV_THREADPOOL_SIZE` | yes | `16` — type **Config** (so 10 parallel crawls don't queue on the DNS threadpool) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | optional | persistent rate limit |
| `SMTP_*` / `IMAP_*` / `HUBSPOT_ACCESS_TOKEN` | not needed | Users enter their own integration credentials in **Settings → Integrations** (stored in their browser, sent per request). Env vars are only a server-wide fallback. |
| `SALVO_HEDGE_MS` / `SALVO_ROW_TIMEOUT_MS` / `SALVO_MAX_ROW_TOKENS` / `SALVO_MAX_BATCH_TOKENS` / `SALVO_GROUNDING_MIN_OVERLAP` | optional | engine tuning |

4. Click **Deploy**. Build takes ~1–2 minutes (`pnpm install` → `next build`).

## 2. CLI alternative

```bash
npx vercel login
npx vercel link                     # pick scope + project "salvo"
npx vercel env add FIREWORKS_API_KEY production
npx vercel env add FIREWORKS_MODEL production        # nexus
npx vercel env add UV_THREADPOOL_SIZE production     # 16
npx vercel env add NEXT_PUBLIC_SITE_URL production   # https://<domain>
npx vercel --prod
```

## 2b. Push env vars automatically (CLI helper)

`scripts/setup-vercel-env.sh` reads `.env.local` and pushes the required + optional env vars to Vercel (production & preview):

```bash
npx vercel login
bash scripts/setup-vercel-env.sh https://<project>.vercel.app
npx vercel --prod
```

## 3. After deploy — smoke checks

```bash
curl https://<domain>/api/health
# → { ok: true, fireworksConfigured: true, defaultModel: "nexus", ... }

curl -X POST https://<domain>/api/dns-check -H 'Content-Type: application/json' -d '{"domain":"stripe.com"}'
# → verdict "ready"
```

Then in the browser (HTTPS is required for Web Crypto + PWA):
1. Open `/` → landing renders → **Open workspace** → `/login`.
2. Register an account → create a workspace → fill the setup form (offer + 1–5 domains) → **Research These N Live** → confirm rows `done` + drafts appear.
3. Open an account drawer → **Contacted** → paste a reply → **Triage reply** → Interested + draft.
4. Settings → Sender health → check `stripe.com` → READY TO SEND.
5. Refresh → session + workspace + thread persist (browser localStorage).

## 4. Production notes

- **SSE streaming**: `/api/batch`, `/api/row`, `/api/reangle`, `/api/stream-test` use `maxDuration = 60` and `X-Accel-Buffering: no`. Vercel Hobby caps execution at 60s — a 5–10 domain batch finishes in ~4–15s, well within limits.
- **Crawl cache** (`globalThis.__salvoCrawlCache`, 5-min TTL) and the **in-memory rate limiter** are per-instance on serverless — best-effort; use Upstash for consistent rate limiting.
- **User data is 100% in the browser** (PBKDF2 accounts, workspace, threads, reminders). No database; a different device won't have the data unless exported/imported via JSON backup in Settings.
- **HTTPS is required** for `crypto.subtle` (local auth), the PWA service worker, and the clipboard API.
- **DNS checks** (`/api/dns-check`, `/api/email-check`) use Cloudflare/Google DNS-over-HTTPS from the server — no env needed.
- **`NEXT_PUBLIC_SITE_URL`** feeds `metadataBase`/OG image — set it to the production domain (without a trailing slash) and redeploy.
- **Custom domain**: Vercel → Project → Settings → Domains → add domain → update `NEXT_PUBLIC_SITE_URL` → redeploy.
- **Logs**: `logEvent` writes structured JSON (`batch_start`, `batch_done`, `row_retry`, `reply_triaged`, `email_sent`, `crm_synced`, `dns_checked`, …) — visible in Vercel → Logs.
- **Demo video & docs** live in the repo (`docs/demo/`) — they don't affect the build; `demo-video/` is excluded from tsconfig & the Next build.

## 4b. CI (optional)

A GitHub Actions workflow example is in `docs/ci-workflow.yml.example` (typecheck + unit tests + production build on Node 22). To enable it, copy it to `.github/workflows/ci.yml` and commit/push with a token that has the `workflow` scope (or add it via the GitHub web UI → Add file).

## 5. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `/api/health` → `fireworksConfigured: false` | `FIREWORKS_API_KEY` not set for the environment being used; redeploy after adding env. |
| Batch immediately errors 403/fallback | Key isn't Nexus-plan → make sure `FIREWORKS_MODEL=nexus`; check the `batch_done` log. |
| All crawls slow/timeout | Make sure `UV_THREADPOOL_SIZE=16` is set in Production env. |
| Auth fails on preview | Access via **https** (not http), and make sure the browser doesn't block storage (strict private mode). |
| 429 rate limit during a demo | Raise/tune Upstash or wait 1 minute (per-route per-IP limit). |
| Build fails on Vercel | Check Node version 20/22; ensure install uses `pnpm install` (lockfile v9). |
