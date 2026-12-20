#!/usr/bin/env node
// Full lifecycle live E2E on the founder's own company domain (signalcut.tech):
// register → workspace → setup → live research → send (log) Email 1 →
// prospect reply → AI triage (with thread memory) → log reply sent →
// second reply (multi-turn) → apply outcome → follow-up queue stops →
// re-angle → verdict → reload persistence → CSV export.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.SALVO_BASE || "http://localhost:3000";
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, pass, extra = "") => {
  results.push({ name, pass });
  console.log(`${pass ? "ok" : "NOT OK"} - ${name}${extra ? " :: " + extra : ""}`);
};

const OFFER =
  "I help early-stage AI SaaS products land their first 100 paying customers with done-for-you outbound: researched ICP, personalized cold email, and follow-up sequences.";

async function main() {
  const port = 9840 + Math.floor(Math.random() * 50);
  const dir = mkdtempSync(join(tmpdir(), "salvo-signalcut-e2e-"));
  const child = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`,
    "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--disable-extensions", "--mute-audio", "about:blank",
  ], { stdio: "ignore" });
  let version = null;
  const start = Date.now();
  while (Date.now() - start < 15000) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { version = await r.json(); break; } } catch {}
    await sleep(150);
  }
  if (!version) throw new Error("CDP not ready");
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id); pending.delete(m.id);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    } else if (m.method === "Runtime.exceptionThrown") {
      errors.push("pageerror: " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    } else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      errors.push("console.error: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    } else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
      errors.push("log.error: " + m.params.entry.text);
    }
  };
  const send = (method, params = {}, sid) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) }));
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S("Page.enable"); await S("Runtime.enable"); await S("Log.enable");
  await S("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  const ev = async (expression) => {
    const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  const goto = async (path, wait = 1100) => { await S("Page.navigate", { url: BASE + path }); await sleep(wait); };
  const waitFor = async (expr, timeoutMs, label) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try { const v = await ev(expr); if (v) return v; } catch {}
      await sleep(300);
    }
    throw new Error(`timeout waiting for ${label}`);
  };
  const setInput = (selector, value) => ev(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
  const clickText = (selector, text, exact = false) => ev(`(() => {
    const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
    const el = els.find((e) => ${exact ? `e.innerText.trim() === ${JSON.stringify(text)}` : `e.innerText.includes(${JSON.stringify(text)})`});
    if (!el) return false; el.click(); return true;
  })()`);
  const readThread = (domain) =>
    ev(`(JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")[${JSON.stringify(domain)}] || [])`);
  const pasteReply = async (text) => {
    const okFill = await ev(`(() => {
      const ta = document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]');
      if (!ta) return false;
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set.call(ta, ${JSON.stringify(text)});
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
    if (!okFill) throw new Error("reply textarea missing");
    await sleep(200);
    await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Triage reply"))?.click()`);
  };

  const email = `signalcut-${Date.now()}@test.dev`;

  // 1) Register + workspace + setup
  await goto("/login");
  await clickText("button", "Create account");
  await sleep(300);
  await setInput("#auth-name", "SignalCut Founder");
  await setInput("#auth-email", email);
  await setInput("#auth-password", "password123");
  await setInput("#auth-confirm", "password123");
  await clickText("button", "Create account & continue");
  await waitFor(`document.body.innerText.includes("Save your recovery code")`, 6000, "recovery panel");
  await clickText("button", "I've saved it — open workspace");
  await waitFor(`!!document.querySelector("#workspace-name")`, 5000, "create workspace dialog");
  await setInput("#workspace-name", "SignalCut Outbound");
  await clickText("button", "Create workspace");
  await waitFor(`!!document.querySelector('[aria-label="Batch setup form"]')`, 5000, "setup form auto-open");
  ok("register → workspace → setup form auto-open", true);

  // 2) Live batch on signalcut.tech
  await setInput("#setup-offer", OFFER);
  await setInput("#setup-persona", "Founder");
  await setInput("#setup-domains", "signalcut.tech");
  await sleep(400);
  const batchStart = Date.now();
  await clickText("button", "Research These 1 Live");
  await waitFor(`(() => { const w = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}"); return (w.savedBatches || []).length >= 1; })()`, 60000, "batch saved");
  await sleep(1200);
  let batchMs = Date.now() - batchStart;
  let row = await ev(`(() => { const b = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches[0]; const r = b.rows.find((x) => x.domain === "signalcut.tech"); return { status: r?.status, verdict: r?.verdict, score: r?.icpScore, sigs: r?.signals?.length ?? 0, subj: r?.emailSubject || "", bodyLen: (r?.emailBody || "").length, err: r?.crawlErrorReason || r?.errorMessage || "", model: b.model, elapsedMs: b.elapsedMs }; })()`);

  // Transient crawl failure → use the blocked-row recovery "Retry Live Crawl" button once
  if (row.status !== "done") {
    await ev(`document.querySelector('[data-account-node="signalcut.tech"] button')?.click()`);
    await sleep(700);
    const retried = await clickText("button", "Retry Live Crawl");
    if (retried) {
      await waitFor(`(() => { const b = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}").savedBatches?.[0]; const r = b?.rows?.find((x) => x.domain === "signalcut.tech"); return r && r.status === "done"; })()`, 45000, "retry live crawl done").catch(() => {});
    }
    await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
    await sleep(400);
    row = await ev(`(() => { const b = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches[0]; const r = b.rows.find((x) => x.domain === "signalcut.tech"); return { status: r?.status, verdict: r?.verdict, score: r?.icpScore, sigs: r?.signals?.length ?? 0, subj: r?.emailSubject || "", bodyLen: (r?.emailBody || "").length, err: r?.crawlErrorReason || r?.errorMessage || "", model: b.model, elapsedMs: b.elapsedMs }; })()`);
  }
  batchMs = Date.now() - batchStart;
  ok(
    "live research on signalcut.tech completes",
    row.status === "done",
    `status=${row.status} verdict=${row.verdict} score=${row.score} signals=${row.sigs} · ${row.elapsedMs}ms · ${row.model}`,
  );
  ok(
    "signalcut.tech judged with grounded evidence + draft",
    row.status === "done" && ["contact", "consider"].includes(row.verdict) && row.sigs >= 2 && row.bodyLen > 120 && row.subj.length > 0,
    `subject="${row.subj}" body=${row.bodyLen} chars`,
  );
  await waitFor(`(() => { const b = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}").savedBatches?.[0]; return Boolean(b?.verdict); })()`, 20000, "verdict synthesized").catch(() => {});
  const verdict = await ev(`(() => { const b = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}").savedBatches?.[0]; return b?.verdict ? { c: b.verdict.contactFirst?.length ?? 0, s: b.verdict.skipList?.length ?? 0 } : null; })()`);
  ok("batch verdict synthesized", Boolean(verdict), JSON.stringify(verdict));

  // 3) Open account drawer: thread starts empty, audit includes subject check
  await ev(`document.querySelector('[data-account-node="signalcut.tech"] button')?.click()`);
  await sleep(700);
  const drawer0 = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ""`);
  ok("drawer shows conversation panel + subject audit", /Conversation · reply triage/i.test(drawer0) && /Subject line deliverable/i.test(drawer0), "");
  ok("thread empty before any send", (await readThread("signalcut.tech")).length === 0);

  // 4) Send Email 1 (mark Contacted) → logged in thread
  const contacted = await ev(`(() => { const b = document.querySelector('[role="dialog"] button[aria-label^="Mark "][aria-label$=" as contacted"]'); if (!b) return false; b.click(); return true; })()`);
  await sleep(600);
  let thread = await readThread("signalcut.tech");
  ok("marking Contacted logs Email 1 into the thread", contacted && thread.length === 1 && thread[0].direction === "out" && thread[0].step === "day0" && thread[0].body.length > 80 && !thread[0].body.includes("[[sig:"), `${thread.length} msg`);

  // 5) Reply 1 → triage (interested) → log reply sent
  await pasteReply("Interested — how much would this cost for a product like ours, and can you share a few brands you'd target?");
  await waitFor(`!!document.querySelector('[role="dialog"] textarea[aria-label="Suggested reply draft"]')`, 30000, "first triage result");
  thread = await readThread("signalcut.tech");
  const r1 = thread[1];
  ok(
    "reply 1 triaged as interested with AI draft",
    thread.length === 2 && r1?.direction === "in" && r1?.triage?.classification === "interested" && (r1?.triage?.draftReply?.length ?? 0) > 30,
    `cls=${r1?.triage?.classification} src=${r1?.triage?.source} summary="${(r1?.triage?.summary || "").slice(0, 80)}"`,
  );
  console.log("   draft 1:", JSON.stringify(r1?.triage?.draftReply || "").slice(0, 320));
  const drawer1 = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ""`);
  ok("history renders inbound reply + AI triage", /Reply received/i.test(drawer1) && /AI ·/.test(drawer1));

  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Log reply as sent"))?.click()`);
  await sleep(600);
  thread = await readThread("signalcut.tech");
  ok("reply logged as sent in thread", thread.length === 3 && thread[2]?.direction === "out" && thread[2]?.step === "reply", `${thread.length} msg`);

  // 6) Reply 2 (multi-turn) → triage uses thread history
  await pasteReply("Tuesday 10am works. Send over the target list before then and we'll talk.");
  await waitFor(`(() => { const th = JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["signalcut.tech"] || []; return th.length === 4 && Boolean(th[3]?.triage); })()`, 30000, "second triage result");
  thread = await readThread("signalcut.tech");
  const r2 = thread[3];
  const r2text = `${r2?.triage?.summary || ""} ${r2?.triage?.draftReply || ""}`;
  ok(
    "multi-turn reply triaged with history context",
    r2?.triage?.classification === "interested" && /tuesday|call|list|10/i.test(r2text) && (r2?.triage?.draftReply?.length ?? 0) > 20,
    `cls=${r2?.triage?.classification} summary="${(r2?.triage?.summary || "").slice(0, 90)}"`,
  );
  console.log("   summary 2:", (r2?.triage?.summary || "").slice(0, 140));
  console.log("   draft 2:", JSON.stringify(r2?.triage?.draftReply || "").slice(0, 320));

  // 7) Apply outcome → Replied; follow-up queue stops
  await ev(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Apply: mark"))?.click()`);
  await sleep(600);
  const outcome = await ev(`JSON.parse(localStorage.getItem("salvo_angle_memory_v1") || "{}").outcomes?.["signalcut.tech"]?.status ?? null`);
  ok("apply triage status → replied", outcome === "replied", String(outcome));
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await sleep(300);

  // 8) Re-angle after thread logged: drafts change, thread history untouched
  const beforeBody = await ev(`JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches[0].rows[0]?.emailBody ?? ""`);
  const reClicked = await ev(`(() => { const b = document.querySelector('button[aria-label="Re-angle all drafts to Cost & Margin"]'); if (!b) return false; b.click(); return true; })()`);
  await waitForPress();
  async function waitForPress() {
    await waitFor(`document.querySelector('button[aria-label="Re-angle all drafts to Cost & Margin"]')?.getAttribute("aria-pressed") === "true"`, 30000, "reangle done");
  }
  const afterBody = await ev(`JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches[0].rows[0]?.emailBody ?? ""`);
  const threadAfterReangle = await readThread("signalcut.tech");
  ok("re-angle rewrites draft, thread history stays intact", reClicked && afterBody.length > 0 && afterBody !== beforeBody && threadAfterReangle.length === 4, "");

  // 9) Follow-up queue: replied account must not be due
  await ev(`document.querySelector('[data-view-toggle="sections"]')?.click()`);
  await sleep(700);
  await ev(`document.getElementById("today")?.scrollIntoView({ block: "start" })`);
  await sleep(500);
  const todayText = await ev(`document.getElementById("today")?.innerText ?? ""`);
  ok(
    "follow-up queue stops for replied account",
    todayText.includes("No follow-ups due right now") && !/(Day 3|Day 7|Break-up) due/.test(todayText),
    "",
  );
  ok(
    "Replies inbox surfaces the unanswered second reply in Today",
    /Replies awaiting your answer/i.test(todayText) && todayText.includes("signalcut.tech"),
    "",
  );

  // 10) CSV export has no markers and includes signalcut row
  await ev(`document.getElementById("results")?.scrollIntoView({ block: "start" })`);
  await sleep(500);
  await ev(`(() => { window.__blob = null; URL.createObjectURL = (b) => { window.__blob = b; return "blob:test"; }; URL.revokeObjectURL = () => {}; HTMLAnchorElement.prototype.click = function(){}; })()`);
  await clickText("button", "Export CSV");
  await sleep(600);
  const csv = await ev(`(async () => { const text = window.__blob ? await window.__blob.text() : ""; return { len: text.length, markers: text.includes("[[sig:"), hasDomain: text.includes("signalcut.tech") }; })()`);
  ok("CSV export valid", csv.len > 80 && !csv.markers && csv.hasDomain, `bytes=${csv.len}`);

  // 11) Reload → thread persists in drawer
  await S("Page.reload");
  await sleep(1800);
  await ev(`document.querySelector('[data-account-node="signalcut.tech"] button')?.click()`);
  await sleep(800);
  const drawerAfterReload = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ""`);
  const threadAfterReload = await readThread("signalcut.tech");
  ok(
    "reload keeps conversation history in drawer",
    threadAfterReload.length === 4 && /Conversation history/i.test(drawerAfterReload) && /Reply received/i.test(drawerAfterReload) && /Your reply/i.test(drawerAfterReload),
    `${threadAfterReload.length} msg`,
  );

  ok("zero browser console/page errors during full lifecycle", errors.length === 0, errors.slice(0, 3).join(" | "));

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  ws.close(); child.kill("SIGKILL");
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error("SIGNALCUT E2E FAILED:", e); process.exit(1); });
