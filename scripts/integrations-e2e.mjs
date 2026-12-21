#!/usr/bin/env node
// Live integration E2E — browser-entered credentials (Settings → Integrations):
// starts mock SMTP + mock HubSpot servers and an isolated Next server with NO
// SMTP/HubSpot env configured, then verifies:
//   1) API routes accept per-request credentials (smtp/imap/crm overrides) and
//      return 503 when neither browser nor env credentials exist.
//   2) In the browser, filling SMTP + HubSpot forms in Settings connects them
//      (stored in localStorage only — server env stays unconfigured), and
//      "Send Email 1 via SMTP" + "Push to HubSpot" work from the drawer.
import { spawn } from "node:child_process";
import net from "node:net";
import http from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3110 + Math.floor(Math.random() * 60);
const BASE = `http://localhost:${PORT}`;
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, pass, extra = "") => {
  results.push({ name, pass });
  console.log(`${pass ? "ok" : "NOT OK"} - ${name}${extra ? " :: " + extra : ""}`);
};

function startMockSmtp() {
  const received = [];
  const server = net.createServer((socket) => {
    let inData = false;
    let buffer = "";
    let data = "";
    socket.write("220 localhost ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let idx;
      while ((idx = buffer.indexOf("\r\n")) !== -1) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            received.push(data);
            data = "";
            socket.write("250 OK queued\r\n");
          } else data += line + "\r\n";
          continue;
        }
        const cmd = line.toUpperCase();
        if (cmd.startsWith("EHLO") || cmd.startsWith("HELO")) socket.write("250-localhost\r\n250 OK\r\n");
        else if (cmd.startsWith("MAIL FROM") || cmd.startsWith("RCPT TO")) socket.write("250 OK\r\n");
        else if (cmd.startsWith("DATA")) {
          inData = true;
          socket.write("354 go ahead\r\n");
        } else if (cmd.startsWith("QUIT")) {
          socket.write("221 bye\r\n");
          socket.end();
        } else socket.write("250 OK\r\n");
      }
    });
  });
  return new Promise((res) => server.listen(0, "127.0.0.1", () => res({ server, received, port: server.address().port })));
}

function startMockHubspot() {
  const calls = [];
  let existingId = null;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls.push({ method: req.method, url: req.url, body, auth: req.headers.authorization || "" });
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/crm/v3/objects/contacts/search") {
        res.end(JSON.stringify({ results: existingId ? [{ id: existingId }] : [] }));
      } else if (req.url === "/crm/v3/objects/contacts" && req.method === "POST") {
        existingId = "hub-1";
        res.end(JSON.stringify({ id: "hub-1" }));
      } else if (req.url === "/crm/v3/objects/contacts/hub-1" && req.method === "PATCH") {
        res.end(JSON.stringify({ id: "hub-1" }));
      } else {
        res.statusCode = 404;
        res.end(JSON.stringify({ message: "not found" }));
      }
    });
  });
  return new Promise((res) => server.listen(0, "127.0.0.1", () => res({ server, calls, port: server.address().port })));
}

async function post(path, body) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function main() {
  const smtp = await startMockSmtp();
  const hubspot = await startMockHubspot();

  const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      SMTP_HOST: "",
      SMTP_PORT: "",
      SMTP_FROM: "",
      SMTP_USER: "",
      SMTP_PASS: "",
      SMTP_FROM_NAME: "",
      IMAP_HOST: "",
      IMAP_USER: "",
      IMAP_PASS: "",
      HUBSPOT_ACCESS_TOKEN: "",
      HUBSPOT_API_BASE: `http://127.0.0.1:${hubspot.port}`,
    },
    stdio: "ignore",
    detached: true,
  });
  const cleanup = () => {
    try { process.kill(-server.pid, "SIGTERM"); } catch {}
    try { hubspot.server.close(); } catch {}
    try { smtp.server.close(); } catch {}
  };

  const t0 = Date.now();
  let up = false;
  while (Date.now() - t0 < 30000) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) { up = true; break; } } catch {}
    await sleep(250);
  }
  if (!up) { cleanup(); throw new Error("isolated server did not start"); }

  // ---------- 1) API: no env configured → 503, then per-request overrides work ----------
  const smtpInfo = await (await fetch(`${BASE}/api/send-email`)).json();
  ok("GET /api/send-email → not configured (no env)", smtpInfo.configured === false, JSON.stringify(smtpInfo));
  const sendNoCreds = await post("/api/send-email", { to: "dana@acme.com", subject: "Hi", body: "Hello" });
  ok("POST /api/send-email without credentials → 503 unconfigured", sendNoCreds.status === 503 && sendNoCreds.data.code === "unconfigured", `status=${sendNoCreds.status}`);

  const sent = await post("/api/send-email", {
    to: "dana@acme.com",
    subject: "Your estimate request flow",
    body: "Hi — saw [[sig:1]]call 480.460.7417[[/sig]] for estimates. Worth a look?",
    smtp: { host: "127.0.0.1", port: smtp.port, user: "", pass: "", from: "founder@salvo.test", fromName: "Alex" },
  });
  await sleep(150);
  ok(
    "POST /api/send-email with per-request smtp delivers via mock SMTP",
    sent.status === 200 && sent.data.ok === true && smtp.received.length === 1 && smtp.received[0].includes("Your estimate request flow") && !smtp.received[0].includes("[[sig:"),
    `received=${smtp.received.length}`,
  );
  const bad = await post("/api/send-email", { to: "not-an-email", subject: "Hi", body: "x", smtp: { host: "127.0.0.1", port: smtp.port, from: "founder@salvo.test" } });
  ok("POST /api/send-email rejects invalid recipient", bad.status === 400 && Boolean(bad.data.error), `status=${bad.status}`);

  const crmInfo = await (await fetch(`${BASE}/api/crm-sync`)).json();
  ok("GET /api/crm-sync → not configured (no env)", crmInfo.configured === false);
  const crmNoCreds = await post("/api/crm-sync", { contact: { domain: "acme.com", companyName: "Acme", email: "dana@acme.com" }, outcome: "contacted" });
  ok("POST /api/crm-sync without token → 503 unconfigured", crmNoCreds.status === 503 && crmNoCreds.data.code === "unconfigured");
  const crm1 = await post("/api/crm-sync", {
    contact: { domain: "acme.com", companyName: "Acme Plumbing", email: "dana@acme.com", name: "Dana Ruiz", title: "Owner" },
    outcome: "contacted",
    crm: { token: "pat-test" },
  });
  const crm2 = await post("/api/crm-sync", {
    contact: { domain: "acme.com", companyName: "Acme Plumbing", email: "dana@acme.com" },
    outcome: "replied",
    crm: { token: "pat-test" },
  });
  ok(
    "POST /api/crm-sync with per-request token creates then updates (mock)",
    crm1.data.ok && crm1.data.action === "created" && crm2.data.ok && crm2.data.action === "updated" && hubspot.calls.some((c) => c.auth === "Bearer pat-test"),
    `${crm1.data.action}/${crm2.data.action}`,
  );

  const imapInfo = await (await fetch(`${BASE}/api/sync-replies`)).json();
  const imapNoCreds = await post("/api/sync-replies", { domains: ["acme.com"] });
  ok("IMAP without credentials → 503 unconfigured", imapInfo.configured === false && imapNoCreds.status === 503 && imapNoCreds.data.code === "imap_unconfigured", `status=${imapNoCreds.status}`);
  const imapWithCreds = await post("/api/sync-replies", {
    domains: ["acme.com"],
    imap: { host: "127.0.0.1", port: 1, user: "u@test.dev", pass: "p" },
  });
  ok("IMAP with per-request credentials attempts the connection (502 on refused port)", imapWithCreds.status === 502, `status=${imapWithCreds.status}`);

  const site = await post("/api/site-check", { domains: ["stripe.com"] });
  ok("POST /api/site-check re-crawls a live domain", site.status === 200 && site.data.results?.[0]?.status === "ok" && (site.data.results?.[0]?.pages?.length ?? 0) >= 1, JSON.stringify({ status: site.data.results?.[0]?.status, pages: site.data.results?.[0]?.pages?.length }));

  // ---------- 2) Browser: fill credentials in Settings → Integrations, then use them ----------
  const chromePort = 9860 + Math.floor(Math.random() * 30);
  const profileDir = mkdtempSync(join(tmpdir(), "salvo-integ-"));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profileDir}`, "--no-first-run", "--disable-gpu", "--mute-audio", "about:blank"], { stdio: "ignore" });
  let wsUrl = null;
  for (let i = 0; i < 80 && !wsUrl; i++) {
    try { const r = await fetch(`http://127.0.0.1:${chromePort}/json/version`); wsUrl = (await r.json()).webSocketDebuggerUrl; } catch { await sleep(150); }
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((res) => (ws.onopen = res));
  let seq = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === "Runtime.exceptionThrown") errors.push("pageerror: " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console.error: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
  };
  const send = (method, params = {}, sid) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) })); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S("Page.enable"); await S("Runtime.enable");
  await S("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const ev = async (expression) => {
    const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  const goto = async (path, wait = 1400) => { await S("Page.navigate", { url: BASE + path }); await sleep(wait); };
  const waitFor = async (expr, timeoutMs, label) => {
    const t = Date.now();
    while (Date.now() - t < timeoutMs) {
      try { const v = await ev(expr); if (v) return v; } catch {}
      await sleep(250);
    }
    throw new Error(`timeout: ${label}`);
  };
  const setInput = (selector, value) => ev(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const clickText = (selector, text) => ev(`(() => {
    const el = Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find((e) => e.innerText.includes(${JSON.stringify(text)}));
    if (!el) return false;
    el.click();
    return true;
  })()`);

  await goto("/", 800);
  const row = {
    id: "row-1", domain: "cooperclimatecontrol.com", companyName: "Cooper Climate Control", status: "done", verdict: "contact",
    verdictReason: "Owner-operator with a visible booking gap.",
    icpScore: 80,
    scoreBreakdown: {
      total: 80,
      segmentFit: { score: 28, max: 30, signalFound: true, reason: "match" },
      budgetSignal: { score: 18, max: 25, signalFound: true, reason: "scale" },
      timingSignal: { score: 16, max: 25, signalFound: true, reason: "gap" },
      reachability: { score: 18, max: 20, signalFound: true, reason: "contact" },
    },
    signals: [
      { id: 1, source: "homepage", quote: "Call 480.460.7417 to request a free estimate", whyItMatters: "manual intake" },
      { id: 2, source: "careers", quote: "We hire only Arizona Heat Pump Council Master Technicians", whyItMatters: "hiring" },
    ],
    emailSubject: "Your estimate request flow",
    emailBody: "Hi — noticed [[sig:1]]customers call 480.460.7417 to request a free estimate[[/sig]]. Worth a look at how online booking would change that?",
    followupDay3: "Quick follow-up — [[sig:2]]you're hiring Master Technicians[[/sig]], so the office is stretched.",
    followupDay7: "Last note — happy to show how booking + text-back works for Cooper if missed calls matter.",
    linkedinDm: "Hi — noticed Cooper takes estimates by phone only. I rebuild HVAC sites with online booking.",
    angle: "default",
    crawledPages: [{ url: "https://cooperclimatecontrol.com", source: "homepage", title: "Cooper Climate Control", excerpt: "Call 480.460.7417 to request a free estimate. Office: (623) 738-0693.", charCount: 120 }],
    crawledContextText: "Call 480.460.7417 to request a free estimate. Contact info@cooperclimatecontrol.com. Office: (623) 738-0693.",
    crawlStatus: "ok", crawlMs: 500, inferenceMs: 1200, ttftMs: 300, completionTokens: 700, tokensPerSec: 200,
  };
  const workspace = {
    version: 2, name: "Studio", cadence: { day3: 3, day7: 7, breakup: 14 },
    compliance: { senderName: "Alex", companyAddress: "1 Main St, Austin TX", optOutLine: "Reply stop to opt out.", appendToDrafts: false, bookingUrl: "", unsubscribeUrl: "" },
    defaults: { offer: "I rebuild local HVAC websites with instant online booking.", targetPersona: "Owner-operator" },
    savedBatches: [{ id: "b1", savedAt: "2026-12-20T10:00:00.000Z", profileId: "default", presetId: null, presetTag: null, offer: "I rebuild local HVAC websites with instant online booking.", targetPersona: "Owner-operator", angle: "default", domainsInput: "cooperclimatecontrol.com", elapsedMs: 2000, totalTokens: 700, aggregateTokensPerSec: 200, model: "deepseek-v4p1-flash-1214-ultrafast", rows: [row], verdict: null, angleSnapshots: {} }],
  };
  await ev(`(() => {
    localStorage.setItem("salvo_storage_reset_v2", "1");
    const enc = new TextEncoder();
    return (async () => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await crypto.subtle.importKey("raw", enc.encode("password123"), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
      const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
      localStorage.setItem("salvo_accounts_v1", JSON.stringify([{ id: "acc-i", name: "Alex", email: "alex@salvo.local", passwordHash: b64(bits), salt: b64(salt), createdAt: new Date().toISOString() }]));
      localStorage.setItem("salvo_session_v1", JSON.stringify({ userId: "acc-i", email: "alex@salvo.local", name: "Alex", at: new Date().toISOString() }));
      localStorage.setItem("salvo_demo_workspace_v1", ${JSON.stringify(JSON.stringify(workspace))});
    })();
  })()`);
  await goto("/app", 1600);
  await sleep(600);

  // Settings → Integrations: forms start disconnected
  await ev(`document.querySelector('[data-view-toggle="sections"]')?.click()`);
  await sleep(700);
  await ev(`(() => { const h = Array.from(document.querySelectorAll("h2")).find((x) => x.innerText.trim() === "Integrations"); h?.closest("section")?.scrollIntoView({ block: "start" }); return !!h; })()`);
  await sleep(600);
  const initial = await ev(`(() => { const h = Array.from(document.querySelectorAll("h2")).find((x) => x.innerText.trim() === "Integrations"); return h?.closest("section")?.innerText ?? ""; })()`);
  ok("Settings → Integrations shows editable forms, all disconnected initially", /SMTP host/i.test(initial) && /IMAP host/i.test(initial) && /private app token/i.test(initial) && (initial.match(/NOT CONNECTED/gi) ?? []).length >= 3, "");

  // Fill SMTP form → Save
  await setInput("#int-smtp-host", "127.0.0.1");
  await setInput("#int-smtp-port", String(smtp.port));
  await setInput("#int-smtp-from", "founder@salvo.test");
  await setInput("#int-smtp-name", "Alex");
  await sleep(200);
  await clickText("section button", "Save SMTP");
  await waitFor(`/SMTP saved in this browser/i.test(document.body.innerText) && /Connected · this browser/i.test(document.body.innerText)`, 5000, "smtp saved");
  const afterSmtp = await ev(`({
    stored: JSON.parse(localStorage.getItem("salvo_integrations_v1") || "{}").smtp || null,
    badgeCount: (document.body.innerText.match(/Connected · this browser/gi) ?? []).length,
  })`);
  ok("SMTP credentials saved in browser only", afterSmtp.stored?.host === "127.0.0.1" && afterSmtp.stored?.from === "founder@salvo.test" && afterSmtp.badgeCount >= 1, JSON.stringify(afterSmtp.stored));

  // Fill HubSpot token → Save
  await setInput("#int-crm-token", "pat-test");
  await sleep(200);
  await clickText("section button", "Save HubSpot");
  await waitFor(`/HubSpot token saved in this browser/i.test(document.body.innerText)`, 5000, "hubspot saved");
  const afterCrm = await ev(`JSON.parse(localStorage.getItem("salvo_integrations_v1") || "{}").crm || null`);
  ok("HubSpot token saved in browser", afterCrm?.token === "pat-test");

  // Server env must still be unconfigured (credentials are not persisted server-side)
  const smtpInfoAfter = await (await fetch(`${BASE}/api/send-email`)).json();
  ok("credentials are not stored server-side (GET still unconfigured)", smtpInfoAfter.configured === false);

  // Back to canvas drawer → Send Email 1 via SMTP using browser credentials
  await ev(`document.querySelector('[data-view-toggle="canvas"]')?.click()`);
  await sleep(700);
  await ev(`document.querySelector('[data-account-node="cooperclimatecontrol.com"] button')?.click()`);
  await sleep(900);
  await waitFor(`Array.from(document.querySelectorAll('[role="dialog"] button')).some((b) => b.innerText.includes("Send Email 1 via SMTP"))`, 8000, "send email 1 button");
  const smtpBefore = smtp.received.length;
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Send Email 1 via SMTP"))?.click()`);
  await sleep(300);
  const confirmText = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ""`);
  ok("SMTP send asks for confirmation with the recipient", /Send to info@cooperclimatecontrol\.com\?/i.test(confirmText));
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.trim() === "Send now")?.click()`);
  await waitFor(`(() => { const th = JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || []; return th.length >= 1; })()`, 10000, "email 1 sent");
  await sleep(300);
  const afterSend = await ev(`({
    thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
    outcome: JSON.parse(localStorage.getItem("salvo_angle_memory_v1") || "{}").outcomes?.["cooperclimatecontrol.com"]?.status ?? null,
  })`);
  ok(
    "Send Email 1 via SMTP (browser creds) delivers + logs thread + marks Contacted",
    smtp.received.length === smtpBefore + 1 && afterSend.thread.length === 1 && afterSend.outcome === "contacted",
    `smtp=${smtp.received.length} thread=${afterSend.thread.length} outcome=${afterSend.outcome}`,
  );

  // Push to HubSpot using browser token
  await waitFor(`Array.from(document.querySelectorAll('[role="dialog"] button')).some((b) => b.innerText.includes("Push to HubSpot"))`, 8000, "crm button");
  const hubBefore = hubspot.calls.length;
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Push to HubSpot"))?.click()`);
  await waitFor(`/HubSpot (created|updated)/.test(document.querySelector('[role="dialog"]')?.innerText ?? "")`, 10000, "hubspot push");
  ok("Push to HubSpot (browser token) upserts contact", hubspot.calls.length > hubBefore && hubspot.calls[hubspot.calls.length - 1].auth === "Bearer pat-test", `calls=${hubspot.calls.length - hubBefore}`);

  ok("zero browser console/page errors during integration flow", errors.length === 0, errors.slice(0, 3).join(" | "));

  ws.close();
  chrome.kill("SIGKILL");
  cleanup();
  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error("INTEGRATIONS E2E FAILED:", e); process.exit(1); });
