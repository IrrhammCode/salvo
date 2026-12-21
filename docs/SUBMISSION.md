# Salvo — Submission Pack

**Fireworks Ultra-fast Buildathon · Startup Track · Dec 2026** · **Live:** https://salvo-snowy.vercel.app · **Repo:** https://github.com/IrrhammCode/salvo

> Outbound researcher untuk solo founder: menilai 10 akun per minggu langsung dari website live mereka, dengan bukti grounded, lalu menulis email 3-touch dalam ~5 detik. Lalu menangani balasannya — dengan memori percakapan.

---

## 1. Masalah

Solo founder tahu harus outbound, tapi:
- riset manual per prospek makan 15–30 menit dan hasilnya sering generik;
- AI email writer mengarang fakta ("congrats on Series B" padahal belum) sehingga kredibilitas hancur;
- 70% orang berhenti setelah 1 email, padahal 42% balasan datang dari follow-up;
- balasan masuk tidak ditangani dengan benar (unsubscribe tidak di-suppress, out-of-office menghentikan sequence, "nanti saja" hilang tanpa pengingat);
- tools enterprise (Clay/Instantly/lemlist/Smartlead) mahal dan berat untuk satu orang.

## 2. Solusi

Salvo adalah **local-first outbound researcher + reply desk** untuk satu founder:

| Area | Fitur |
|---|---|
| **Riset & penilaian** | Crawl live (hedged apex/www race, subpage pricing/careers/services, JSON-LD/OG, charset, cache 5 menit, SSRF guard), 3–5 sinyal verbatim, skor explainable `Segment Fit /30 + Budget Signal /25 + Timing Signal /25 + Contact Access /20` dihitung deterministik di kode, verdict `contact / consider / skip` + alasan. |
| **Drafting** | 3-touch email (Day 0 / Day 3 / Day 7) + LinkedIn DM + **alt subject A/B**, sitasi `[[sig:N]]` yang bisa diklik ke sumber, **grounding verification** (kutipan tak ditemukan di teks crawl → dibuang), anti prompt-injection, **Send-Readiness Audit** (brevity, cliché, hype, link, subject lint 36–50 char, opt-out footer), compliance CAN-SPAM. |
| **Engine** | Fireworks Nexus (`deepseek-v4p1-flash-1214-ultrafast`), SSE streaming, hedge 2s, retry 429/5xx, timeout per-row, token budget, retry sekali untuk output kosong/unparseable, verdict anti-halusinasi domain. |
| **Conversation loop** | Thread lokal per akun: Email 1 (saat **Contacted**), Day 3/7/break-up (saat **Mark sent**), balasan terkirim, balasan prospek + **AI triage** (Interested / Not now / Not interested / Unsubscribe / Out of office / Referral / Unclear) + ringkasan + next step + draft editable. **Memori multi-turn**: model membaca 8 pesan terakhir; keputusan status/suppress deterministik (unsubscribe & OOO selalu menang). Override manual kelas. Reconnect reminders untuk "not now". |
| **Cockpit harian** | Today inbox (Replies awaiting your answer, reconnect reminders, follow-up queue, re-check contacted sites), Batches (Angle × outcome, Reply outcomes: median first reply, touch pemenang, distribusi triage). |
| **Kualitas & deliverability** | Sender health (MX/SPF/DKIM/DMARC via DNS-over-HTTPS) + sending pace 7-hari, contact quality (Named/Free-mail/Shared inbox/Invalid) + Check MX, subject lint, Quality Lab (golden evals + trace log), Engine scorecard CLI. |
| **Integrasi (opsional, diatur di Settings → Integrations)** | **SMTP** kirim Email 1 & reply langsung dari mailbox sendiri, **IMAP** sync balasan masuk ke thread + auto-triage, **HubSpot** push kontak + outcome. Kredensial tersimpan di browser & dikirim per-request (env server tetap jadi fallback). Tanpa integrasi tetap jalan penuh (copy/export + log manual). |
| **Data** | Akun lokal PBKDF2, workspace tunggal, backup/restore JSON, export CSV/Markdown/ICS, webhook, suppression, right-to-erasure, retention purge, PWA. |

## 3. Demo video

| File | Isi |
|---|---|
| `docs/demo/salvo-demo.mp4` | **Final edit (2:21, 1920×1080, 26 MB)** — Remotion: intro animasi, footage live + chapter pills + lower-third captions + progress bar, voice-over Indonesia per scene, background music sintetis, outro. |
| `docs/demo/salvo-demo-720p.mp4` | Versi ringan (7 MB) untuk upload cepat. |
| `docs/demo/salvo-demo-simple.mp4` | Versi polos tanpa intro/outro/musik (135 detik). |
| `docs/demo/salvo-demo-poster.jpg` | Thumbnail. |
| `docs/demo/salvo-demo.srt` | Subtitle (Indonesia). |
| `docs/demo/salvo-demo-script.md` | Transkrip + timestamp + catatan edit. |
| `demo-video/` | Project Remotion (`pnpm studio` untuk edit ulang). |
| `scripts/demo-record.mjs` | Perekam otomatis (Chrome headless + CDP). |

Alur video: Landing → Register (akun lokal + workspace "SignalCut Outbound") → Sign out & Sign in → Run live **signalcut.tech** + 4 domain → Hasil (SignalCut consider, 4 skip) → Drawer (skor, bukti, audit) → Contacted → balasan Interested → draft editable → balasan kedua multi-turn (AI ingat "Tuesday 10am" + "target list") → Replied → Today inbox → Reply outcomes → Sender health DNS → Integrations → Quality lab.

## 4. Jalankan lokal

```bash
pnpm install
cp .env.example .env.local   # isi FIREWORKS_API_KEY (wajib); SMTP/IMAP/HUBSPOT opsional
pnpm build && pnpm start     # http://localhost:3000
```

Detail arsitektur: `docs/architecture.md` · desain: `docs/taste-and-design.md` · runbook rekam: `docs/screen-record-runbook.md`.

## 5. Bukti verifikasi (semua dijalankan pada branch final)

| Suite | Cakupan | Hasil |
|---|---|---|
| `pnpm typecheck && pnpm build` | TypeScript + Next production build | bersih |
| `pnpm test` | Unit/regression (engine, grounding, prompts, auth, workspace, threads, reply triage, reminders, integrations: mock SMTP, mock HubSpot, IMAP parser, crawler helpers) | **96/96** |
| `pnpm test:e2e` (`tests/e2e-ui.mjs`) | Headless Chromium: landing, auth, canvas, drawer, conversation loop, OOO, reminders, override, pacing, analytics, overflow 3 viewport, 0 console error | **21/21** |
| `node scripts/live-e2e.mjs` | Fireworks live 4 domain: batch, verdict, re-angle, recovery, CSV, auth reload | **17/17** |
| `node scripts/signalcut-e2e.mjs` | Live lifecycle penuh di `signalcut.tech` (register → research → send → reply → triage → multi-turn → outcome → reload) | **18/18** |
| `node scripts/feature-audit.mjs` | Audit fitur live (settings, export/backup, PWA, quality lab, dll) | **41/41** |
| `node scripts/integrations-e2e.mjs` | Mock SMTP + mock HubSpot + isolated Next server + browser: kirim Email 1 & reply, push CRM, IMAP unconfigured, site-check | **14/14** |
| `node scripts/engine-scorecard.mjs` | Kualitas output live: grounding, honesty, subject lint, skip leaks | **CLEAN** (run final: signalcut.tech contact, 73 kata, deep(2), 7/7 honesty) |
| Taste gate (`AGENTS.md`) | Anti AI-slop grep | **PASS** |

## 6. Batasan jujur

- **Salvo tidak mengirim email kecuali kamu menghubungkan SMTP sendiri** (Settings → Integrations, tersimpan di browser — atau env server). Hal yang sama untuk IMAP (sync balasan) dan HubSpot. Default: local-first, salin draft, log ke thread.
- **IMAP sync** diuji untuk parsing/matching/dedupe + perilaku route; koneksi ke mailbox IMAP asli butuh kredensialmu.
- **Lead database & enrichment berbayar** (Clay/Apollo) sengaja tidak disertakan; Salvo meng-enrich dari website prospek (email/telepon/sosial/teks).
- **Akun & data lokal di browser** — belum ada sync server/multi-device (butuh backend + auth server).
- **Konsistensi model**: skor/verdict bisa bergeser beberapa poin antar run (contoh signalcut.tech 48–60, consider).

## 7. Highlight keputusan teknis

- Skor & verdict dihitung di TypeScript, bukan dipercaya dari model; missing-signal caps dipaksa di kode; contact butuh skor ≥70 + ≥1 sinyal grounded.
- Grounding: quote dicek fuzzy token overlap ≥0.8 (bisa diatur `SALVO_GROUNDING_MIN_OVERLAP`) terhadap teks crawl; yang gagal dibuang.
- Reply triage: kelas & status/suppress deterministik; aturan unsubscribe/OOO high-confidence menang atas model; model hanya memperhalus ringkasan & draft.
- Crawler hedged apex/www + cache globalThis + budget 3s per domain → batch 5 domain ±4–6 detik.
- Semua state user di `localStorage` dengan sanitizer + right-to-erasure + backup/restore; tidak ada data yang dikirim ke luar selain Fireworks (LLM) dan DoH (DNS check).
