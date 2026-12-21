#!/usr/bin/env node
// Real end-to-end flow in headless Chromium against the live Fireworks API.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = (process.env.SALVO_BASE || "http://localhost:3000").replace(/\/$/, "");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, pass, extra = "") => {
  results.push({ name, pass });
  console.log(`${pass ? "ok" : "NOT OK"} - ${name}${extra ? " :: " + extra : ""}`);
};

async function main() {
  const port = 9800 + Math.floor(Math.random() * 90);
  const dir = mkdtempSync(join(tmpdir(), "salvo-live-e2e-"));
  const child = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`,
    "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--disable-extensions", "--mute-audio", "about:blank",
  ], { stdio: "ignore" });
  let version = null;
  const start = Date.now();
  while (Date.now() - start < 15000) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { version = await r.json(); break; } } catch {}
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
  const goto = async (path) => { await S("Page.navigate", { url: BASE + path }); await sleep(1100); };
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

  const email = `live-${Date.now()}@test.dev`;
  const offer = "I rebuild local HVAC & plumbing websites with instant online booking, SMS missed-call text-back, and automated estimate follow-ups.";
  const domains = ["applewoodfixit.com", "cooperclimatecontrol.com", "roto-rooter.com", "does-not-exist-salvo-9999.xyz"];

  // 1) Landing → /app redirects to /login when logged out
  await goto("/");
  await ev(`document.querySelector('a[href="/app"]')?.click()`);
  await sleep(1000);
  ok("landing Open Workspace → /login (protected)", (await ev(`location.pathname`)) === "/login");

  // 2) Register
  await setInput("#auth-name", "Live E2E Founder");
  await setInput("#auth-email", email);
  await setInput("#auth-password", "password123");
  await setInput("#auth-confirm", "password123");
  await clickText("button", "Create account & continue");
  await waitFor(`document.body.innerText.includes("Save your recovery code")`, 6000, "recovery panel");
  const recoveryCode = await ev(`(document.body.innerText.match(/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/) || [null])[0]`);
  ok("register shows recovery code", Boolean(recoveryCode), recoveryCode ?? "");
  await clickText("button", "I've saved it — open workspace");
  await waitFor(`location.pathname === "/app"`, 6000, "/app after register");
  await waitFor(`!!document.querySelector("#workspace-name")`, 5000, "create workspace dialog");
  await setInput("#workspace-name", "Live E2E Workspace");
  await clickText("button", "Create workspace");
  await waitFor(`!!document.querySelector('[aria-label="Batch setup form"]')`, 5000, "setup form auto-open");
  const wsNameShown = await ev(`document.body.innerText.includes("Live E2E Workspace")`);
  ok("register → create workspace → setup form auto-open", wsNameShown);

  // 3) Fill setup form and run a live batch
  await setInput("#setup-offer", offer);
  await setInput("#setup-persona", "Owner / General Manager");
  await setInput("#setup-domains", domains.join("\n"));
  await sleep(400);
  const btnText = await ev(`Array.from(document.querySelectorAll('[aria-label="Batch setup form"] button')).map(b=>b.innerText).find(t=>t.includes("Research These")) || ""`);
  ok("setup form shows live count", btnText.includes("Research These 4 Live"), btnText.trim());
  const batchStart = Date.now();
  await clickText("button", "Research These 4 Live");
  await waitFor(`(() => { const w = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}"); return (w.savedBatches || []).length >= 1; })()`, 45000, "batch saved");
  await sleep(1200);
  const batchMs = Date.now() - batchStart;
  const batchInfo = await ev(`(() => {
    const w = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1"));
    const b = w.savedBatches[0];
    return {
      rows: b.rows.map(r => ({ d: r.domain, s: r.status, v: r.verdict, score: r.icpScore, sigs: r.signals.length, err: r.crawlErrorReason || r.errorMessage || "" })),
      elapsedMs: b.elapsedMs, model: b.model, verdict: b.verdict ? { c: b.verdict.contactFirst.length, s: b.verdict.skipList.length } : null,
      accountsOnCanvas: document.querySelectorAll("[data-canvas-node='account']").length,
    };
  })()`);
  const doneRows = batchInfo.rows.filter((r) => r.s === "done");
  const blockedRows = batchInfo.rows.filter((r) => r.s === "blocked" || r.s === "error");
  const doneCount = doneRows.length;
  const blockedCount = blockedRows.length;
  ok("live batch completed (>=2 done, >=1 blocked)", doneCount >= 2 && blockedCount >= 1, `done=${doneCount} blocked=${blockedCount} · total ${batchMs}ms · batch ${batchInfo.elapsedMs}ms · model ${batchInfo.model}`);
  ok("grounded signals present on done rows", doneRows.every((r) => r.sigs >= 1), doneRows.map((r) => `${r.d}:${r.v}:${r.score}:${r.sigs}`).join(" "));
  ok("verdict synthesized", Boolean(batchInfo.verdict && batchInfo.verdict.c >= 1), JSON.stringify(batchInfo.verdict));
  ok("canvas renders done accounts", batchInfo.accountsOnCanvas === doneCount, `${batchInfo.accountsOnCanvas} vs ${doneCount}`);

  // 4) Canvas account drawer + status chain
  await ev(`document.querySelector("[data-account-node] button")?.click()`);
  await sleep(600);
  const drawerOpen = await ev(`!!document.querySelector('[role="dialog"]') && document.body.innerText.includes("3-TOUCH OUTREACH")`);
  ok("account drawer opens on canvas", drawerOpen);
  const contactedOk = await ev(`(() => { const b = document.querySelector('button[aria-label^="Mark "][aria-label$=" as contacted"]'); if (!b) return false; b.click(); return true; })()`);
  await sleep(500);
  const storedOutcome = await ev(`Object.values(JSON.parse(localStorage.getItem("salvo_angle_memory_v1") || '{"outcomes":{}}').outcomes)[0]?.status ?? null`);
  ok("status chain persists Contacted", contactedOk && storedOutcome === "contacted", String(storedOutcome));
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await sleep(300);

  // 5) Re-angle on canvas (Cost & Margin)
  const beforeBody = await ev(`JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches[0].rows.find(r=>r.status==="done")?.emailBody ?? ""`);
  const reangleStart = Date.now();
  const reangleClicked = await ev(`(() => { const b = document.querySelector('button[aria-label="Re-angle all drafts to Cost & Margin"]'); if (!b) return false; b.click(); return true; })()`);
  await waitFor(`document.querySelector('button[aria-label="Re-angle all drafts to Cost & Margin"]')?.getAttribute("aria-pressed") === "true"`, 30000, "reangle done");
  const reangleMs = Date.now() - reangleStart;
  const afterBody = await ev(`JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches[0].rows.find(r=>r.status==="done")?.emailBody ?? ""`);
  ok("re-angle rewrites drafts", reangleClicked && afterBody.length > 0 && afterBody !== beforeBody, `${reangleMs}ms`);

  // 6) Sections: blocked-row manual recovery
  await ev(`document.querySelector('[data-view-toggle="sections"]')?.click()`);
  await sleep(700);
  await ev(`document.getElementById("results")?.scrollIntoView({ block: "start" })`);
  await sleep(500);
  await ev(`document.querySelector('[data-account-node="does-not-exist-salvo-9999.xyz"]')?.click()`);
  await sleep(600);
  const blockedPanel = await ev(`document.body.innerText.includes("Automated crawl blocked on this domain") || document.body.innerText.includes("Row generation failed")`);
  ok("blocked row opens recovery panel", blockedPanel);
  const recoveryStart = Date.now();
  await ev(`(() => {
    const ta = Array.from(document.querySelectorAll("textarea")).find(t => (t.placeholder || "").includes("Paste what"));
    if (!ta) return false;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(ta, "Local HVAC company in Austin with a simple website and no online booking.");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
  await sleep(400);
  await clickText("button", "Judge & Draft From Note");
  await waitFor(`(() => { const w = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1") || "{}"); const b = (w.savedBatches||[])[0]; const r = b?.rows.find(x=>x.domain==="does-not-exist-salvo-9999.xyz"); return r && r.status === "done"; })()`, 30000, "manual recovery row done");
  const recoveryMs = Date.now() - recoveryStart;
  const recovered = await ev(`(() => { const b = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches[0]; const r = b.rows.find(x=>x.domain==="does-not-exist-salvo-9999.xyz"); return { status: r.status, verdict: r.verdict, sigs: r.signals.length }; })()`);
  ok("blocked row recovered from manual note", recovered.status === "done", `${recoveryMs}ms · ${JSON.stringify(recovered)}`);

  // 7) Export CSV from sections results
  await ev(`(() => { window.__blob = null; window.__dl = null; URL.createObjectURL = (b) => { window.__blob = b; return "blob:test"; }; URL.revokeObjectURL = () => {}; HTMLAnchorElement.prototype.click = function(){ window.__dl = { download: this.download }; }; })()`);
  await clickText("button", "Export CSV");
  await sleep(500);
  const skipDomains = batchInfo.rows.filter((r) => r.s === "done" && r.v === "skip").map((r) => r.d);
  const csv = await ev(`(async () => { const text = window.__blob ? await window.__blob.text() : ""; return { text, len: text.length, headers: text.split("\\r\\n")[0] ?? "", markers: text.includes("[[sig:") }; })()`);
  const hasSkip = skipDomains.some((d) => csv.text.includes(d));
  ok("CSV export valid (No Skips, no markers)", csv.len > 100 && csv.headers.includes("weekly_slot") && !hasSkip && !csv.markers, `bytes ${csv.len} skips=${skipDomains.join(",")}`);

  // 8) Reload persists session + saved batch
  await S("Page.reload"); await sleep(1600);
  const reloaded = await ev(`({ path: location.pathname, header: document.querySelector("header")?.innerText ?? "", accounts: document.querySelectorAll("[data-canvas-node='account']").length })`);
  ok("reload keeps session + loads saved batch on canvas", reloaded.path === "/app" && reloaded.header.includes("Live E2E Founder") && reloaded.accounts === doneCount + 1, `accounts=${reloaded.accounts}`);

  // 9) Sign out → sign in restores account data
  await ev(`document.querySelector('button[aria-label="Sign out"]')?.click()`);
  await sleep(900);
  await clickText("button", "Sign in", true);
  await sleep(300);
  await setInput("#auth-email", email);
  await setInput("#auth-password", "password123");
  await clickText("button", "Sign in to workspace");
  await waitFor(`location.pathname === "/app"`, 6000, "/app after login");
  await sleep(1200);
  const afterLogin = await ev(`({ header: document.querySelector("header")?.innerText ?? "", accounts: document.querySelectorAll("[data-canvas-node='account']").length, batches: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").savedBatches?.length ?? 0 })`);
  ok("sign-in restores account data", afterLogin.header.includes("Live E2E Founder") && afterLogin.accounts === doneCount + 1 && afterLogin.batches === 1, `accounts=${afterLogin.accounts} batches=${afterLogin.batches}`);

  ok("zero browser console/page errors during live flow", errors.length === 0, errors.slice(0, 3).join(" | "));

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  ws.close(); child.kill("SIGKILL");
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error("LIVE E2E FAILED:", e); process.exit(1); });
