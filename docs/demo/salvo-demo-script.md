# Salvo — Demo recording script

Recorded automatically with `scripts/demo-record.mjs` · 2026-12-21T02:28:44.962Z · 135.1s · 1920×1080.

| Time | Scene | Narration (ID) |
|---|---|---|
| 0.0s–19.9s | 1 · Landing — judgment over volume | Ini Salvo, outbound researcher untuk solo founder. Salvo menilai sepuluh akun per minggu langsung dari website mereka yang masih hidup, dengan bukti yang bisa dicek, lalu menulis email tiga sentuhan dalam lima detik. Tanpa data palsu, tanpa metrik karangan. |
| 19.9s–32.7s | 2 · Register — akun lokal di browser | Mulai dengan membuat akun lokal di browser. Password di-hash dengan PBKDF2, dan semua data tersimpan di perangkat ini. Tanpa server, tanpa database. |
| 32.7s–41.2s | 3 · Login — sesi & workspace dipulihkan | Sekarang keluar, lalu masuk lagi. Sesi dan seluruh workspace dipulihkan dari penyimpanan lokal. |
| 41.2s–53.8s | 4 · Run live — signalcut.tech + 4 domain lain | Isi offer, target buyer, dan domain prospek, termasuk signalcut.tech. Salvo crawl setiap situs secara live, menilai kecocokan, dan menulis draft. |
| 53.8s–74.9s | 5 · Hasil — SignalCut dinilai, sisanya di-skip dengan alasan | SignalCut dinilai consider dengan tiga sinyal grounded, sementara situs besar dan yang tidak cocok di-skip dengan alasan yang jelas. Buka akunnya: skor bisa dijelaskan, kutipan bukti terverifikasi dari halaman asli, subject lolos lint, dan audit kesiapan kirim. |
| 74.9s–99.7s | 6 · Kirim → balasan → AI berpikir dengan riwayat | Tandai contacted, email pertama masuk riwayat. Balasan prospek di triage sebagai interested, dengan draft jawaban yang jujur soal harga. Log balasan terkirim, lalu balasan kedua. Dan AI ingat janji sebelumnya: undangan jam sepuluh, dan target list dikirim Senin. |
| 99.7s–115.2s | 7 · Today inbox & Reply outcomes | Halaman Today jadi cockpit harian: balasan yang menunggu jawaban, follow-up, dan pengingat. Di Batches, hasil balasan direkap: kelas triage, dan sentuhan mana yang memicu balasan pertama. |
| 115.2s–135.0s | 8 · Settings — sender health & integrasi opsional | Settings mengecek kesehatan domain pengirim: SPF, DKIM, DMARC, plus pace pengiriman harian. Integrasi SMTP, IMAP, dan HubSpot opsional. Semua lokal, dan bisa di-backup. Salvo: judgment over volume. |

---

## Remotion edit (final `salvo-demo.mp4`)

- **Intro (0:00–0:03.4):** brand card animasi — mark Salvo, wordmark, tagline, chip fitur — VO intro "Salvo. Outbound researcher untuk solo founder."
- **Footage (0:03.4–2:17):** screen recording bersih (tanpa caption bawaan) + overlay Remotion: chapter pill kiri-atas (scene x/8), watermark kanan-atas, lower-third caption card (judul + subjudul + badge nomor), progress bar bawah dengan tick scene, slow push-in.
- **Voice-over:** file `demo-video/public/vo/<scene>.wav` (macOS `say` Damayanti, Indonesia), di-align ke timestamp scene dari `scenes.json`.
- **Background music:** `demo-video/public/music.wav` — disintesis prosedural (pad Am9–Fmaj7–Cmaj7–G6, bass lembut, arpeggio pluck, pulse pelan), fade in/out, volume 0.42 di bawah VO.
- **Outro (2:17–2:21):** "Judgment over volume." + chip fitur + kredit local-first/SMTP/IMAP/HubSpot/Fireworks — VO outro "Salvo. Judgment over volume. Coba sekarang."
