#!/usr/bin/env node
// Live integration E2E: starts mock SMTP + mock HubSpot servers and an isolated
// Next server (:3105) with SMTP/IMAP/HubSpot env configured, then verifies
// API routes AND the browser UI (Send Email 1 via SMTP, Send reply via SMTP,
// Push to HubSpot, contact enrichment hints, IMAP unconfigured handling).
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

// ---------- mock SMTP ----------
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

// ---------- mock HubSpot ----------
function startMockHubspot() {
  const calls = [];
  let existingId = null;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls.push({ method: req.method, url: req.url, body });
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
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(smtp.port),
      SMTP_FROM: "founder@salvo.test",
      SMTP_FROM_NAME: "Alex",
      HUBSPOT_ACCESS_TOKEN: "pat-test",
      HUBSPOT_API_BASE: `http://127.0.0.1:${hubspot.port}`,
      IMAP_HOST: "",
      IMAP_USER: "",
      IMAP_PASS: "",
    },
    stdio: "ignore",
    detached: true,
  });

  const cleanup = () => {
    try { process.kill(-server.pid, "SIGTERM"); } catch {}
    try { smtpKill(); } catch {}
    try { hubspot.server.close(); } catch {}
    try { smtp.server.close(); } catch {}
  };
  const smtpKill = () => {};

  const t0 = Date.now();
  let up = false;
  while (Date.now() - t0 < 30000) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) { up = true; break; } } catch {}
    await sleep(250);
  }
  if (!up) { cleanup(); throw new Error("isolated server did not start"); }

  // ---------- API route checks ----------
  const smtpInfo = await (await fetch(`${BASE}/api/send-email`)).json();
  ok("GET /api/send-email reports configured + from", smtpInfo.configured === true && smtpInfo.from === "founder@salvo.test", JSON.stringify(smtpInfo));

  const sent = await post("/api/send-email", {
    to: "dana@acme.com",
    subject: "Your estimate request flow",
    body: "Hi — saw [[sig:1]]call 480.460.7417[[/sig]] for estimates. Worth a look?",
  });
  await sleep(150);
  ok("POST /api/send-email delivers via SMTP (mock received)", sent.status === 200 && sent.data.ok === true && smtp.received.length === 1 && smtp.received[0].includes("Your estimate request flow") && smtp.received[0].includes("call 480.460.7417") && !smtp.received[0].includes("[[sig:"), `received=${smtp.received.length}`);

  const bad = await post("/api/send-email", { to: "not-an-email", subject: "Hi", body: "x" });
  ok("POST /api/send-email rejects invalid recipient", bad.status === 400 && Boolean(bad.data.error), `status=${bad.status}`);

  const crmInfo = await (await fetch(`${BASE}/api/crm-sync`)).json();
  ok("GET /api/crm-sync reports configured", crmInfo.configured === true);
  const crm1 = await post("/api/crm-sync", {
    contact: { domain: "acme.com", companyName: "Acme Plumbing", email: "dana@acme.com", name: "Dana Ruiz", title: "Owner" },
    outcome: "contacted",
    angle: "default",
    icpScore: 80,
    verdict: "contact",
    note: "Estimate flow gap",
  });
  const crm2 = await post("/api/crm-sync", {
    contact: { domain: "acme.com", companyName: "Acme Plumbing", email: "dana@acme.com" },
    outcome: "replied",
  });
  ok("POST /api/crm-sync creates then updates in HubSpot (mock)", crm1.data.ok && crm1.data.action === "created" && crm2.data.ok && crm2.data.action === "updated" && hubspot.calls.some((c) => c.method === "PATCH"), `${crm1.data.action}/${crm2.data.action}`);

  const imapInfo = await (await fetch(`${BASE}/api/sync-replies`)).json();
  const imapPost = await post("/api/sync-replies", { domains: ["acme.com"] });
  ok("IMAP unconfigured → GET false + POST 503 with clear code", imapInfo.configured === false && imapPost.status === 503 && imapPost.data.code === "imap_unconfigured", `status=${imapPost.status}`);

  const site = await post("/api/site-check", { domains: ["stripe.com"] });
  ok("POST /api/site-check re-crawls a live domain", site.status === 200 && site.data.results?.[0]?.status === "ok" && (site.data.results?.[0]?.pages?.length ?? 0) >= 1, JSON.stringify({ status: site.data.results?.[0]?.status, pages: site.data.results?.[0]?.pages?.length }));

  // ---------- Browser UI flow ----------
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
  await S("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const ev = async (expression) => {
    const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  const goto = async (path, wait = 1300) => { await S("Page.navigate", { url: BASE + path }); await sleep(wait); };
  const waitFor = async (expr, timeoutMs, label) => {
    const t = Date.now();
    while (Date.now() - t < timeoutMs) {
      try { const v = await ev(expr); if (v) return v; } catch {}
      await sleep(250);
    }
    throw new Error(`timeout: ${label}`);
  };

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
    crawledPages: [{ url: "https://cooperclimatecontrol.com", source: "homepage", title: "Cooper Climate Control", excerpt: "Call 480.460.7417 to request a free estimate. Office: (623) 738-0693. https://www.linkedin.com/company/cooper-climate-control", charCount: 120 }],
    crawledContextText: "Call 480.460.7417 to request a free estimate. Contact info@cooperclimatecontrol.com. Office: (623) 738-0693. Social: https://www.linkedin.com/company/cooper-climate-control · https://instagram.com/cooperclimate",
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
  await ev(`document.querySelector('[data-account-node="cooperclimatecontrol.com"] button')?.click()`);
  await sleep(800);

  const drawer0 = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ""`);
  ok("drawer shows contact enrichment (phone hints + socials)", /Phone hints/i.test(drawer0) && /Socials/i.test(drawer0) && drawer0.includes("(623) 738-0693") && drawer0.includes("linkedin.com/company/cooper-climate-control"), "");

  // Send Email 1 via SMTP (two-step confirm)
  await waitFor(`Array.from(document.querySelectorAll('[role="dialog"] button')).some((b) => b.innerText.includes("Send Email 1 via SMTP"))`, 8000, "send email 1 button");
  const smtpBefore = smtp.received.length;
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Send Email 1 via SMTP"))?.click()`);
  await sleep(300);
  const confirmText = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ""`);
  ok("SMTP send asks for confirmation with the recipient", /Send to info@cooperclimatecontrol\.com\?/i.test(confirmText));
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.trim() === "Send now")?.click()`);
  await waitFor(`(() => { const th = JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || []; return th.length >= 1 || (document.querySelector('[role="dialog"]')?.innerText ?? "").includes("Sent to"); })()`, 10000, "email 1 sent");
  await sleep(300);
  const afterSend1 = await ev(`({
    thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
    outcome: JSON.parse(localStorage.getItem("salvo_angle_memory_v1") || "{}").outcomes?.["cooperclimatecontrol.com"]?.status ?? null,
  })`);
  ok("Send Email 1 via SMTP delivers + logs to thread + marks Contacted", smtp.received.length === smtpBefore + 1 && afterSend1.thread.length === 1 && afterSend1.thread[0].step === "day0" && afterSend1.outcome === "contacted", `smtp=${smtp.received.length} thread=${afterSend1.thread.length} outcome=${afterSend1.outcome}`);

  // Reply triage → Send reply via SMTP
  await ev(`(() => {
    const ta = document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]');
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set.call(ta, "Not interested, thanks.");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
  await sleep(200);
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Triage reply"))?.click()`);
  await waitFor(`!!document.querySelector('[role="dialog"] textarea[aria-label="Suggested reply draft"]')`, 25000, "triage result");
  await sleep(300);
  await waitFor(`Array.from(document.querySelectorAll('[role="dialog"] button')).some((b) => b.innerText.includes("Send reply via SMTP"))`, 5000, "send reply button");
  const smtpBefore2 = smtpCount();
  function smtpCount() { return smtp.received.length; }
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Send reply via SMTP"))?.click()`);
  await sleep(300);
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.trim() === "Send now")?.click()`);
  await sleep(1500);
  const afterSend2 = await ev(`JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || []`);
  ok("Send reply via SMTP delivers + logs outbound reply", smtp.received.length === smtpBefore2 + 1 && afterSend2.length === 3 && afterSend2[2].direction === "out" && afterSend2[2].step === "reply" && smtp.received[smtp.received.length - 1].includes("Re: Your estimate request flow"), `smtp=${smtp.received.length} thread=${afterSend2.length}`);

  // Push to HubSpot from the drawer
  await waitFor(`Array.from(document.querySelectorAll('[role="dialog"] button')).some((b) => b.innerText.includes("Push to HubSpot"))`, 8000, "crm button");
  const hubBefore = hubspot.calls.length;
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Push to HubSpot"))?.click()`);
  await waitFor(`/HubSpot (created|updated)/.test(document.querySelector('[role="dialog"]')?.innerText ?? "")`, 10000, "hubspot first push");
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Push to HubSpot"))?.click()`);
  await sleep(700);
  const crmUi = await ev(`({ text: document.querySelector('[role="dialog"]')?.innerText ?? "", calls: ${JSON.stringify(1)} })`);
  ok("Push to HubSpot upserts contact from the drawer", /HubSpot updated/.test(crmUi.text) && hubspot.calls.length >= hubBefore + 3, `calls=${hubspot.calls.length - hubBefore} text=${/HubSpot updated/.test(crmUi.text)}`);

  // Settings → Integrations card reflects configured SMTP + HubSpot, not IMAP
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await sleep(300);
  await ev(`document.querySelector('[data-view-toggle="sections"]')?.click()`);
  await sleep(600);
  await ev(`(() => { const h = Array.from(document.querySelectorAll("h2")).find((x) => x.innerText.includes("Integrations")); h?.closest("section")?.scrollIntoView({ block: "start" }); return !!h; })()`);
  await sleep(500);
  const integ = await ev(`(() => { const h = Array.from(document.querySelectorAll("h2")).find((x) => x.innerText.includes("Integrations")); return h?.closest("section")?.innerText ?? ""; })()`);
  ok("Settings Integrations card shows SMTP + HubSpot connected, IMAP not configured", /Email sending \(SMTP\)[\s\S]*?Connected/i.test(integ) && /CRM sync \(HubSpot\)[\s\S]*?Connected/i.test(integ) && /Reply sync \(IMAP\)[\s\S]*?Not configured/i.test(integ), "");

  ok("zero browser console/page errors during integration flow", errors.length === 0, errors.slice(0, 3).join(" | "));

  ws.close();
  chrome.kill("SIGKILL");
  cleanup();
  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error("INTEGRATIONS E2E FAILED:", e); process.exit(1); });
