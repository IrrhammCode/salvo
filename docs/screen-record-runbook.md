# Salvo — Screen Record Runbook

Panduan rekam demo Salvo (3–4 menit) supaya sekali jalan, tanpa malu-maluin: semua angka yang muncul berasal dari run live, tidak ada data mock.

> **Sudah direkam otomatis & diedit dengan Remotion:**
> - [`docs/demo/salvo-demo.mp4`](./demo/salvo-demo.mp4) — **final edit (141 detik, 1920×1080, 27 MB)**: intro brand card animasi, footage screen-record (chapter pill + watermark + lower-third caption + progress bar), voice-over bahasa Indonesia per scene, background music sintetis (royalty-free, di-generate), outro "Judgment over volume".
> - [`docs/demo/salvo-demo-simple.mp4`](./demo/salvo-demo-simple.mp4) — versi polos tanpa intro/outro/musik (135 detik, 10 MB).
> - Transkrip & timestamp: [`docs/demo/salvo-demo-script.md`](./demo/salvo-demo-script.md).
>
> **Pipeline rekam ulang:**
> 1. `node scripts/gen-bg-music.mjs 152` → `demo-video/public/music.wav`
> 2. `SALVO_DEMO_CLEAN=1 node scripts/demo-record.mjs` → `docs/demo/raw/footage.mp4` + `scenes.json` + `demo-video/public/vo/*.wav`
> 3. `cp docs/demo/raw/footage.mp4 demo-video/public/footage.mp4 && cp docs/demo/raw/scenes.json demo-video/src/scenes.json`
> 4. `cd demo-video && pnpm exec remotion render src/index.ts SalvoDemo out/salvo-demo-edit.mp4 --codec h264 --crf 18 --browser-executable="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`
> 5. `cp out/salvo-demo-edit.mp4 ../docs/demo/salvo-demo.mp4`
>
> Komposisi Remotion ada di `demo-video/src/SalvoDemo.tsx` (bisa diubah di Remotion Studio: `pnpm studio`).

---

## 0. Pre-flight (5 menit sebelum rekam)

- [ ] Server jalan dengan build terbaru: `pnpm build && pnpm start` (cek `http://localhost:3000/api/health` → `fireworksConfigured: true`).
- [ ] **Browser bersih**: pakai Chrome profile baru / jendela Incognito baru (data Salvo ada di `localStorage` browser — profile bersih = mulai dari nol, tanpa sisa tes).
- [ ] Zoom browser **100%**, layar **1920×1080** (atau 1440×900), sembunyikan bookmarks bar (`⌘⇧B`), tutup tab lain.
- [ ] Matikan notifikasi sistem (Focus mode) — Salvo bisa minta izin notifikasi browser; tolak saja atau abaikan.
- [ ] Rekaman: QuickTime Player (File → New Screen Recording) atau OBS; aktifkan **Show Mouse Clicks** (QuickTime) / cursor highlight. Mikrofon dites 5 detik.
- [ ] (Opsional) Pre-warm crawl cache: jalankan batch demo sekali lewat UI, lalu Settings → **Clear all local data** dan daftar ulang — batch kedua dalam 5 menit akan memakai cache crawl (lebih cepat & anti-blocked). Kalau mau terlihat "live crawl", skip langkah ini.
- [ ] (Opsional, kalau mau pamer fitur Integrations) isi `SMTP_*` di `.env.local` lalu restart. Tanpa itu, kartu Integrations tetap tampil "Not configured" dengan nama env — itu jujur dan tetap bagus.

---

## 1. Teks siap-tempel (copy dari sini)

**Offer (Founder)**
```
I help early-stage AI SaaS products land their first 100 paying customers with done-for-you outbound: researched ICP, personalized cold email, and follow-up sequences.
```
**Target buyer**
```
Founder
```
**Domains (5)**
```
signalcut.tech
stripe.com
applewoodfixit.com
cooperclimatecontrol.com
roto-rooter.com
```
Hasil live yang sudah diverifikasi (bisa sedikit bervariasi per run):
- `signalcut.tech` → **consider** (skor 48–60, 3 sinyal grounded, draft siap kirim)
- `stripe.com`, `applewoodfixit.com`, `cooperclimatecontrol.com`, `roto-rooter.com` → **skip** dengan alasan masing-masing
- 5/5 done, 0 blocked, 0 ungrounded, ±6 detik

**Balasan prospek 1 (interested)**
```
Interested — how much would this cost for a product like ours, and can you share a few brands you'd target?
```
**Balasan prospek 2 (multi-turn — AI harus ingat riwayat)**
```
Tuesday 10am works. Send over the target list before then and we'll talk.
```
**Balasan prospek 3 (out-of-office — tidak menghentikan sequence)**
```
I am out of the office until Monday with limited access to email.
```
**Balasan prospek 4 (referral)**
```
I'm not the right person for this — please reach out to Dana in marketing.
```
**Balasan prospek 5 (unsubscribe — auto Lost + suppress)**
```
Please unsubscribe me from your list.
```
**Balasan prospek 6 (not now — munculkan tombol Remind me)**
```
Not right now — circle back next quarter.
```
**Sender health — domain untuk dicek DNS**
```
stripe.com
```
(→ READY TO SEND, 4/4 lolos) atau `signalcut.tech` (→ NEEDS WORK: DKIM selector + DMARC p=none).

---

## 2. Storyboard (≈ 3:45)

### Scene 1 — Landing (0:00–0:25)
1. Buka `http://localhost:3000`.
2. Scroll pelan melewati hero → Before/After → "Who it's for" → FAQ → CTA.
3. **Narasi:** "Salvo is an outbound researcher for solo founders. It judges 10 accounts a week against their live websites with grounded evidence, then drafts 3-touch emails in about 5 seconds. No fake metrics, no mock data — every number comes from a real run."

### Scene 2 — Daftar & buat workspace (0:25–0:50)
1. Klik **Open workspace** → halaman `/login`.
2. Tab **Create account** → isi nama, email apa saja (mis. `demo@salvo.local`), password `password123` → **Create account & continue**.
3. Panel recovery code muncul → klik **I've saved it — open workspace**.
4. Dialog **Create workspace** → nama `SignalCut Outbound` → **Create workspace**.
5. Setup form terbuka otomatis.

### Scene 3 — Setup & run live (0:50–1:35)
1. Tempel **Offer**, **Target buyer**, **Domains (5)** di atas.
2. Klik **Check reachability** (opsional, tunjukkan redirect 308 signalcut.tech → www terdeteksi).
3. Klik **Research These 5 Live** → tunggu ±6 detik.
4. Sorot saat node graf terbangkit: INPUT → CRAWL → JUDGE → OUTREACH → SCHEDULE; chip filter; HUD (Elapsed, Tokens, Judged, model `deepseek-…ultrafast`).
5. **Narasi:** "It crawls each site live, extracts grounded signals, scores fit deterministically in code, and drafts. SignalCut comes out as a consider; the big or mismatched sites are skipped with a concrete reason."

### Scene 4 — Drawer akun: bukti → draft → audit (1:35–2:10)
1. Klik node **SignalCut** → drawer terbuka.
2. Sorot: **Score breakdown** (80 = 28+18+16+18), **3-TOUCH OUTREACH** (subject + lint hijau "fits mobile"), **Evidence chain** (kutipan ter-highlight → klik untuk lihat sumber), **Alt subject** dengan tombol *Use as subject*, **Send-Readiness Audit** (semua cek hijau), **Contact hints** (label kualitas: Named mailbox / Shared inbox / Free-mail + tombol *Check MX*).
3. **Narasi:** "Every quote is verified against the crawled text — ungrounded quotes get dropped. The audit checks brevity, clichés, subject deliverability, and opt-out compliance."

### Scene 5 — Kirim → balasan → AI berpikir dengan riwayat (2:10–3:00) ⭐ scene utama
1. Di drawer, klik **Contacted** di status chain → panel **Conversation · reply triage** mencatat **Email 1** masuk thread (marker `[[sig:N]]` di-strip).
2. Tempel **Balasan prospek 1** → **Triage reply** → muncul badge **INTERESTED**, ringkasan, next step, dan **Your reply (editable)** berisi draft jawaban.
3. Sorot draft (jujur soal harga: "Pricing depends on scope… Tuesday 10am or Thursday 2pm?") → klik **Log reply as sent** (atau **Send reply via SMTP** kalau SMTP aktif) → pesan "Your reply" masuk thread.
4. Tempel **Balasan prospek 2** → **Triage reply** → ringkasan "confirmed Tuesday 10am and asked for the target list…" dan draft "Tuesday 10am it is — invite is on its way. I'll send the target list by Monday…" — **ini bukti AI memakai riwayat percakapan**.
5. Klik **Apply: mark Replied** → status berubah.
6. (Opsional cepat) Tempel **Balasan 3 (OOO)** → badge **OUT OF OFFICE** → tombol Apply jadi "mark Contacted" (sequence tidak berhenti). Atau **Balasan 5 (unsubscribe)** → Apply "mark Lost + suppress".
7. **Narasi:** "The triage model reads the whole thread as context, so the second reply remembers the call it proposed and the list it promised. Status and suppression decisions are deterministic — the model can't override an unsubscribe or an auto-reply. And I can always correct the class manually."

### Scene 6 — Today inbox (3:00–3:20)
1. Tekan `Esc` tutup drawer → toggle **Sections** → scroll ke **Today**.
2. Sorot: **Today · N waiting**, **Replies awaiting your answer** (kartu SignalCut dengan badge Interested + tombol *Open conversation*), **Follow-up queue** ("No follow-ups due right now" untuk akun replied), tombol **Re-check contacted sites** (opsional klik → tunjukkan status), dan **Reconnect reminders** kalau tadi pakai balasan "not now" + Remind me.
3. **Narasi:** "Today is the cockpit: replies waiting for an answer, reconnect reminders, and follow-ups — all computed from local threads and outcome marks."

### Scene 7 — Batches & Settings (3:20–3:45)
1. Scroll ke **Batches**: **Angle × outcome** + **Reply outcomes** (threads, got a reply, median first reply, first reply earned by Email 1/Day 3, distribusi triage: Interested 2, dll.).
2. **Settings**:
   - **Sender health**: isi `stripe.com` → **Check DNS** → READY TO SEND (MX/SPF/DKIM/DMARC) + **Sending pace** bar chart (Sent today N).
   - **Integrations**: SMTP / IMAP / HubSpot status (Connected / Not configured + nama env).
   - **Draft compliance**: booking link + unsubscribe link + footer.
   - **Quality lab**: golden checks 5/5.
3. Tutup dengan **Export CSV** (dari Results) atau reload halaman untuk tunjukkan thread & batch tersimpan di browser.
4. **Narasi:** "Everything is local-first, backed up in JSON, and optional integrations plug in when you add your own credentials. Salvo is judgment over volume — the right few accounts, grounded, honest, and followed up."

---

## 3. Versi pendek 60–90 detik (kalau ada batas waktu)

Landing hero (10s) → setup + Research These 5 Live (15s) → node graf + drawer SignalCut: evidence + draft (15s) → Contacted → tempel balasan 1 → triage Interested → tempel balasan 2 → bukti memori riwayat + Apply Replied (30s) → Today inbox + Settings Sender health READY (15s) → tagline (5s).

---

## 4. Jebakan & fallback saat rekam

- **Satu domain blocked (Cloudflare/timeout):** jangan panik — itu fitur. Klik node yang blocked → panel recovery → **Retry Live Crawl** (atau tempel 1 baris catatan → **Judge & Draft From Note**). Kalau mau mulus, pre-warm cache dulu (bagian 0).
- **Skor signalcut.tech bisa 48–60 (consider):** itu normal (varians model). Narasi aman: "consider — worth a targeted note". Kalau ingin `contact`, ganti offer ke kasus HVAC lokal (cooperclimatecontrol.com → contact 78–82) — tapi demo utama pakai SignalCut.
- **Model terlalu lama (>10s):** tekan Re-run di toolbar; model Nexus biasanya kembali ke `deepseek-…ultrafast`.
- **Clipboard tidak jalan di browser otomatis:** pastikan rekam di Chrome normal (bukan headless), halaman `http://localhost` dianggap secure context.
- **Jangan tampilkan:** tab terminal, email/akun asli, kunci API, devtools.
- **Reset cepat untuk take ulang:** Settings → **Clear all local data** (centang konfirmasi) lalu Sign out, atau pakai jendela Incognito baru.

---

## 5. Setelah rekam

- Simpan file di `docs/screenshots/` atau folder submission; jangan commit rekaman besar ke git.
- Kalau perlu upload: judul "Salvo — outbound researcher for solo founders (Fireworks Ultra-fast Buildathon)".
