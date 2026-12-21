# Deploy Salvo ke Vercel

Repo: `https://github.com/IrrhammCode/salvo` · Framework: Next.js 15 (App Router) · Runtime API: Node.js (SSE streaming, `maxDuration` 30–60s).

---

## 0. Prasyarat

- Akun Vercel (gratis/Hobby cukup) yang terhubung ke GitHub `IrrhammCode/salvo`.
- `FIREWORKS_API_KEY` dari https://fireworks.ai/account/api-keys (Nexus-plan key).
- (Opsional) `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` untuk rate limit lintas-instance.
- (Opsional) `SMTP_*`, `IMAP_*`, `HUBSPOT_ACCESS_TOKEN` untuk integrasi.

## 1. Import repo (dashboard — paling gampang)

1. Buka https://vercel.com/new → **Import Git Repository** → pilih `IrrhammCode/salvo`.
2. Framework Preset: **Next.js** (terdeteksi otomatis). Root Directory: `./`.
   - Install Command: `pnpm install` (otomatis karena ada `pnpm-lock.yaml`).
   - Build Command: `pnpm build` (default). Output: `.next`.
   - Node.js Version: **22.x** (disarankan) atau 20.x.
3. **Environment Variables** (Production + Preview):

| Variable | Wajib | Nilai |
|---|---|---|
| `FIREWORKS_API_KEY` | ✅ | `fw_...` |
| `FIREWORKS_MODEL` | ✅ | `nexus` |
| `NEXT_PUBLIC_SITE_URL` | ✅ | `https://<project>.vercel.app` atau domain sendiri |
| `UV_THREADPOOL_SIZE` | ✅ | `16` (biar 10 crawl paralel tidak antre di threadpool DNS) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | opsional | rate limit persisten |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` / `SMTP_FROM_NAME` | opsional | kirim email dari mailbox sendiri |
| `IMAP_HOST` / `IMAP_PORT` / `IMAP_USER` / `IMAP_PASS` / `IMAP_MAILBOX` | opsional | sync balasan masuk |
| `HUBSPOT_ACCESS_TOKEN` | opsional | push kontak ke HubSpot |
| `SALVO_HEDGE_MS` / `SALVO_ROW_TIMEOUT_MS` / `SALVO_MAX_ROW_TOKENS` / `SALVO_MAX_BATCH_TOKENS` / `SALVO_GROUNDING_MIN_OVERLAP` | opsional | tuning engine |

4. Klik **Deploy**. Build ±1–2 menit (`pnpm install` → `next build`).

## 2. Alternatif via CLI

```bash
npx vercel login
npx vercel link                     # pilih scope + project "salvo"
npx vercel env add FIREWORKS_API_KEY production
npx vercel env add FIREWORKS_MODEL production        # nexus
npx vercel env add UV_THREADPOOL_SIZE production     # 16
npx vercel env add NEXT_PUBLIC_SITE_URL production   # https://<domain>
npx vercel --prod
```

## 2b. Bantu set env otomatis (CLI helper)

`scripts/setup-vercel-env.sh` membaca `.env.local` dan mendorong env wajib + opsional ke Vercel (production & preview):

```bash
npx vercel login
bash scripts/setup-vercel-env.sh https://<project>.vercel.app
npx vercel --prod
```

## 3. Setelah deploy — smoke checks

```bash
curl https://<domain>/api/health
# → { ok: true, fireworksConfigured: true, defaultModel: "nexus", ... }

curl -X POST https://<domain>/api/dns-check -H 'Content-Type: application/json' -d '{"domain":"stripe.com"}'
# → verdict "ready"
```

Lalu di browser (HTTPS wajib untuk Web Crypto + PWA):
1. Buka `/` → landing tampil, **Open workspace** → `/login`.
2. Register akun → buat workspace → isi setup (offer + 1–5 domain) → **Research These N Live** → pastikan row `done` + draft muncul.
3. Buka drawer akun → **Contacted** → tempel balasan → **Triage reply** → hasil Interested + draft.
4. Settings → Sender health → cek `stripe.com` → READY TO SEND.
5. Refresh halaman → sesi + workspace + thread tetap ada (localStorage browser).

## 4. Catatan produksi

- **Streaming SSE**: route `/api/batch`, `/api/row`, `/api/reangle`, `/api/stream-test` memakai `maxDuration = 60` dan `X-Accel-Buffering: no`. Di Vercel Hobby batas eksekusi 60s — batch 5–10 domain selesai ~4–15s, aman.
- **Cache crawl** (`globalThis.__salvoCrawlCache`, TTL 5 menit) & **rate limiter in-memory** bersifat per-instance di serverless — best-effort; pakai Upstash untuk rate limit yang konsisten.
- **Data user 100% di browser** (akun PBKDF2, workspace, threads, reminders). Tidak ada database; ganti device = data tidak ikut (kecuali export/import JSON backup di Settings).
- **HTTPS wajib** untuk `crypto.subtle` (auth lokal), service worker PWA, dan clipboard API.
- **DNS check** (`/api/dns-check`, `/api/email-check`) memakai Cloudflare/Google DNS-over-HTTPS dari server — tidak butuh env.
- **`NEXT_PUBLIC_SITE_URL`** dipakai `metadataBase`/OG image — set ke domain produksi setelah custom domain ditambahkan.
- **Custom domain**: Vercel → Project → Settings → Domains → tambah domain → update `NEXT_PUBLIC_SITE_URL` → redeploy.
- **Logs**: `logEvent` menulis JSON terstruktur (`batch_start`, `batch_done`, `row_retry`, `reply_triaged`, `email_sent`, `crm_synced`, `dns_checked`, …) — terlihat di Vercel → Logs.
- **Demo video & docs** ikut di repo (`docs/demo/`) — tidak memengaruhi build; `demo-video/` dikecual dari tsconfig & build Next.

## 4b. CI (opsional)

Contoh GitHub Actions workflow ada di `docs/ci-workflow.yml.example` (typecheck + unit test + production build di Node 22). Untuk mengaktifkannya, copy ke `.github/workflows/ci.yml` lalu commit & push dengan token yang punya scope `workflow` (atau tambahkan lewat GitHub web UI → Add file).

## 5. Troubleshooting

| Gejala | Penyebab / solusi |
|---|---|
| `/api/health` → `fireworksConfigured: false` | env `FIREWORKS_API_KEY` belum di-set untuk environment yang dipakai; redeploy setelah menambah env. |
| Batch langsung error 403/fallback | key bukan Nexus-plan → pastikan `FIREWORKS_MODEL=nexus`; cek log `batch_done`. |
| Semua crawl lambat/timeout | pastikan `UV_THREADPOOL_SIZE=16` di env Production. |
| Auth gagal di preview | pastikan akses via **https** (bukan http), dan browser tidak memblokir storage (mode privat ketat). |
| Rate limit 429 saat demo | naikkan/atur Upstash atau tunggu 1 menit (limit per route per IP). |
| Build gagal di Vercel | cek Node version 20/22; pastikan install pakai `pnpm install` (lockfile v9). |
