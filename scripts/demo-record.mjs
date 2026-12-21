#!/usr/bin/env node
// Automated demo recording for Salvo: drives a headless Chrome through the full
// story (landing → register → login → live run on signalcut.tech → results →
// conversation loop → Today/Batches → Settings), captures frames + captions,
// generates Indonesian narration with macOS `say`, and encodes an MP4.
//
// Usage: node scripts/demo-record.mjs   (requires ffmpeg/ffprobe + macOS `say`, server on :3000)
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SALVO_BASE || "http://localhost:3000";
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT_DIR = join(ROOT, "docs", "demo");
const OUT_FILE = join(OUT_DIR, "salvo-demo-simple.mp4");
const CLEAN = process.env.SALVO_DEMO_CLEAN === "1"; // raw footage for Remotion: no captions/brand, video only + scene log
const RAW_DIR = join(OUT_DIR, "raw");
const REMOTION_VO = join(ROOT, "demo-video", "public", "vo");
const WORK = join(tmpdir(), `salvo-demo-${Date.now()}`);
const FRAMES = join(WORK, "frames");
const AUDIO = join(WORK, "audio");
mkdirSync(FRAMES, { recursive: true });
mkdirSync(AUDIO, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });
if (CLEAN) {
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(REMOTION_VO, { recursive: true });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const OFFER =
  "I help early-stage AI SaaS products land their first 100 paying customers with done-for-you outbound: researched ICP, personalized cold email, and follow-up sequences.";
const DOMAINS = ["signalcut.tech", "stripe.com", "applewoodfixit.com", "cooperclimatecontrol.com", "roto-rooter.com"];
const EMAIL = `demo-${Date.now()}@salvo.local`;
const PASSWORD = "password123";

const SCENES = [
  {
    id: "landing",
    title: "1 · Landing — judgment over volume",
    sub: "Outbound researcher untuk solo founder: 10 akun/minggu, bukti grounded, draft 3-touch ~5 detik.",
    narration:
      "Ini Salvo, outbound researcher untuk solo founder. Salvo menilai sepuluh akun per minggu langsung dari website mereka yang masih hidup, dengan bukti yang bisa dicek, lalu menulis email tiga sentuhan dalam lima detik. Tanpa data palsu, tanpa metrik karangan.",
  },
  {
    id: "register",
    title: "2 · Register — akun lokal di browser",
    sub: "Password di-hash PBKDF2-SHA256 · tanpa server · tanpa database.",
    narration:
      "Mulai dengan membuat akun lokal di browser. Password di-hash dengan PBKDF2, dan semua data tersimpan di perangkat ini. Tanpa server, tanpa database.",
  },
  {
    id: "login",
    title: "3 · Login — sesi & workspace dipulihkan",
    sub: "Sign out → sign in → workspace dan pengaturan kembali utuh.",
    narration:
      "Sekarang keluar, lalu masuk lagi. Sesi dan seluruh workspace dipulihkan dari penyimpanan lokal.",
  },
  {
    id: "run",
    title: "4 · Run live — signalcut.tech + 4 domain lain",
    sub: "Crawl live → skor explainable → draft 3-touch · model ultra-fast Fireworks.",
    narration:
      "Isi offer, target buyer, dan domain prospek, termasuk signalcut.tech. Salvo crawl setiap situs secara live, menilai kecocokan, dan menulis draft.",
  },
  {
    id: "result",
    title: "5 · Hasil — SignalCut dinilai, sisanya di-skip dengan alasan",
    sub: "Skor = 4 komponen · kutipan bukti terverifikasi · subject lint · audit kesiapan kirim.",
    narration:
      "SignalCut dinilai consider dengan tiga sinyal grounded, sementara situs besar dan yang tidak cocok di-skip dengan alasan yang jelas. Buka akunnya: skor bisa dijelaskan, kutipan bukti terverifikasi dari halaman asli, subject lolos lint, dan audit kesiapan kirim.",
  },
  {
    id: "conversation",
    title: "6 · Kirim → balasan → AI berpikir dengan riwayat",
    sub: "Contacted → balasan Interested → draft editable → balasan kedua (multi-turn) → Replied.",
    narration:
      "Tandai contacted, email pertama masuk riwayat. Balasan prospek di triage sebagai interested, dengan draft jawaban yang jujur soal harga. Log balasan terkirim, lalu balasan kedua. Dan AI ingat janji sebelumnya: undangan jam sepuluh, dan target list dikirim Senin.",
  },
  {
    id: "today",
    title: "7 · Today inbox & Reply outcomes",
    sub: "Balasan menunggu jawaban · follow-up berhenti untuk akun replied · analitik triage.",
    narration:
      "Halaman Today jadi cockpit harian: balasan yang menunggu jawaban, follow-up, dan pengingat. Di Batches, hasil balasan direkap: kelas triage, dan sentuhan mana yang memicu balasan pertama.",
  },
  {
    id: "settings",
    title: "8 · Settings — sender health & integrasi opsional",
    sub: "SPF/DKIM/DMARC via DoH · sending pace · SMTP/IMAP/HubSpot opsional · semua lokal.",
    narration:
      "Settings mengecek kesehatan domain pengirim: SPF, DKIM, DMARC, plus pace pengiriman harian. Integrasi SMTP, IMAP, dan HubSpot opsional. Semua lokal, dan bisa di-backup. Salvo: judgment over volume.",
  },
];

// ---------- 1) Generate narration audio first so scene durations can match ----------
const audioMs = {};
for (const sc of SCENES) {
  const aiff = join(AUDIO, `${sc.id}.aiff`);
  const wav = join(AUDIO, `${sc.id}.wav`);
  execFileSync("say", ["-v", "Damayanti", "-r", "180", "-o", aiff, sc.narration]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", aiff, "-ar", "44100", "-ac", "1", wav]);
  const dur = Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav]).toString().trim(),
  );
  audioMs[sc.id] = Math.round(dur * 1000);
  sc.wav = wav;
}
console.log("narration durations:", Object.entries(audioMs).map(([k, v]) => `${k}=${(v / 1000).toFixed(1)}s`).join(" "));

// ---------- 2) Pre-warm crawl cache (5 min TTL) so the recorded batch is fast & reliable ----------
try {
  const warm = await fetch(`${BASE}/api/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domains: DOMAINS, offer: OFFER, targetPersona: "Founder", angle: "default" }),
  });
  const reader = warm.body.getReader();
  while (true) {
    const { done } = await reader.read();
    if (done) break;
  }
  console.log("crawl cache warmed");
} catch (e) {
  console.log("warm-up skipped:", e.message);
}

// ---------- 3) Launch headless Chrome ----------
const port = 9900 + Math.floor(Math.random() * 60);
const profileDir = mkdtempSync(join(tmpdir(), "salvo-demo-profile-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--disable-extensions",
    "--mute-audio",
    "--hide-scrollbars",
    "about:blank",
  ],
  { stdio: "ignore" },
);
let wsUrl = null;
for (let i = 0; i < 80 && !wsUrl; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`);
    wsUrl = (await r.json()).webSocketDebuggerUrl;
  } catch {
    await sleep(150);
  }
}
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = rej;
});
let seq = 0;
const pending = new Map();
const pageErrors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
  } else if (m.method === "Runtime.exceptionThrown") {
    pageErrors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  }
};
const send = (method, params = {}, sid) =>
  new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) }));
  });
const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S("Page.enable");
await S("Runtime.enable");
await S("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });

const ev = async (expression) => {
  const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
  return r.result.value;
};
const goto = async (path, wait = 1500) => {
  await S("Page.navigate", { url: BASE + path });
  await sleep(wait);
};
const waitFor = async (expr, timeoutMs, label) => {
  const t = Date.now();
  while (Date.now() - t < timeoutMs) {
    try {
      const v = await ev(expr);
      if (v) return v;
    } catch {}
    await sleep(200);
  }
  throw new Error(`timeout: ${label}`);
};

// ---------- 4) Caption overlay + click ripple ----------
const OVERLAY_CSS = `
#demo-caption{position:fixed;left:0;right:0;bottom:0;z-index:2147483646;pointer-events:none;
  display:flex;align-items:center;gap:20px;padding:22px 36px;
  background:linear-gradient(to top, rgba(17,17,16,0.97) 0%, rgba(17,17,16,0.88) 70%, rgba(17,17,16,0) 100%);
  font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;color:#FAFAF8}
#demo-caption .dc-idx{flex:none;width:46px;height:46px;border-radius:12px;background:#E54D1F;color:#fff;
  display:flex;align-items:center;justify-content:center;font-weight:800;font-size:19px;letter-spacing:-0.02em}
#demo-caption .dc-title{font-size:25px;font-weight:800;letter-spacing:-0.02em;line-height:1.15}
#demo-caption .dc-sub{margin-top:4px;font-size:16px;color:rgba(250,250,248,0.72);line-height:1.35}
#demo-brand{position:fixed;top:18px;left:20px;z-index:2147483645;pointer-events:none;
  display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:999px;
  background:rgba(17,17,16,0.86);color:#FAFAF8;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;
  font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase}
#demo-brand i{width:8px;height:8px;border-radius:50%;background:#E54D1F;display:inline-block}
.demo-ripple{position:fixed;width:38px;height:38px;border-radius:50%;border:3px solid #E54D1F;
  box-shadow:0 0 0 7px rgba(229,77,31,0.22);transform:translate(-50%,-50%) scale(0.4);
  animation:demoRip 0.6s ease-out forwards;z-index:2147483644;pointer-events:none}
@keyframes demoRip{to{transform:translate(-50%,-50%) scale(1.7);opacity:0}}
`;
async function setCaption(scene, index) {
  if (CLEAN) {
    // Clean footage for Remotion: only the click ripple, no caption bar / brand chip.
    await ev(`(() => {
      if (document.getElementById('demo-style-ripple')) return true;
      const st = document.createElement('style'); st.id = 'demo-style-ripple';
      st.textContent = ${JSON.stringify(OVERLAY_CSS.slice(OVERLAY_CSS.indexOf(".demo-ripple")))};
      document.head.appendChild(st);
      return true;
    })()`);
    return;
  }
  await ev(`(() => {
    if (!document.getElementById('demo-style')) {
      const st = document.createElement('style'); st.id = 'demo-style'; st.textContent = ${JSON.stringify(OVERLAY_CSS)};
      document.head.appendChild(st);
    }
    let cap = document.getElementById('demo-caption');
    if (!cap) { cap = document.createElement('div'); cap.id = 'demo-caption'; document.body.appendChild(cap); }
    cap.innerHTML = '<div class="dc-idx">${index + 1}</div><div><div class="dc-title">' +
      ${JSON.stringify(scene.title.replace(/^\d+\s*·\s*/, ""))} + '</div><div class="dc-sub">' + ${JSON.stringify(scene.sub)} + '</div></div>';
    if (!document.getElementById('demo-brand')) {
      const b = document.createElement('div'); b.id = 'demo-brand'; b.innerHTML = '<i></i>Salvo · live demo';
      document.body.appendChild(b);
    }
    return true;
  })()`);
}
async function rippleAtSelector(selector) {
  const pos = await ev(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) return false;
  await ev(`(() => {
    const d = document.createElement('div'); d.className = 'demo-ripple';
    d.style.left = '${pos.x}px'; d.style.top = '${pos.y}px';
    document.body.appendChild(d); setTimeout(() => d.remove(), 700); return true;
  })()`);
  await sleep(320);
  return true;
}
async function rippleClick(selector) {
  const ok = await rippleAtSelector(selector);
  if (!ok) throw new Error("rippleClick: selector not found " + selector);
  await ev(`document.querySelector(${JSON.stringify(selector)})?.click()`);
}
async function rippleClickText(selector, text, exact = false) {
  const pos = await ev(`(() => {
    const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
    const el = els.find((e) => ${exact ? `e.innerText.trim() === ${JSON.stringify(text)}` : `e.innerText.includes(${JSON.stringify(text)})`});
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) throw new Error(`rippleClickText: not found ${selector} "${text}"`);
  await sleep(150);
  await ev(`(() => {
    const d = document.createElement('div'); d.className = 'demo-ripple';
    d.style.left = '${pos.x}px'; d.style.top = '${pos.y}px';
    document.body.appendChild(d); setTimeout(() => d.remove(), 700); return true;
  })()`);
  await sleep(320);
  await ev(`(() => {
    const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
    const el = els.find((e) => ${exact ? `e.innerText.trim() === ${JSON.stringify(text)}` : `e.innerText.includes(${JSON.stringify(text)})`});
    el?.click(); return !!el;
  })()`);
}
async function typeInto(selector, text, perChar = 16) {
  const focused = await ev(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    el.focus();
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  if (!focused) throw new Error("typeInto: missing " + selector);
  const chunks = text.match(/[\s\S]{1,3}/g) ?? [];
  for (const chunk of chunks) {
    await S("Input.insertText", { text: chunk });
    await sleep(perChar);
  }
  // safety: if insertText missed (e.g. multiline edge), set value directly
  await ev(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return;
    if (el.value.trim().length === 0) {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(text)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  })()`);
}
async function scrollDialogTo(needle) {
  return ev(`(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return false;
    const cands = Array.from(d.querySelectorAll('div,section'));
    const el = cands.filter((x) => {
      const t = (x.innerText || '').trim();
      return t.toUpperCase().startsWith(${JSON.stringify(needle.toUpperCase())}) && t.length < 2200;
    }).sort((a, b) => a.innerText.length - b.innerText.length)[0];
    if (!el) return false;
    el.scrollIntoView({ block: 'start' });
    return true;
  })()`);
}
async function scrollToHeading(text) {
  return ev(`(() => {
    const h = Array.from(document.querySelectorAll('h2,h3')).find((x) => x.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())}));
    if (!h) return false;
    (h.closest('section') || h).scrollIntoView({ block: 'start' });
    return true;
  })()`);
}

// ---------- 5) Frame recorder ----------
let recording = false;
let recStart = 0;
const frames = [];
async function frameLoop() {
  while (recording) {
    const t = Date.now() - recStart;
    try {
      const r = await S("Page.captureScreenshot", { format: "jpeg", quality: 80 });
      const file = join(FRAMES, `f${String(frames.length).padStart(5, "0")}.jpg`);
      writeFileSync(file, Buffer.from(r.data, "base64"));
      frames.push({ file, t });
    } catch {}
    await sleep(Math.max(0, 130 - (Date.now() - recStart - t)));
  }
}

// ---------- 6) Scene actions ----------
const sceneLog = [];

async function runScene(index, actions) {
  const sc = SCENES[index];
  await setCaption(sc, index);
  const start = Date.now() - recStart;
  await actions();
  const minMs = audioMs[sc.id] + 1100;
  while (Date.now() - recStart - start < minMs) await sleep(120);
  const end = Date.now() - recStart;
  sceneLog.push({ id: sc.id, title: sc.title, startMs: start, endMs: end, narration: sc.narration });
  console.log(`scene ${index + 1}/8 ${sc.id}: ${((end - start) / 1000).toFixed(1)}s`);
}

async function main() {
  await goto("/", 1800);
  await setCaption(SCENES[0], 0);
  recording = true;
  recStart = Date.now();
  frameLoop();

  // Scene 1 — landing scroll
  await runScene(0, async () => {
    await sleep(1800);
    const height = await ev(`document.documentElement.scrollHeight`);
    const steps = Math.ceil((height - 1080) / 700);
    for (let i = 1; i <= steps; i++) {
      await ev(`window.scrollTo({ top: ${i * 700}, behavior: 'smooth' })`);
      await sleep(950);
      if (i === Math.floor(steps / 2)) {
        // open the first FAQ item when passing it
        await ev(`(() => { const b = Array.from(document.querySelectorAll('button[aria-expanded="false"]'))[0]; if (b && /\\?/.test(b.innerText)) b.click(); return true; })()`);
      }
    }
    await sleep(900);
    await ev(`window.scrollTo({ top: 0, behavior: 'smooth' })`);
    await sleep(900);
  });

  // Scene 2 — register
  await runScene(1, async () => {
    await setCaption(SCENES[1], 1);
    await rippleClick('a[href="/app"]');
    await sleep(1300);
    await rippleClickText("button", "Create account");
    await sleep(500);
    await typeInto("#auth-name", "SignalCut Founder", 18);
    await typeInto("#auth-email", EMAIL, 12);
    await typeInto("#auth-password", PASSWORD, 20);
    await typeInto("#auth-confirm", PASSWORD, 20);
    await sleep(200);
    await rippleClickText("button", "Create account & continue");
    await waitFor(`document.body.innerText.includes("Save your recovery code")`, 8000, "recovery panel");
    await sleep(2200);
    await rippleClickText("button", "I've saved it — open workspace");
    await waitFor(`!!document.querySelector("#workspace-name")`, 6000, "workspace dialog");
    await sleep(500);
    await typeInto("#workspace-name", "SignalCut Outbound", 22);
    await sleep(200);
    await rippleClickText("button", "Create workspace");
    await waitFor(`!!document.querySelector('[aria-label="Batch setup form"]')`, 6000, "setup form");
    await sleep(700);
  });

  // Scene 3 — sign out → sign in (login)
  await runScene(2, async () => {
    await setCaption(SCENES[2], 2);
    await sleep(500);
    await rippleClick('button[aria-label="Close setup"]');
    await sleep(500);
    await rippleClick('button[aria-label="Sign out"]');
    await waitFor(`location.pathname === "/login"`, 6000, "/login after sign out");
    await sleep(900);
    await rippleClickText("button", "Sign in", true);
    await sleep(500);
    await typeInto("#auth-email", EMAIL, 10);
    await typeInto("#auth-password", PASSWORD, 16);
    await sleep(200);
    await rippleClickText("button", "Sign in to workspace");
    await waitFor(`location.pathname === "/app"`, 8000, "/app after login");
    await sleep(1200);
    const setupOpen = await ev(`!!document.querySelector('[aria-label="Batch setup form"]')`);
    if (!setupOpen) {
      const clicked = await ev(`(() => {
        const b = Array.from(document.querySelectorAll('button')).find((x) => /setup form/i.test(x.innerText) || /Edit inputs/i.test(x.innerText));
        b?.click(); return !!b;
      })()`);
      if (!clicked) throw new Error("no setup button found after login");
      await waitFor(`!!document.querySelector('[aria-label="Batch setup form"]')`, 6000, "setup form after login");
    }
    await sleep(600);
  });

  // Scene 4 — fill setup + live run on signalcut.tech
  await runScene(3, async () => {
    await setCaption(SCENES[3], 3);
    await sleep(300);
    await typeInto("#setup-offer", OFFER, 7);
    await typeInto("#setup-persona", "Founder", 20);
    await typeInto("#setup-domains", DOMAINS.join("\n"), 12);
    await sleep(400);
    await rippleClickText("button", "Research These");
    await waitFor(`(() => { const w = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}"); return (w.savedBatches || []).length >= 1; })()`, 60000, "batch saved");
    await sleep(1400);
    await waitFor(`(() => { const b = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}").savedBatches?.[0]; return Boolean(b?.verdict); })()`, 20000, "verdict synthesized").catch(() => {});
    await sleep(2600);
  });

  // Scene 5 — results: open SignalCut drawer and tour evidence
  await runScene(4, async () => {
    await setCaption(SCENES[4], 4);
    await rippleAtSelector('[data-account-node="signalcut.tech"] button');
    await ev(`document.querySelector('[data-account-node="signalcut.tech"] button')?.click()`);
    await sleep(1100);
    await scrollDialogTo("Score Breakdown");
    await sleep(2400);
    await scrollDialogTo("3-TOUCH OUTREACH");
    await sleep(2600);
    await scrollDialogTo("EVIDENCE CHAIN");
    await sleep(2400);
    await scrollDialogTo("SEND-READINESS AUDIT");
    await sleep(2600);
    await scrollDialogTo("CONTACT HINTS");
    await sleep(1800);
  });

  // Scene 6 — conversation loop
  await runScene(5, async () => {
    await setCaption(SCENES[5], 5);
    // mark Contacted → Email 1 logged to thread
    await ev(`(() => { const b = document.querySelector('[role="dialog"] button[aria-label$=" as contacted"]'); b?.scrollIntoView({ block: 'center' }); return !!b; })()`);
    await sleep(600);
    const contactedSel = `[role="dialog"] button[aria-label$=" as contacted"]`;
    await rippleClick(contactedSel);
    await sleep(900);
    await scrollDialogTo("Conversation · reply triage");
    await sleep(2200);

    // Reply 1 → Interested
    const paste = async (text) => {
      await ev(`(() => {
        const ta = document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]');
        ta.scrollIntoView({ block: 'center' }); ta.focus();
        return true;
      })()`);
      await sleep(200);
      await typeInto('[role="dialog"] textarea[aria-label="Prospect reply text"]', text, 10);
      await sleep(200);
      await rippleClickText('[role="dialog"] button', "Triage reply");
    };
    await paste("Interested — how much would this cost for a product like ours, and can you share a few brands you'd target?");
    await waitFor(`!!document.querySelector('[role="dialog"] textarea[aria-label="Suggested reply draft"]')`, 30000, "triage 1");
    await sleep(600);
    await ev(`(() => { const ta = document.querySelector('[role="dialog"] textarea[aria-label="Suggested reply draft"]'); ta?.scrollIntoView({ block: 'center' }); return !!ta; })()`);
    await sleep(3200);
    await rippleClickText('[role="dialog"] button', "Log reply as sent");
    await sleep(1400);
    await ev(`document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]')?.scrollIntoView({ block: 'center' })`);
    await sleep(500);

    // Reply 2 (multi-turn) → Interested, remembers Tuesday + list
    await paste("Tuesday 10am works. Send over the target list before then and we'll talk.");
    await waitFor(`(() => { const th = JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["signalcut.tech"] || []; return th.length >= 4 && Boolean(th[th.length - 1]?.triage); })()`, 30000, "triage 2");
    await sleep(600);
    await ev(`(() => { const ta = document.querySelector('[role="dialog"] textarea[aria-label="Suggested reply draft"]'); ta?.scrollIntoView({ block: 'center' }); return !!ta; })()`);
    await sleep(3800);
    await rippleClickText('[role="dialog"] button', "Apply: mark Replied");
    await sleep(1800);
  });

  // Scene 7 — Today inbox + reply outcomes
  await runScene(6, async () => {
    await setCaption(SCENES[6], 6);
    await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
    await sleep(500);
    await rippleClick('[data-view-toggle="sections"]');
    await sleep(900);
    await ev(`document.getElementById("today")?.scrollIntoView({ block: "start" })`);
    await sleep(3000);
    await scrollToHeading("Reply outcomes");
    await sleep(3200);
  });

  // Scene 8 — settings: sender health DNS + integrations + quality
  await runScene(7, async () => {
    await setCaption(SCENES[7], 7);
    await ev(`document.getElementById("settings")?.scrollIntoView({ block: "start" })`);
    await sleep(900);
    await scrollToHeading("Sender health");
    await sleep(900);
    await ev(`(() => { const i = document.getElementById("sender-domain"); i.scrollIntoView({ block: 'center' }); i.focus(); i.select(); return true; })()`);
    await sleep(300);
    await S("Input.insertText", { text: "stripe.com" });
    await sleep(500);
    await rippleClickText("#settings button", "Check DNS");
    await waitFor(`/ready to send|needs work/i.test(document.getElementById("settings")?.innerText ?? "")`, 15000, "dns result");
    await sleep(3200);
    await scrollToHeading("Integrations");
    await sleep(2600);
    await scrollToHeading("Quality lab");
    await sleep(2200);
    await ev(`window.scrollTo({ top: 0, behavior: 'smooth' })`);
    await sleep(1600);
  });

  // stop recording
  recording = false;
  await sleep(400);
  const totalMs = Date.now() - recStart;
  console.log(`recording done: ${frames.length} frames, ${(totalMs / 1000).toFixed(1)}s, page errors: ${pageErrors.length}`);
  if (pageErrors.length) console.log(pageErrors.slice(0, 3).join(" | "));

  ws.close();
  chrome.kill("SIGKILL");

  // ---------- 7) Encode video (concat frames with exact durations) ----------
  const concatFile = join(WORK, "frames.txt");
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const dur = Math.max(0.03, ((i + 1 < frames.length ? frames[i + 1].t : frames[i].t + 300) - frames[i].t) / 1000);
    lines.push(`file '${frames[i].file}'`, `duration ${dur.toFixed(3)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file}'`);
  writeFileSync(concatFile, lines.join("\n"));
  const videoOnly = join(WORK, "video.mp4");
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-f", "concat", "-safe", "0", "-i", concatFile,
    "-fps_mode", "vfr",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-preset", "medium",
    videoOnly,
  ]);
  const videoDur = Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", videoOnly]).toString().trim(),
  );

  // ---------- 7b) CLEAN mode: raw footage + scene log + VO files for Remotion ----------
  if (CLEAN) {
    const rawVideo = join(RAW_DIR, "footage.mp4");
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error",
      "-f", "concat", "-safe", "0", "-i", concatFile,
      "-fps_mode", "vfr",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
      rawVideo,
    ]);
    // Intro/outro VO for the Remotion edit
    const extra = [
      { id: "intro", rate: "215", text: "Salvo. Outbound researcher untuk solo founder." },
      { id: "outro", rate: "180", text: "Salvo. Judgment over volume. Coba sekarang." },
    ];
    for (const e of extra) {
      const aiff = join(AUDIO, `${e.id}.aiff`);
      const wav = join(REMOTION_VO, `${e.id}.wav`);
      execFileSync("say", ["-v", "Damayanti", "-r", e.rate, "-o", aiff, e.text]);
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", aiff, "-ar", "44100", "-ac", "1", wav]);
    }
    for (const sc of sceneLog) {
      execFileSync("cp", [join(AUDIO, `${sc.id}.wav`), join(REMOTION_VO, `${sc.id}.wav`)]);
    }
    writeFileSync(
      join(RAW_DIR, "scenes.json"),
      JSON.stringify(
        {
          width: 1920,
          height: 1080,
          durationMs: Math.round(videoDur),
          recordedAt: new Date().toISOString(),
          scenes: sceneLog.map((sc) => ({
            id: sc.id,
            title: sc.title,
            sub: SCENES.find((x) => x.id === sc.id)?.sub ?? "",
            narration: sc.narration,
            startMs: Math.round(sc.startMs),
            endMs: Math.round(sc.endMs),
            audioMs: audioMs[sc.id],
          })),
        },
        null,
        2,
      ),
    );
    if (!process.env.KEEP_FRAMES) {
      try { rmSync(WORK, { recursive: true, force: true }); } catch {}
    }
    console.log("wrote clean footage:", rawVideo, "· scenes:", sceneLog.length, "· VO ->", REMOTION_VO);
    return;
  }

  // ---------- 8) Mux narration aligned to scene starts ----------
  const inputs = ["-i", videoOnly, "-f", "lavfi", "-t", String(videoDur), "-i", "anullsrc=r=44100:cl=mono"];
  const filterParts = [];
  const mixInputs = ["[0:a]"];
  sceneLog.forEach((sc, i) => {
    inputs.push("-i", join(AUDIO, `${sc.id}.wav`));
    const inputIdx = i + 2;
    filterParts.push(`[${inputIdx}:a]adelay=${Math.round(sc.startMs)}|${Math.round(sc.startMs)}[a${i}]`);
    mixInputs.push(`[a${i}]`);
  });
  // video has no audio stream — map [1:a] (silence) as base instead of [0:a]
  mixInputs[0] = "[1:a]";
  const filter = `${filterParts.join(";")};${mixInputs.join("")}amix=inputs=${mixInputs.length}:normalize=0:duration=first[aout]`;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    ...inputs,
    "-filter_complex", filter,
    "-map", "0:v", "-map", "[aout]",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
    "-t", String(videoDur),
    "-movflags", "+faststart",
    OUT_FILE,
  ]);

  // ---------- 9) Write script transcript + cleanup ----------
  const md = [
    "# Salvo — Demo recording script",
    "",
    `Recorded automatically with \`scripts/demo-record.mjs\` · ${new Date().toISOString()} · ${videoDur.toFixed(1)}s · 1920×1080.`,
    "",
    "| Time | Scene | Narration (ID) |",
    "|---|---|---|",
    ...sceneLog.map(
      (sc) =>
        `| ${(sc.startMs / 1000).toFixed(1)}s–${(sc.endMs / 1000).toFixed(1)}s | ${sc.title} | ${sc.narration} |`,
    ),
    "",
  ].join("\n");
  writeFileSync(join(OUT_DIR, "salvo-demo-script.md"), md);

  if (!process.env.KEEP_FRAMES) {
    try { rmSync(WORK, { recursive: true, force: true }); } catch {}
  }
  const size = execFileSync("ls", ["-lh", OUT_FILE]).toString().trim();
  console.log("wrote", OUT_FILE);
  console.log(size);
}

main().catch((e) => {
  console.error("DEMO RECORD FAILED:", e);
  try { chrome.kill("SIGKILL"); } catch {}
  process.exit(1);
});
