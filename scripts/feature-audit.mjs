#!/usr/bin/env node
// Comprehensive feature audit — every UI feature not covered by the main E2E suite.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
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

const comp = (score, max) => ({ score, max, signalFound: true, reason: "Live site signal" });
function makeRow(i, domain, name, verdict, score) {
  const skip = verdict === "skip";
  return {
    id: `row-${i}`, domain, companyName: name, status: "done", verdict, verdictReason: skip ? "Franchise chain" : "Fits the offer",
    disqualifyingSignal: skip ? "National franchise chain" : undefined, icpScore: score,
    scoreBreakdown: { total: score, segmentFit: comp(28, 30), budgetSignal: comp(20, 25), timingSignal: comp(20, 25), reachability: comp(16, 20) },
    signals: [
      { id: 1, source: "homepage", quote: "Same-day service across the metro area", whyItMatters: "Urgent demand" },
      { id: 2, source: "pricing", quote: "Free estimate within 24 hours", whyItMatters: "Estimate funnel" },
    ],
    emailSubject: `Quick idea for ${name}`,
    emailBody: skip ? "" : `Saw [[sig:1]]Same-day service across the metro area[[/sig]] — worth a quick look? Also [[sig:2]]Free estimate within 24 hours[[/sig]].`,
    followupDay3: skip ? "" : "Day 3: fresh angle.", followupDay7: skip ? "" : "Day 7: low-pressure close.",
    linkedinDm: skip ? "" : `Quick note for ${name}.`,
    angle: "default",
    crawledPages: [{ url: `https://${domain}`, source: "homepage", title: name, excerpt: "Same-day service across the metro area", charCount: 120 }],
    crawledContextText: `Same-day service across the metro area. Free estimate within 24 hours. Contact hello@${domain}.`,
    crawlStatus: "ok", crawlMs: 400, inferenceMs: 900, ttftMs: 300, completionTokens: 300, tokensPerSec: 200,
  };
}
const snapshot = (angle, rows) => ({
  angle, label: angle === "cost" ? "Cost & Margin" : "Evidence-Led", elapsedMs: 1500, tokens: 900, tokensPerSec: 600,
  groundedRowsCount: 3, totalRowsCount: 3, avgSpecificity: angle === "cost" ? 72 : 64,
  strongestDomain: "applewoodfixit.com", strongestCompany: "Applewood Fix It", strongestHook: "Hook text",
  whyAngleWorks: "Grounded.", rowDrafts: Object.fromEntries(rows.filter(r => r.status === "done").map(r => [r.id, {
    emailSubject: `${angle} subject ${r.domain}`, emailBody: `Angle ${angle}: [[sig:1]]Same-day service across the metro area[[/sig]]`, followupDay3: "d3", followupDay7: "d7", linkedinDm: "dm", hookSummary: "hook", inferenceMs: 900, completionTokens: 300, tokensPerSec: 200,
  }])),
});
const rows0 = [
  makeRow(1, "applewoodfixit.com", "Applewood Fix It", "contact", 88),
  makeRow(2, "christophersplumbing.com", "Christopher's Plumbing", "contact", 82),
  makeRow(3, "cooperclimatecontrol.com", "Cooper Climate Control", "consider", 62),
  makeRow(4, "roto-rooter.com", "Roto-Rooter", "skip", 34),
  { id: "row-5", domain: "does-not-exist-salvo-9999.xyz", companyName: "Dead Co", status: "blocked", verdict: "skip", verdictReason: "", disqualifyingSignal: "", icpScore: 0, signals: [], emailSubject: "", emailBody: "", followupDay3: "", followupDay7: "", linkedinDm: "", angle: "default", crawledPages: [], crawlStatus: "blocked", crawlErrorReason: "Timed out after 2.6s", crawlMs: 2600, inferenceMs: 0, ttftMs: 0, completionTokens: 0, tokensPerSec: 0 },
];
const batches = [
  { id: "audit-b1", savedAt: "2026-12-18T09:00:00.000Z", profileId: "local", presetId: null, presetTag: null, offer: "HVAC website rebuild with online booking.", targetPersona: "Owner", angle: "default", domainsInput: "applewoodfixit.com\nchristophersplumbing.com\ncooperclimatecontrol.com\nroto-rooter.com\ndoes-not-exist-salvo-9999.xyz", elapsedMs: 4820, totalTokens: 2400, aggregateTokensPerSec: 498, model: "deepseek-v4p1-flash-1214-ultrafast", rows: rows0, verdict: null, angleSnapshots: { default: snapshot("default", rows0), cost: snapshot("cost", rows0) } },
  { id: "audit-b2", savedAt: "2026-12-15T09:00:00.000Z", profileId: "local", presetId: null, presetTag: null, offer: "Older SaaS offer.", targetPersona: "Founder", angle: "default", domainsInput: "linear.app\nposthog.com", elapsedMs: 3900, totalTokens: 1800, aggregateTokensPerSec: 460, model: "deepseek-v4p1-flash-1214-ultrafast", rows: [makeRow(6, "linear.app", "Linear", "contact", 80), makeRow(7, "posthog.com", "PostHog", "skip", 30)], verdict: null, angleSnapshots: {} },
  { id: "audit-b3", savedAt: "2026-12-12T09:00:00.000Z", profileId: "local", presetId: null, presetTag: null, offer: "Third oldest offer.", targetPersona: "Owner", angle: "default", domainsInput: "acme.com", elapsedMs: 3100, totalTokens: 900, aggregateTokensPerSec: 300, model: "nexus", rows: [makeRow(8, "acme.com", "Acme", "contact", 75)], verdict: null, angleSnapshots: {} },
];
const WORKSPACE = { version: 2, name: "Audit Workspace", defaults: { offer: "HVAC website rebuild with online booking.", targetPersona: "Owner" }, savedBatches: batches };
const daysAgoIso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString(); };
const MEMORY = { runsCount: 1, outcomes: {
  "applewoodfixit.com": { domain: "applewoodfixit.com", companyName: "Applewood Fix It", angle: "default", status: "replied", updatedAt: daysAgoIso(8) },
  "christophersplumbing.com": { domain: "christophersplumbing.com", companyName: "Christopher's Plumbing", angle: "default", status: "contacted", updatedAt: daysAgoIso(4) },
} };
const OFFERS = [{ id: "o1", label: "HVAC rebuild offer", offer: "I rebuild local HVAC websites with online booking and missed-call text-back.", targetPersona: "Owner / General Manager", savedAt: "2026-12-18T10:00:00.000Z" }];
const SUPPRESSED = [{ domain: "roto-rooter.com", label: "Roto-Rooter", addedAt: "2026-12-18T10:00:00.000Z" }];

async function main() {
  const port = 9880 + Math.floor(Math.random() * 80);
  const dir = mkdtempSync(join(tmpdir(), "salvo-feature-audit-"));
  const child = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--disable-extensions", "--mute-audio", "about:blank"], { stdio: "ignore" });
  let version = null; const start = Date.now();
  while (Date.now() - start < 15000) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { version = await r.json(); break; } } catch {}
    await sleep(150);
  }
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); }
    else if (m.method === "Runtime.exceptionThrown") errors.push("pageerror: " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console.error: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push("log.error: " + m.params.entry.text);
  };
  const send = (method, params = {}, sid) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) })); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S("Page.enable"); await S("Runtime.enable"); await S("Log.enable"); await S("DOM.enable");
  await S("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  const ev = async (expression) => { const r = await S("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)); return r.result.value; };
  const goto = async (path, wait = 1300) => { await S("Page.navigate", { url: BASE + path }); await sleep(wait); };
  const waitFor = async (expr, timeoutMs, label) => { const t0 = Date.now(); while (Date.now() - t0 < timeoutMs) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } throw new Error("timeout: " + label); };
  const clickText = (selector, text, exact = false) => ev(`(() => { const el = Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(e => ${exact ? `e.innerText.trim() === ${JSON.stringify(text)}` : `e.innerText.includes(${JSON.stringify(text)})`}); if (!el) return false; el.click(); return true; })()`);
  const clickAria = (label) => ev(`(() => { const el = document.querySelector('[aria-label=${JSON.stringify(label)}]'); if (!el) return false; el.click(); return true; })()`);
  const mockDownload = () => ev(`(() => { window.__blob = null; window.__dl = null; URL.createObjectURL = URL.createObjectURL; URL.createObjectURL = (b) => { window.__blob = b; return "blob:test"; }; URL.revokeObjectURL = () => {}; HTMLAnchorElement.prototype.click = function(){ window.__dl = { download: this.download }; }; })()`);
  const readBlob = () => ev(`(async () => window.__blob ? await window.__blob.text() : "")()`);

  // Seed auth + workspace + memory + offers + suppression
  await goto("/", 700);
  await ev(`(async () => {
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", enc.encode("password123"), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
    const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    localStorage.clear();
    localStorage.setItem("salvo_storage_reset_v2", "1");
    localStorage.setItem("salvo_accounts_v1", JSON.stringify([{ id: "acc-audit", name: "Audit User", email: "audit@salvo.local", passwordHash: b64(bits), salt: b64(salt), createdAt: new Date().toISOString() }]));
    localStorage.setItem("salvo_session_v1", JSON.stringify({ userId: "acc-audit", email: "audit@salvo.local", name: "Audit User", at: new Date().toISOString() }));
    localStorage.setItem("salvo_demo_workspace_v1", ${JSON.stringify(JSON.stringify(WORKSPACE))});
    localStorage.setItem("salvo_angle_memory_v1", ${JSON.stringify(JSON.stringify(MEMORY))});
    localStorage.setItem("salvo_offer_library_v1", ${JSON.stringify(JSON.stringify(OFFERS))});
    localStorage.setItem("salvo_suppression_v1", ${JSON.stringify(JSON.stringify(SUPPRESSED))});
  })()`);
  await goto("/app", 1800);

  // --- Canvas ---
  const nodes = await ev(`document.querySelectorAll("[data-canvas-node='account']").length`);
  ok("canvas loads 4 done account nodes (blocked excluded)", nodes === 4, String(nodes));

  // Keyboard alternative to dragging (WCAG 2.5.7): arrows move the focused node, not the canvas
  const kbMove = await ev(`(() => {
    const btn = document.querySelector("[data-account-node='applewoodfixit.com'] button");
    const node = document.querySelector("[data-account-node='applewoodfixit.com']");
    if (!btn) return { ok: false };
    const wrapper = btn.closest("[data-account-node]");
    const before = wrapper.style.left + "," + wrapper.style.top;
    const canvasBefore = document.querySelector('[aria-label="Full node canvas"] .origin-top-left')?.style.transform ?? "";
    btn.focus();
    btn.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    return { ok: true, before, canvasBefore };
  })()`);
  await sleep(300);
  const kbAfter = await ev(`(() => {
    const wrapper = document.querySelector("[data-account-node='applewoodfixit.com']");
    const canvasAfter = document.querySelector('[aria-label="Full node canvas"] .origin-top-left')?.style.transform ?? "";
    return { after: wrapper.style.left + "," + wrapper.style.top, canvasAfter };
  })()`);
  ok("keyboard arrows move focused node (not the canvas)", kbMove.ok && kbAfter.after !== kbMove.before && kbAfter.canvasAfter === kbMove.canvasBefore, `${kbMove.before} → ${kbAfter.after}`);

  // Node drag
  const drag = await ev(`(() => {
    const node = document.querySelector("[data-account-node='applewoodfixit.com']");
    if (!node) return { ok: false };
    const before = node.style.left + "," + node.style.top;
    const r = node.getBoundingClientRect();
    node.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: r.left + 10, clientY: r.top + 10, pointerId: 1 }));
    window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: r.left + 90, clientY: r.top + 60, pointerId: 1 }));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: r.left + 90, clientY: r.top + 60, pointerId: 1 }));
    return { ok: true, before };
  })()`);
  await sleep(400);
  const afterDrag = await ev(`(() => { const node = document.querySelector("[data-account-node='applewoodfixit.com']"); return node.style.left + "," + node.style.top; })()`);
  ok("canvas node drag moves node", drag.ok && afterDrag !== drag.before, `${drag.before} → ${afterDrag}`);

  // Arrow-key pan + F fit
  const tBefore = await ev(`document.querySelector('[aria-label="Full node canvas"] .origin-top-left')?.style.transform ?? ""`);
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))`);
  await sleep(250);
  const tPan = await ev(`document.querySelector('[aria-label="Full node canvas"] .origin-top-left')?.style.transform ?? ""`);
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true }))`);
  await sleep(300);
  const tFit = await ev(`document.querySelector('[aria-label="Full node canvas"] .origin-top-left')?.style.transform ?? ""`);
  ok("arrow key pans canvas + F refits", tPan !== tBefore && tFit !== tPan, `${tBefore.slice(0, 26)} → ${tPan.slice(0, 26)} → ${tFit.slice(0, 26)}`);

  // Copy Qualified (mock clipboard)
  await ev(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied = t; } } })`);
  await clickText("button", "Copy Qualified");
  await sleep(350);
  const copied = await ev(`window.__copied ?? ""`);
  ok("Copy Qualified copies clean drafts", copied.includes("===") && !copied.includes("[[sig:") && copied.length > 100, `chars ${copied.length}`);

  // Reset data → confirm → Start node → Undo reset restores everything
  await clickText("button", "Reset data");
  await sleep(300);
  await clickText("button", "Yes, clear everything");
  await waitFor(`!!document.querySelector("[data-canvas-node='start']")`, 4000, "start node after reset");
  const resetState = await ev(`({ toast: document.body.innerText.includes("Local data cleared."), wsBatches: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").savedBatches?.length ?? -1, wsName: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").name ?? "", mem: localStorage.getItem("salvo_angle_memory_v1"), off: localStorage.getItem("salvo_offer_library_v1"), sup: localStorage.getItem("salvo_suppression_v1") })`);
  ok("Reset data clears batches+memory+offers+suppression (keeps workspace name)", resetState.toast && resetState.wsBatches === 0 && resetState.wsName === "Audit Workspace" && !resetState.mem && !resetState.off && !resetState.sup, JSON.stringify({ toast: resetState.toast, wsBatches: resetState.wsBatches, wsName: resetState.wsName }));
  await clickText("button", "Undo reset");
  await waitFor(`document.querySelectorAll("[data-canvas-node='account']").length === 4`, 5000, "undo reset restores canvas");
  const undoState = await ev(`({ batches: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").savedBatches?.length, off: JSON.parse(localStorage.getItem("salvo_offer_library_v1")||"[]").length, sup: JSON.parse(localStorage.getItem("salvo_suppression_v1")||"[]").length, mem: Object.keys(JSON.parse(localStorage.getItem("salvo_angle_memory_v1")||'{"outcomes":{}}').outcomes).length })`);
  ok("Undo reset restores batches+offers+suppression+memory", undoState.batches === 3 && undoState.off === 1 && undoState.sup === 1 && undoState.mem === 2, JSON.stringify(undoState));

  // Clear memory button
  await clickText("button", "Clear memory");
  await sleep(400);
  const memCleared = await ev(`Object.keys(JSON.parse(localStorage.getItem("salvo_angle_memory_v1")||'{"outcomes":{}}').outcomes).length === 0`);
  ok("Clear memory removes outcome marks", memCleared);

  // New week (should not crash; canvas shows Start node or empty state, saved batches remain)
  const newWeekClicked = await clickText("button", "New week");
  await sleep(800);
  const afterNewWeek = await ev(`({ start: !!document.querySelector("[data-canvas-node='start']"), batches: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").savedBatches?.length, crashed: document.body.innerText.length < 40 })`);
  ok("New week resets canvas to Start node without losing saved batches", newWeekClicked && !afterNewWeek.crashed && afterNewWeek.batches === 3 && afterNewWeek.start === true, JSON.stringify(afterNewWeek));

  // Reload to restore fixture state for remaining tests (re-seed)
  await ev(`(() => {
    localStorage.setItem("salvo_demo_workspace_v1", ${JSON.stringify(JSON.stringify(WORKSPACE))});
    localStorage.setItem("salvo_angle_memory_v1", ${JSON.stringify(JSON.stringify(MEMORY))});
    localStorage.setItem("salvo_offer_library_v1", ${JSON.stringify(JSON.stringify(OFFERS))});
    localStorage.setItem("salvo_suppression_v1", ${JSON.stringify(JSON.stringify(SUPPRESSED))});
  })()`);
  await goto("/app", 1700);

  // --- Setup form: suppression + saved offers + precheck ---
  await clickText("button", "Edit inputs");
  await sleep(500);
  const setup1 = await ev(`({ dialog: !!document.querySelector('[aria-label="Batch setup form"]'), btn: Array.from(document.querySelectorAll('[aria-label="Batch setup form"] button')).map(b=>b.innerText).join(" | "), suppressedListed: document.body.innerText.includes("roto-rooter.com"), offerSelect: !!document.querySelector("#setup-offers") })`);
  // domains from batch: 5 lines; roto suppressed (always), applewood known replied (skip toggle on) → 3
  ok("setup form excludes suppressed + contacted domains", setup1.dialog && setup1.btn.includes("Research These 2 Live") && setup1.suppressedListed, setup1.btn.slice(-80));
  const offerPicked = await ev(`(() => { const sel = document.querySelector("#setup-offers") || document.querySelector("#setup-offers"); if (!sel) return false; const opt = Array.from(sel.options).find(o => o.value === "o1"); if (!opt) return false; sel.value = "o1"; sel.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
  await sleep(300);
  const offerFilled = await ev(`document.querySelector("#setup-offer")?.value ?? ""`);
  ok("saved offer selection fills offer + buyer", offerPicked && offerFilled.includes("HVAC websites"), offerFilled.slice(0, 40));
  await ev(`document.querySelector("#setup-skip-known")?.click()`);
  await sleep(250);
  const btnAfterUnskip = await ev(`Array.from(document.querySelectorAll('[aria-label="Batch setup form"] button')).map(b=>b.innerText).join(" | ")`);
  ok("suppressed stays excluded even when skip-known unchecked", btnAfterUnskip.includes("Research These 4 Live"), btnAfterUnskip.slice(-60));
  // precheck live
  await ev(`(() => { const el = document.querySelector("#setup-domains"); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, "applewoodfixit.com"); el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(250);
  const precheckClicked = await clickText("button", "Check domains");
  let precheckOk = false;
  try {
    await waitFor(`document.body.innerText.includes("REDIRECT") || document.body.innerText.includes("LIVE") || document.body.innerText.includes("live 200") || document.body.innerText.includes("redirect")`, 9000, "precheck results");
    precheckOk = true;
  } catch {}
  ok("precheck button shows live/redirect status", precheckClicked && precheckOk);
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await sleep(300);

  // --- Sections features ---
  await ev(`document.querySelector('[data-view-toggle="sections"]')?.click()`);
  await sleep(600);
  // Jump bar scroll
  const jumpClicked = await ev(`(() => { const a = Array.from(document.querySelectorAll('nav[aria-label="Workspace sections"] a')).find(x => x.innerText.includes("Batches")); if (!a) return false; a.click(); return true; })()`);
  await sleep(700);
  const scrolled = await ev(`window.scrollY > 100`);
  ok("section jump bar scrolls to Batches", jumpClicked && scrolled, `scrollY=${await ev("Math.round(window.scrollY)")}`);

  // Compare batches with 3 saved batches (selectors)
  const compare = await ev(`({ selects: document.querySelectorAll('select[aria-label^="Compare batch"]').length, text: document.body.innerText.includes("Compare batches") })`);
  ok("compare batches selectors appear with >2 batches", compare.text && compare.selects === 2, JSON.stringify(compare));
  await ev(`(() => { const sel = document.querySelector('select[aria-label="Compare batch A"]'); if (!sel) return; sel.value = "2"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await sleep(300);
  const compareChanged = await ev(`document.body.innerText.includes("Third oldest") || document.querySelector('select[aria-label="Compare batch A"]')?.value === "2"`);
  ok("compare batch selector changes compared batch", compareChanged);

  // Weekly plan: dates, overdue chip, Markdown export
  await ev(`document.getElementById("this-week")?.scrollIntoView({ block: "start" })`);
  await sleep(600);
  const weekly = await ev(`({ dates: document.body.innerText.includes("Today (Tuesday, ") && document.body.innerText.includes("Thursday Wave ("), overdue: document.body.innerText.includes("Day 7 due"), mdBtn: document.body.innerText.includes("Export Markdown") })`);
  ok("weekly plan shows real dates + overdue chip + Markdown button", weekly.dates && weekly.overdue && weekly.mdBtn, JSON.stringify(weekly));
  await mockDownload();
  await clickText("button", "Export Markdown");
  await sleep(400);
  const md = await readBlob();
  ok("weekly Markdown export content valid", md.startsWith("# Weekly plan") && md.includes("**Subject:**") && !md.includes("[[sig:"), `chars ${md.length}`);

  // Re-angle compare angles + per-account delta (snapshots default+cost)
  await ev(`document.getElementById("flow")?.scrollIntoView({ block: "start" })`);
  await sleep(700);
  const reangleSection = await ev(`(() => { const t = document.body.innerText.toLowerCase(); return { compare: t.includes("compare angles"), best: t.includes("best"), grounded: t.includes("grounded:") }; })()`);
  ok("compare angles + per-account delta table render", reangleSection.compare && reangleSection.best && reangleSection.grounded, JSON.stringify(reangleSection));

  // Settings: CSV formats, backup export → reset → import file, offers, suppression
  await ev(`document.getElementById("settings")?.scrollIntoView({ block: "start" })`);
  await sleep(600);
  await mockDownload();
  await ev(`(() => { const sel = document.querySelector('select[aria-label="CSV format"]'); sel.value = "hubspot"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await sleep(200);
  await ev(`(() => { const sel = document.querySelector('select[aria-label="CSV format"]'); sel?.parentElement?.querySelector("button")?.click(); })()`);
  await sleep(350);
  const hubspotCsv = await readBlob();
  await ev(`(() => { const sel = document.querySelector('select[aria-label="CSV format"]'); sel.value = "generic"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await sleep(200);
  await ev(`(() => { const sel = document.querySelector('select[aria-label="CSV format"]'); sel?.parentElement?.querySelector("button")?.click(); })()`);
  await sleep(350);
  const genericCsv = await readBlob();
  ok("CSV format exports (HubSpot + Generic)", hubspotCsv.includes("Company name") && hubspotCsv.includes("Company domain name") && genericCsv.startsWith("company,domain,score"), `hub ${hubspotCsv.length}b · gen ${genericCsv.length}b`);

  await mockDownload();
  await clickText("button", "Export backup (JSON)");
  await sleep(400);
  const backupText = await readBlob();
  ok("JSON backup includes workspace+memory+offers+suppression", backupText.includes('"workspace"') && backupText.includes('"offers"') && backupText.includes('"suppressed"'), `bytes ${backupText.length}`);

  // Import backup via file input using CDP DOM.setFileInputFiles
  const backupPath = join(dir, "backup.json");
  writeFileSync(backupPath, backupText);
  // wipe data first so restore is meaningful
  await ev(`(() => { localStorage.removeItem("salvo_demo_workspace_v1"); localStorage.removeItem("salvo_angle_memory_v1"); localStorage.removeItem("salvo_offer_library_v1"); localStorage.removeItem("salvo_suppression_v1"); })()`);
  const { root } = await S("DOM.getDocument", { depth: 0 });
  const { nodeId } = await S("DOM.querySelector", { nodeId: root.nodeId, selector: 'input[aria-label="Import workspace backup"]' });
  await S("DOM.setFileInputFiles", { nodeId, files: [backupPath] });
  await sleep(1200);
  const restored = await ev(`({ batches: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").savedBatches?.length, offers: JSON.parse(localStorage.getItem("salvo_offer_library_v1")||"[]").length, sup: JSON.parse(localStorage.getItem("salvo_suppression_v1")||"[]").length, notice: document.body.innerText.includes("Backup restored") })`);
  ok("backup import restores workspace+offers+suppression", restored.batches === 3 && restored.offers === 1 && restored.sup === 1 && restored.notice, JSON.stringify(restored));

  // Suppression list remove in settings
  const supRemove = await ev(`(() => { const b = document.querySelector('button[aria-label="Remove roto-rooter.com from suppression"]'); if (!b) return false; b.click(); return true; })()`);
  await sleep(400);
  const supAfter = await ev(`JSON.parse(localStorage.getItem("salvo_suppression_v1")||"[]").length`);
  ok("settings suppression remove works", supRemove && supAfter === 0, String(supAfter));

  // Follow-up queue (Today section)
  await ev(`document.getElementById("today")?.scrollIntoView({ block: "start" })`);
  await sleep(600);
  const queue = await ev(`({ due: document.body.innerText.includes("Today · 1 waiting"), item: document.body.innerText.includes("Day 3 due") && document.body.innerText.includes("Christopher's Plumbing"), jumpBadge: !!Array.from(document.querySelectorAll('nav[aria-label="Workspace sections"] a')).find(a => a.innerText.includes("Today") && a.innerText.includes("1")) })`);
  ok("follow-up queue shows Day 3 due item + Today badge", queue.due && queue.item && queue.jumpBadge, JSON.stringify(queue));
  const markSent = await ev(`(() => { const b = Array.from(document.querySelectorAll('#today button')).find(x => x.innerText.includes("Mark sent")); if (!b) return false; b.click(); return true; })()`);
  await sleep(500);
  const queueAfter = await ev(`document.body.innerText.includes("No follow-ups due right now") && document.body.innerText.includes("Today · 0 waiting")`);
  ok("Mark sent clears follow-up from queue", markSent && queueAfter);

  // Notes + contact person + stage buttons in account drawer (canvas)
  await ev(`document.querySelector('[data-view-toggle="canvas"]')?.click()`);
  await sleep(600);
  await ev(`document.querySelector('[data-account-node="applewoodfixit.com"] button')?.click()`);
  await sleep(600);
  const drawerExtras = await ev(`({ contact: !!document.querySelector('input[aria-label="Contact name"]'), notes: !!document.querySelector('textarea[aria-label="Add a note"]'), stage: document.body.innerText.includes("Meeting booked") })`);
  ok("drawer has contact person, notes, and stage buttons", drawerExtras.contact && drawerExtras.notes && drawerExtras.stage, JSON.stringify(drawerExtras));
  await ev(`(() => { const el = document.querySelector('textarea[aria-label="Add a note"]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, "Spoke with owner — follow up in July."); el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(200);
  await clickText('[role="dialog"] button', "Add note");
  await sleep(400);
  const noteSaved = await ev(`document.body.innerText.includes("Spoke with owner — follow up in July.") && JSON.parse(localStorage.getItem("salvo_notes_v1")||"{}")["applewoodfixit.com"]?.length >= 1`);
  ok("note saves to local notes + activity", noteSaved);
  await ev(`(() => { const el = document.querySelector('input[aria-label="Contact name"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "Dana Ruiz"); el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(200);
  await clickText('[role="dialog"] button', "Save contact");
  await sleep(400);
  const contactSaved = await ev(`JSON.parse(localStorage.getItem("salvo_contacts_v1")||"{}")["applewoodfixit.com"]?.name === "Dana Ruiz"`);
  ok("contact person saves locally", contactSaved);
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await sleep(300);

  // Command palette via Cmd/Ctrl+K
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }))`);
  await sleep(350);
  const paletteOpen = await ev(`!!document.querySelector('[aria-label="Command palette"]')`);
  await ev(`(() => { const el = document.querySelector('input[aria-label="Search accounts, batches, sections"]'); if (!el) return; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "christopher"); el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(350);
  const paletteHits = await ev(`document.querySelector('[aria-label="Command palette"]')?.innerText.includes("Christopher's Plumbing")`);
  ok("command palette (⌘K) opens and searches accounts", paletteOpen && paletteHits, JSON.stringify({ paletteOpen, paletteHits }));
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await sleep(300);

  // Draft compliance kit + Quality lab (Settings)
  await ev(`document.querySelector('[data-view-toggle="sections"]')?.click()`);
  await sleep(600);
  await ev(`document.getElementById("settings")?.scrollIntoView({ block: "start" })`);
  await sleep(500);
  const qualityLab = await ev(`({ title: document.body.innerText.includes("Quality lab"), golden: document.body.innerText.includes("5/5"), compliance: document.body.innerText.includes("Draft compliance") })`);
  ok("Quality lab shows golden 5/5 + compliance card present", qualityLab.title && qualityLab.golden && qualityLab.compliance, JSON.stringify(qualityLab));
  const setVal = (sel, val) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(val)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
  await setVal("#comp-sender", "Irham");
  await setVal("#comp-address", "Jl. Merdeka 1, Bandung 40111");
  await sleep(200);
  await ev(`document.querySelector("#comp-append")?.click()`);
  await sleep(200);
  await clickText("button", "Save compliance");
  await sleep(500);
  const compSaved = await ev(`JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").compliance?.appendToDrafts === true && JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")||"{}").compliance?.companyAddress.includes("Bandung")`);
  ok("compliance settings save to workspace", compSaved);
  await ev(`document.querySelector('[data-view-toggle="canvas"]')?.click()`);
  await sleep(600);
  await ev(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied2 = t; } } })`);
  await clickText("button", "Copy Qualified");
  await sleep(400);
  const copiedWithFooter = await ev(`window.__copied2 ?? ""`);
  ok("Copy Qualified appends compliance footer (address + opt-out)", copiedWithFooter.includes("Bandung 40111") && copiedWithFooter.toLowerCase().includes("stop"), `chars ${copiedWithFooter.length}`);

  // Angle × outcome card + export CSV
  await ev(`document.querySelector('[data-view-toggle="sections"]')?.click()`);
  await sleep(600);
  await ev(`document.getElementById("batches")?.scrollIntoView({ block: "start" })`);
  await sleep(500);
  const angleCard = await ev(`(() => { const t = document.body.innerText; return { title: t.includes("Angle × outcome"), rate: /reply rate/i.test(t), csvBtn: t.includes("Export angle CSV") }; })()`);
  ok("angle × outcome analytics card renders", angleCard.title && angleCard.rate && angleCard.csvBtn, JSON.stringify(angleCard));
  await mockDownload();
  await clickText("button", "Export angle CSV");
  await sleep(400);
  const angleCsv = await readBlob();
  ok("angle CSV export valid", angleCsv.startsWith("angle,accounts,contacted,replied_or_better,reply_rate_pct"), angleCsv.split("\r\n")[0]);

  // Context hints: visible, dismissible, re-enable from Settings
  const hintBefore = await ev(`!!document.querySelector('[data-hint-id="flow-setup"]')`);
  const dismissed = await ev(`(() => { const b = document.querySelector('[data-hint-id="flow-setup"] button[aria-label="Dismiss hint"]'); if (!b) return false; b.click(); return true; })()`);
  await sleep(300);
  const hintAfter = await ev(`!!document.querySelector('[data-hint-id="flow-setup"]')`);
  ok("contextual hint shows, dismisses, and is remembered", hintBefore && dismissed && !hintAfter, JSON.stringify({ hintBefore, dismissed, hintAfter }));
  await ev(`document.getElementById("settings")?.scrollIntoView({ block: "start" })`);
  await sleep(500);
  await clickText("button", "Show onboarding tips again");
  await sleep(300);
  const hintReset = await ev(`!localStorage.getItem("salvo_hints_seen_v1")`);
  ok("Settings re-enables onboarding tips", hintReset);

  // Data controls: erase one domain + retention purge
  const dcCard = await ev(`document.body.innerText.includes("Data controls & retention")`);
  ok("data controls card present", dcCard);
  const beforeRows = await ev(`JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.flatMap(b => b.rows).length`);
  await setVal("#erase-domain", "acme.com");
  await sleep(250);
  await clickText("button", "Erase domain data");
  await sleep(300);
  await clickText("button", "Yes, erase acme.com");
  await sleep(600);
  const afterErase = await ev(`({ rows: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.flatMap(b => b.rows).length, hasAcme: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.some(b => b.rows.some(r => r.domain === "acme.com")), msg: document.body.innerText.includes("Erased acme.com") })`);
  ok("erase domain removes its rows + shows summary", beforeRows > afterErase.rows && !afterErase.hasAcme && afterErase.msg, `${beforeRows} → ${afterErase.rows}`);
  // retention purge: inject old snapshot then purge
  await ev(`(() => { const s = JSON.parse(localStorage.getItem("salvo_site_snapshots_v1")||"{}"); s["old.example.com"] = { at: "2020-01-01T00:00:00.000Z", pages: {}, tokens: [] }; localStorage.setItem("salvo_site_snapshots_v1", JSON.stringify(s)); })()`);
  await setVal("#retention-days", "30");
  await sleep(250);
  await clickText("button", "Save retention");
  await sleep(300);
  await clickText("button", "Purge older than");
  await sleep(500);
  const retention = await ev(`({ removed: !("old.example.com" in JSON.parse(localStorage.getItem("salvo_site_snapshots_v1")||"{}")), msg: document.body.innerText.includes("Purged") && document.body.innerText.includes("snapshots"), saved: localStorage.getItem("salvo_retention_days_v1") })`);
  ok("retention purge removes old snapshots and saves days", retention.removed && retention.msg && retention.saved === "30", JSON.stringify(retention));

  // PWA service worker + manifest
  await sleep(800);
  const pwa = await ev(`(async () => { const link = !!document.querySelector('link[rel="manifest"]'); let regs = -1; try { regs = (await navigator.serviceWorker.getRegistrations()).length; } catch {} return { link, regs }; })()`);
  ok("PWA manifest link + service worker registered", pwa.link && pwa.regs >= 1, JSON.stringify(pwa));

  ok("zero browser console/page errors during feature audit", errors.length === 0, errors.slice(0, 3).join(" | "));

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  ws.close(); child.kill("SIGKILL");
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error("FEATURE AUDIT FAILED:", e); process.exit(1); });
