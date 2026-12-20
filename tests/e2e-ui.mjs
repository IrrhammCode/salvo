#!/usr/bin/env node
/**
 * Repeatable headless-Chromium E2E + regression suite for Salvo.
 *
 * Usage:
 *   pnpm build && pnpm test:e2e
 *
 * - Boots `next start` on an isolated port (3099) if no server is reachable
 *   (set SALVO_E2E_BASE to point at an already-running server instead).
 * - Launches Chrome/Chromium headless with CDP (no Playwright dependency).
 * - Covers `/`, `/login`, `/app` (all 4 tabs), cold-visit empty states,
 *   populated saved-batch reopen, [[sig:N]] click-to-pin, Weekly Plan outcome
 *   logging + reload persistence, Demo Profile switching & clear-all-data,
 *   plus strict 0 console errors / 0 page errors / 0 horizontal overflow at
 *   1440×900, 1280×800 and 375×812 across every route and tab.
 */

import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER_PORT = Number(process.env.SALVO_E2E_PORT || 3099);
const BASE = (process.env.SALVO_E2E_BASE || `http://localhost:${SERVER_PORT}`).replace(/\/$/, "");
const SCREENSHOT_DIR = join(ROOT, ".qa-screenshots");

const VIEWPORTS = [
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1280x800", width: 1280, height: 800 },
  { name: "375x812", width: 375, height: 812 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function isServerUp() {
  try {
    const res = await fetch(`${BASE}/api/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServer() {
  if (await isServerUp()) return null;
  if (!existsSync(join(ROOT, ".next", "BUILD_ID"))) {
    console.log("No production build found — running `pnpm build` first…");
    execFileSync("pnpm", ["build"], { cwd: ROOT, stdio: "inherit" });
  }
  const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(SERVER_PORT)], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(SERVER_PORT), UV_THREADPOOL_SIZE: "16" },
    stdio: "ignore",
    detached: true,
  });
  const start = Date.now();
  while (Date.now() - start < 40000) {
    if (await isServerUp()) return child;
    await sleep(250);
  }
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {}
  throw new Error(`Server did not become ready on ${BASE} within 40s`);
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error(
    "No Chrome/Chromium binary found. Set CHROME_PATH to run the E2E suite.",
  );
}

async function launchChrome() {
  const bin = findChrome();
  const port = 9300 + Math.floor(Math.random() * 500);
  const profileDir = mkdtempSync(join(tmpdir(), "salvo-e2e-"));
  const child = spawn(
    bin,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--disable-extensions",
      "--mute-audio",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const start = Date.now();
  let version = null;
  while (Date.now() - start < 15000) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) {
        version = await res.json();
        break;
      }
    } catch {}
    await sleep(150);
  }
  if (!version) {
    child.kill("SIGKILL");
    throw new Error("Chrome did not expose its CDP endpoint in time.");
  }
  return { child, profileDir, wsUrl: version.webSocketDebuggerUrl };
}

// ---------- CDP plumbing ----------
function createCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  const ready = new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let seq = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(JSON.stringify(msg.error)));
      else res(msg.result);
    } else {
      for (const fn of listeners) fn(msg);
    }
  };
  function send(method, params = {}, sessionId) {
    const id = ++seq;
    return new Promise((res, rej) => {
      pending.set(id, { resolve: res, reject: rej });
      ws.send(
        JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }),
      );
    });
  }
  return { ws, ready, send, listeners };
}

async function main() {
  const serverChild = await ensureServer();
  const chrome = await launchChrome();
  const cdp = createCdp(chrome.wsUrl);
  await cdp.ready;

  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const S = (method, params) => cdp.send(method, params, sessionId);
  await S("Page.enable");
  await S("Runtime.enable");
  await S("Log.enable");

  const consoleErrors = [];
  cdp.listeners.push((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      consoleErrors.push(
        "console.error: " +
          msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "),
      );
    }
    if (msg.method === "Runtime.exceptionThrown") {
      consoleErrors.push(
        "pageerror: " +
          (msg.params.exceptionDetails.exception?.description ??
            msg.params.exceptionDetails.text),
      );
    }
    if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
      consoleErrors.push(`log.error: ${msg.params.entry.text}`);
    }
  });

  async function evalJs(expression) {
    const r = await S("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) {
      throw new Error(
        "eval failed: " +
          (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text),
      );
    }
    return r.result.value;
  }

  let viewport = VIEWPORTS[1];
  async function setViewport(vp) {
    viewport = vp;
    await S("Emulation.setDeviceMetricsOverride", {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      mobile: vp.width < 500,
    });
  }

  async function goto(path, waitMs = 1100) {
    await S("Page.navigate", { url: BASE + path });
    await sleep(waitMs);
  }

  async function shot(name) {
    const r = await S("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(SCREENSHOT_DIR_SAFE(), `${name}.png`), Buffer.from(r.data, "base64"));
  }
  function SCREENSHOT_DIR_SAFE() {
    return existsSync(SCREENSHOT_DIR) ? SCREENSHOT_DIR : tmpdir();
  }

  async function clickText(selector, text, exact = false) {
    return evalJs(`(() => {
      const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      const el = els.find((e) => ${exact ? `e.innerText.trim() === ${JSON.stringify(text)}` : `e.innerText.includes(${JSON.stringify(text)})`});
      if (!el) return false;
      el.click();
      return true;
    })()`);
  }

  async function clickFirst(selector) {
    return evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.click();
      return true;
    })()`);
  }

  async function setInput(selector, value) {
    return evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
  }

  async function waitFor(expr, timeoutMs, label, pollMs = 200) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const v = await evalJs(expr);
      if (v) return v;
      await sleep(pollMs);
    }
    throw new Error(`waitFor timeout (${label}) after ${timeoutMs}ms`);
  }

  async function overflowInfo() {
    return evalJs(`({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      bodySw: document.body.scrollWidth,
      ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    })`);
  }

  // The workspace defaults to the full node canvas; sections live behind the
  // Canvas / Sections toggle. These helpers switch views and scroll.
  async function showSections() {
    await evalJs(`(() => {
      const b = document.querySelector('[data-view-toggle="sections"]');
      if (b && b.getAttribute("aria-pressed") !== "true") b.click();
    })()`);
    await sleep(300);
  }
  async function showCanvas() {
    await evalJs(`(() => {
      const b = document.querySelector('[data-view-toggle="canvas"]');
      if (b && b.getAttribute("aria-pressed") !== "true") b.click();
    })()`);
    await sleep(350);
  }
  async function openTab(tabId) {
    await showSections();
    const targets = {
      dashboard: "flow",
      researcher: "flow",
      weekly: "this-week",
      profile: "settings",
    };
    const id = targets[tabId] ?? tabId;
    await evalJs(`document.getElementById(${JSON.stringify(id)})?.scrollIntoView({ block: "start" })`);
    await sleep(350);
  }

  async function seedAuth(email = "e2e@salvo.local", name = "E2E Founder", password = "password123") {
    await evalJs(`(async () => {
      const enc = new TextEncoder();
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await crypto.subtle.importKey("raw", enc.encode(${JSON.stringify(password)}), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
      const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
      const accounts = [{ id: "acc-e2e", name: ${JSON.stringify(name)}, email: ${JSON.stringify(email)}, passwordHash: b64(bits), salt: b64(salt), createdAt: new Date().toISOString() }];
      localStorage.setItem("salvo_accounts_v1", JSON.stringify(accounts));
      localStorage.setItem("salvo_session_v1", JSON.stringify({ userId: "acc-e2e", email: ${JSON.stringify(email)}, name: ${JSON.stringify(name)}, at: new Date().toISOString() }));
    })()`);
  }

  async function clearAuth() {
    await evalJs(`localStorage.removeItem("salvo_session_v1")`);
  }

  async function clearStorage() {
    await goto("/", 600);
    await evalJs(`localStorage.clear(); localStorage.setItem("salvo_storage_reset_v2", "1");`);
    await seedAuth();
  }

  // ---------- Fixture ----------
  function makeRow(i, domain, name, verdict, score, angle = "default") {
    const comp = (s, max) => ({ score: s, max, signalFound: true, reason: "Live site signal" });
    const isSkip = verdict === "skip";
    return {
      id: `row-${i}`,
      domain,
      companyName: name,
      status: "done",
      verdict,
      verdictReason: isSkip
        ? "National franchise — local owner is not the buyer."
        : "Owner-operator with a visible online booking gap.",
      ...(isSkip
        ? { disqualifyingSignal: "National franchise with a corporate call center." }
        : {}),
      icpScore: score,
      scoreBreakdown: {
        total: score,
        segmentFit: comp(28, 30),
        budgetSignal: comp(20, 25),
        timingSignal: comp(20, 25),
        reachability: comp(16, 20),
      },
      signals: [
        {
          id: 1,
          source: "homepage",
          quote: "Same-day service across the metro area",
          whyItMatters: "Shows urgent demand and phone-first intake.",
        },
        {
          id: 2,
          source: "pricing",
          quote: "Free estimate within 24 hours",
          whyItMatters: "Shows an estimate funnel worth automating.",
        },
      ],
      emailSubject: `Quick idea for ${name}`,
      emailBody: isSkip
        ? ""
        : `Saw [[sig:1]]Same-day service across the metro area[[/sig]] — thought this could help with missed calls. Also noticed [[sig:2]]Free estimate within 24 hours[[/sig]]. Worth a quick look?`,
      followupDay3: isSkip ? "" : "Day 3: a fresh angle grounded in your pricing page.",
      followupDay7: isSkip ? "" : "Day 7: low-pressure close if the timing is off.",
      linkedinDm: isSkip ? "" : `Quick note for ${name} about missed-call text-back.`,
      angle,
      crawledPages: [
        {
          url: `https://${domain}`,
          source: "homepage",
          title: `${name} homepage`,
          excerpt: "Same-day service across the metro area",
          charCount: 120,
        },
      ],
      crawledContextText: `Same-day service across the metro area. Contact us at hello@${domain} for estimates.`,
      crawlStatus: "ok",
      crawlMs: 400,
      inferenceMs: 900,
      ttftMs: 300,
      completionTokens: 300,
      tokensPerSec: 200,
    };
  }

  const FIXTURE_BATCHES = [
    {
      id: "e2e-batch-1",
      savedAt: "2026-12-17T10:00:00.000Z",
      profileId: "services",
      presetId: "founder-services",
      presetTag: "Preset 1 · Services Founder",
      offer: "Newest HVAC offer: instant booking + missed-call text-back.",
      targetPersona: "Owner / General Manager",
      angle: "default",
      domainsInput: "applewoodfixit.com\nchristophersplumbing.com\ncooperclimatecontrol.com\nazperfectcomfort.com\nroto-rooter.com",
      elapsedMs: 4820,
      totalTokens: 2400,
      aggregateTokensPerSec: 498,
      model: "deepseek-v4p1-flash-1214-ultrafast",
      rows: [
        makeRow(1, "applewoodfixit.com", "Applewood Fix It", "contact", 88),
        makeRow(2, "christophersplumbing.com", "Christopher's Plumbing", "contact", 82),
        makeRow(3, "cooperclimatecontrol.com", "Cooper Climate Control", "contact", 76),
        makeRow(4, "azperfectcomfort.com", "AZ Perfect Comfort", "consider", 62),
        makeRow(5, "roto-rooter.com", "Roto-Rooter", "skip", 34),
      ],
      verdict: null,
      angleSnapshots: {},
    },
    {
      id: "e2e-batch-2",
      savedAt: "2026-12-16T10:00:00.000Z",
      profileId: "saas",
      presetId: "founder-saas",
      presetTag: "Preset 2 · SaaS Founder",
      offer: "SaaS offer: docs-to-pipeline outbound intelligence.",
      targetPersona: "Founder or Head of Growth",
      angle: "default",
      domainsInput: "dub.co\ntrigger.dev\nstripe.com",
      elapsedMs: 3940,
      totalTokens: 2100,
      aggregateTokensPerSec: 530,
      model: "deepseek-v4p1-flash-1214-ultrafast",
      rows: [
        makeRow(6, "dub.co", "Dub", "contact", 81),
        makeRow(7, "trigger.dev", "Trigger.dev", "contact", 78),
        makeRow(8, "stripe.com", "Stripe", "skip", 15),
        makeRow(9, "formula.example.com", '=HYPERLINK("http://evil")', "contact", 70),
      ],
      verdict: null,
      angleSnapshots: {},
    },
  ];

  const FIXTURE_MEMORY = {
    runsCount: 1,
    outcomes: {
      "applewoodfixit.com": {
        domain: "applewoodfixit.com",
        companyName: "Applewood Fix It",
        angle: "default",
        status: "replied",
        updatedAt: "2026-12-17T11:00:00.000Z",
      },
      "christophersplumbing.com": {
        domain: "christophersplumbing.com",
        companyName: "Christopher's Plumbing",
        angle: "default",
        status: "contacted",
        updatedAt: "2026-12-17T11:05:00.000Z",
      },
    },
  };

  const FIXTURE_WORKSPACE = {
    version: 1,
    name: "E2E Workspace",
    activeProfileId: "services",
    profileDefaults: {
      services: {
        offer: FIXTURE_BATCHES[0].offer,
        targetPersona: "Owner / General Manager",
      },
      saas: {
        offer: FIXTURE_BATCHES[1].offer,
        targetPersona: "Founder or Head of Growth",
      },
    },
    savedBatches: FIXTURE_BATCHES,
  };

  async function seedWorkspace(withMemory = true) {
    await goto("/", 600);
    await evalJs(`(() => {
      localStorage.setItem("salvo_storage_reset_v2", "1");
      localStorage.removeItem("salvo_suppression_v1");
      localStorage.removeItem("salvo_offer_library_v1");
      localStorage.removeItem("salvo_threads_v1");
      localStorage.removeItem("salvo_reminders_v1");
      localStorage.setItem("salvo_demo_workspace_v1", ${JSON.stringify(JSON.stringify(FIXTURE_WORKSPACE))});
      ${withMemory ? `localStorage.setItem("salvo_angle_memory_v1", ${JSON.stringify(JSON.stringify(FIXTURE_MEMORY))});` : `localStorage.removeItem("salvo_angle_memory_v1");`}
    })()`);
    await seedAuth();
    await goto("/app");
  }

  // ---------- Test harness ----------
  let passed = 0;
  const failures = [];
  async function test(name, fn) {
    try {
      await fn();
      passed += 1;
      console.log(`ok - ${name}`);
    } catch (err) {
      failures.push({ name, message: err?.message || String(err) });
      console.log(`not ok - ${name}\n  ${err?.message || err}`);
      try {
        await shot(`e2e-fail-${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`);
      } catch {}
    }
  }
  function assert(cond, msg) {
    if (!cond) throw new Error(msg);
  }
  function assertEq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
    }
  }

  try {
    // ===== 1. Landing route =====
    await test("landing: header nav, hero CTAs, honest proof strip, no overflow at 3 viewports", async () => {
      await clearStorage();
      for (const vp of VIEWPORTS) {
        await setViewport(vp);
        await goto("/");
        const info = await overflowInfo();
        assert(info.ok, `overflow on / at ${vp.name}: ${info.sw} > ${info.cw}`);
        const links = await evalJs(`({
          how: !!document.querySelector('a[href="#how"]'),
          faq: !!document.querySelector('a[href="#faq"]'),
          openApp: !!document.querySelector('a[href="/app"]'),
          signIn: !!document.querySelector('a[href="/login"]'),
          setup: !!document.querySelector('a[href="/app?setup=1"]'),
          hasHero: document.body.innerText.includes("You don't need 500 leads"),
          noDemoProfiles: !document.body.innerText.includes("Irham") && !document.body.innerText.includes("Alex"),
        })`);
        assert(links.how && links.faq && links.openApp && links.setup && links.signIn, "landing nav links missing");
        assert(links.hasHero, "hero headline missing");
        assert(links.noDemoProfiles, "demo profiles must not appear on landing");
      }
    });

    // ===== 1b. Landing interactive motion & new sections =====
    await test("landing: no mock/static previews, FAQ accordion, scroll progress, skip link", async () => {
      await clearStorage();
      await setViewport({ name: "1280x800", width: 1280, height: 800 });
      await goto("/");

      const skip = await evalJs(`!!document.querySelector('a[href="#main-content"]')`);
      assert(skip, "skip-to-content link missing");

      // No mock / static-preview sample content may ship on the landing page
      const noMocks = await evalJs(`({
        staticPreview: document.body.innerText.toLowerCase().includes("static preview"),
        anatomy: document.body.innerText.toLowerCase().includes("product anatomy"),
        mockCompany: document.body.innerText.includes("Applewood Fix-It") || document.body.innerText.includes("Baker Brothers Plumbing"),
        slopTime: document.body.innerText.includes("2.5 hrs") || document.body.innerText.includes("45 minutes"),
        realShot: !!document.querySelector('img[src="/workspace-setup.png"]'),
      })`);
      assert(!noMocks.staticPreview && !noMocks.anatomy && !noMocks.mockCompany, "mock/static preview content still on landing page");
      assert(!noMocks.slopTime, "invented time-savings numbers still on landing page");
      assert(noMocks.realShot, "real workspace screenshot missing on landing page");

      // FAQ accordion toggles with aria-expanded
      const faqClicked = await clickText("button", "Does Salvo send emails");
      assert(faqClicked, "FAQ question button missing");
      await sleep(400);
      const faqOpen = await evalJs(`(() => {
        const btn = Array.from(document.querySelectorAll("button")).find(b => b.innerText.includes("Does Salvo send emails"));
        return btn?.getAttribute("aria-expanded") === "true" && document.body.innerText.includes("Salvo ends at drafts");
      })()`);
      assert(faqOpen, "FAQ answer did not expand");

      // Scroll progress bar fills after scrolling
      await evalJs(`window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })`);
      await sleep(400);
      const progressWidth = await evalJs(`(() => {
        const bar = document.querySelector('header [aria-hidden="true"] > div');
        return bar ? bar.getBoundingClientRect().width : 0;
      })()`);
      assert(progressWidth > 100, `scroll progress bar did not fill (${progressWidth})`);

      // Mobile secondary nav exposes section links at 375px
      await setViewport({ name: "375x812", width: 375, height: 812 });
      await goto("/");
      const mobileNav = await evalJs(`(() => {
        const links = Array.from(document.querySelectorAll('a[href="#how"], a[href="#demo"], a[href="#faq"]'));
        return links.some((l) => l.offsetParent !== null && l.innerText.trim() === "How it works");
      })()`);
      assert(mobileNav, "mobile secondary nav links not visible at 375px");
      const info = await overflowInfo();
      assert(info.ok, `landing overflow at 375px: ${info.sw} > ${info.cw}`);
    });

    // ===== 2b. Local accounts: register, sign out, login, errors =====
    await test("auth: register, sign out, protected /app redirect, wrong password, login, duplicate email", async () => {
      await setViewport(VIEWPORTS[1]);
      await goto("/");
      await evalJs(`localStorage.clear()`);
      await goto("/");
      // Logged-out landing CTA sends visitors straight to /login (with ?next=)
      await evalJs(`document.querySelector('a[href="/app"]')?.click()`);
      await sleep(900);
      assertEq(await evalJs(`location.pathname`), "/login", "logged-out Open Workspace should go to /login");
      await goto("/app");
      await sleep(1000);
      assertEq(await evalJs(`location.pathname`), "/login", "unauthenticated /app must redirect to /login");

      // Register a new account
      await setInput("#auth-name", "Test Founder");
      await setInput("#auth-email", "founder@test.dev");
      await setInput("#auth-password", "password123");
      await setInput("#auth-confirm", "password123");
      await clickText("button", "Create account & continue");
      await sleep(900);
      const recoveryPanel = await evalJs(`(() => {
        const text = document.body.innerText;
        const match = text.match(/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/);
        return { shown: text.includes("Save your recovery code"), code: match ? match[0] : null };
      })()`);
      assert(recoveryPanel.shown && recoveryPanel.code, "recovery code panel missing after registration");
      const recoveryCode = recoveryPanel.code;
      await clickText("button", "I've saved it — open workspace");
      await sleep(1000);
      await waitFor(`!!document.querySelector("#workspace-name")`, 6000, "create workspace dialog");
      await setInput("#workspace-name", "Test Workspace");
      await clickText("button", "Create workspace");
      await sleep(900);
      const afterRegister = await evalJs(`({
        path: location.pathname,
        header: document.querySelector("header")?.innerText ?? "",
        accounts: JSON.parse(localStorage.getItem("salvo_accounts_v1") || "[]"),
        session: JSON.parse(localStorage.getItem("salvo_session_v1") || "null"),
        rawStorage: localStorage.getItem("salvo_accounts_v1") ?? "",
      })`);
      assertEq(afterRegister.path, "/app", "register should land on /app");
      assert(afterRegister.header.includes("Test Founder") && afterRegister.header.includes("Test Workspace"), "header should show workspace + signed-in user");
      assertEq(afterRegister.accounts.length, 1, "account should be stored");
      assert(afterRegister.session?.userId === afterRegister.accounts[0].id, "session should point at account");
      assert(!afterRegister.rawStorage.includes("password123"), "plaintext password must never be stored");
      assert(afterRegister.accounts[0].passwordHash.length > 20, "password hash missing");

      // Sign out from header
      await evalJs(`document.querySelector('button[aria-label="Sign out"]')?.click()`);
      await sleep(900);
      assertEq(await evalJs(`location.pathname`), "/login", "sign out should return to /login");
      assertEq(await evalJs(`localStorage.getItem("salvo_session_v1")`), null, "session cleared on sign out");

      // Wrong password
      await clickText("button", "Sign in", true);
      await sleep(250);
      await setInput("#auth-email", "founder@test.dev");
      await setInput("#auth-password", "wrongpassword");
      await clickText("button", "Sign in to workspace");
      await sleep(900);
      const wrong = await evalJs(`document.body.innerText.includes("Incorrect password.") && location.pathname === "/login"`);
      assert(wrong, "wrong password should show error and stay on /login");

      // Correct password
      await setInput("#auth-password", "password123");
      await clickText("button", "Sign in to workspace");
      await sleep(1200);
      assertEq(await evalJs(`location.pathname`), "/app", "login should land on /app");

      // Duplicate email registration
      await evalJs(`document.querySelector('button[aria-label="Sign out"]')?.click()`);
      await sleep(800);
      await clickText("button", "Create account", true);
      await sleep(250);
      await setInput("#auth-name", "Another");
      await setInput("#auth-email", "founder@test.dev");
      await setInput("#auth-password", "password123");
      await setInput("#auth-confirm", "password123");
      await clickText("button", "Create account & continue");
      await sleep(800);
      const dup = await evalJs(`document.body.innerText.includes("already exists")`);
      assert(dup, "duplicate email should be rejected");

      // Mismatched passwords
      await setInput("#auth-email", "new@test.dev");
      await setInput("#auth-confirm", "different123");
      await clickText("button", "Create account & continue");
      await sleep(500);
      assert(await evalJs(`document.body.innerText.includes("Passwords do not match.")`), "password mismatch should be rejected");

      // Show-password toggle works
      await evalJs(`document.querySelector('button[aria-label="Show password"]')?.click()`);
      await sleep(200);
      assert(await evalJs(`document.querySelector("#auth-password")?.type === "text"`), "show-password toggle did not reveal password");

      // Login, then test password reset with the recovery code
      await clickText("button", "Sign in", true);
      await sleep(250);
      await setInput("#auth-email", "founder@test.dev");
      await setInput("#auth-password", "password123");
      await clickText("button", "Sign in to workspace");
      await sleep(1100);
      assertEq(await evalJs(`location.pathname`), "/app", "login should land on /app");
      await evalJs(`document.querySelector('button[aria-label="Sign out"]')?.click()`);
      await sleep(900);

      await clickText("button", "Sign in", true);
      await sleep(250);
      await clickText("button", "Forgot password? Use recovery code");
      await sleep(250);
      await setInput("#auth-email", "founder@test.dev");
      await setInput("#auth-recovery", recoveryCode);
      await setInput("#auth-password", "newpassword123");
      await setInput("#auth-confirm", "newpassword123");
      await clickText("button", "Update password");
      await sleep(900);
      assert(await evalJs(`document.body.innerText.includes("Password updated")`), "recovery reset should confirm password update");

      await setInput("#auth-email", "founder@test.dev");
      await setInput("#auth-password", "newpassword123");
      await clickText("button", "Sign in to workspace");
      await sleep(1100);
      assertEq(await evalJs(`location.pathname`), "/app", "login with new password should work");

      // Change password in Settings
      await openTab("profile");
      await setInput("#pw-current", "newpassword123");
      await setInput("#pw-new", "finalpassword123");
      await setInput("#pw-confirm", "finalpassword123");
      await clickText("button", "Update password");
      await sleep(700);
      assert(await evalJs(`document.body.innerText.includes("Password updated.")`), "change password confirmation missing");

      // Delete account with password confirmation
      await clickText("button", "Delete account");
      await sleep(300);
      await setInput('input[aria-label="Confirm password to delete account"]', "wrongpass");
      await clickText("button", "Delete permanently");
      await sleep(700);
      assert(await evalJs(`document.body.innerText.includes("Incorrect password.")`), "delete account should require correct password");
      await setInput('input[aria-label="Confirm password to delete account"]', "finalpassword123");
      await clickText("button", "Delete permanently");
      await sleep(1100);
      const deleted = await evalJs(`({
        path: location.pathname,
        accounts: JSON.parse(localStorage.getItem("salvo_accounts_v1") || "[]").length,
        session: localStorage.getItem("salvo_session_v1"),
      })`);
      assertEq(deleted.path, "/login", "delete account should return to /login");
      assertEq(deleted.accounts, 0, "deleted account should be removed from storage");
      assertEq(deleted.session, null, "session cleared after delete");
    });

    // ===== 3. Cold-visit empty states =====
    await test("/app cold visit: auto setup form, empty canvas Start node, quick-start, empty Weekly Plan, no overflow", async () => {
      await setViewport(VIEWPORTS[1]);
      await clearStorage();
      await goto("/app");
      await waitFor(`!!document.querySelector("#workspace-name")`, 6000, "create workspace dialog");
      await setInput("#workspace-name", "Cold Workspace");
      await clickText("button", "Create workspace");
      await sleep(700);
      const canvasIdle = await evalJs(`({
        canvas: !!document.querySelector('[aria-label="Full node canvas"]'),
        startNode: !!document.querySelector('[data-canvas-node="start"]'),
        setupDialog: !!document.querySelector('[aria-label="Batch setup form"]'),
        setupOffer: !!document.querySelector("#setup-offer"),
        setupDomains: !!document.querySelector("#setup-domains"),
      })`);
      assert(canvasIdle.canvas && canvasIdle.startNode, "cold visit should show the node canvas start node");
      assert(canvasIdle.setupDialog && canvasIdle.setupOffer && canvasIdle.setupDomains, "cold visit should auto-open the setup form");
      await setInput("#setup-offer", "I rebuild local HVAC websites with instant booking and missed-call text-back.");
      await setInput("#setup-persona", "Owner / General Manager");
      await setInput("#setup-domains", "one.example.com\ntwo.example.com");
      await sleep(300);
      const setupReady = await evalJs(`({
        btn: Array.from(document.querySelectorAll('[aria-label="Batch setup form"] button')).some((b) => b.innerText.includes("Research These 2 Live")),
        count: document.body.innerText.includes("2 / 10"),
      })`);
      assert(setupReady.btn && setupReady.count, "setup form validation/count not working");
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(250);
      await showSections();
      const dash = await evalJs(`({
        guide: document.body.innerText.includes("Your first 10 accounts in about 5 seconds"),
        pipeline: document.body.innerText.includes("SIGNAL FLOW") && /no batch yet/i.test(document.body.innerText),
        inputs: !!document.querySelector("#offer-input") && !!document.querySelector("#domains-input"),
        noPresets: !document.body.innerText.includes("Founder selling services") && !document.body.innerText.includes("Founder selling SaaS"),
        noKpi: !document.body.innerText.includes("BATCHES RUN"),
        welcome: document.body.innerText.includes("Your weekly 10 accounts"),
        jump: ["#flow", "#this-week", "#settings"].every((h) => !!document.querySelector('a[href="' + h + '"]')),
      })`);
      assert(dash.welcome, "cold visit greeting missing");
      assert(dash.guide && dash.pipeline && dash.inputs, "empty-state single-page workspace incomplete");
      assert(dash.noPresets, "demo presets must not appear on cold visit");
      assert(dash.jump, "section jump bar links missing");
      assert(dash.noKpi, "empty workspace must not show 0/0/0/0 KPI grid");
      let info = await overflowInfo();
      assert(info.ok, `empty dashboard overflow: ${info.sw} > ${info.cw}`);

      await openTab("weekly");
      const weekly = await evalJs(`({
        empty: document.body.innerText.includes("No weekly batch loaded yet"),
        setupCta: document.body.innerText.includes("Fill setup form"),
      })`);
      assert(weekly.empty && weekly.setupCta, "Weekly Plan empty state incomplete");
      info = await overflowInfo();
      assert(info.ok, `empty weekly plan overflow: ${info.sw} > ${info.cw}`);

      await openTab("researcher");
      const researcher = await evalJs(`({
        offerInput: !!document.querySelector("#offer-input"),
        domainsInput: !!document.querySelector("#domains-input"),
      })`);
      assert(researcher.offerInput && researcher.domainsInput, "Researcher cold state incomplete");
      info = await overflowInfo();
      assert(info.ok, `cold researcher overflow: ${info.sw} > ${info.cw}`);

      await openTab("profile");
      const profile = await evalJs(`({
        health: document.body.innerText.includes("Fireworks Nexus status"),
        ping: document.body.innerText.includes("Run 1-Second Nexus Ping"),
        clear: document.body.innerText.includes("Clear All Local Data"),
      })`);
      assert(profile.health && profile.ping && profile.clear, "Demo Profile cold state incomplete");
      info = await overflowInfo();
      assert(info.ok, `cold profile overflow: ${info.sw} > ${info.cw}`);
    });

    // ===== 4. Populated saved-batch reopen + [[sig:N]] click-to-pin =====
    await test("populated Dashboard reopens saved batch in Researcher; [[sig:N]] click-to-pin highlights evidence", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await showSections();
      const dash = await evalJs(`({
        kpis: document.body.innerText.includes("BATCHES RUN") && document.body.innerText.includes("ACCOUNTS JUDGED"),
        cont: document.body.innerText.toLowerCase().includes("continue this week's batch"),
        anglePerf: document.body.innerText.includes("Local Angle Performance"),
        recent: document.body.innerText.includes("Recent Weekly Batches"),
      })`);
      assert(dash.kpis && dash.cont && dash.anglePerf && dash.recent, "populated dashboard sections missing");

      const opened = await clickText("button", "Open results");
      assert(opened, "Open results button missing");
      await waitFor(`document.body.innerText.includes("Re-angle all")`, 8000, "loaded batch in researcher");
      await sleep(500);

      const loaded = await evalJs(`({
        results: !!document.querySelector("#results"),
        rows: document.body.innerText.includes("applewoodfixit.com") && document.body.innerText.includes("roto-rooter.com"),
        hasSigButton: !!document.querySelector('button[title*="click to pin"]'),
        autoLoaded: document.querySelectorAll("[data-account-node]").length,
      })`);
      assert(loaded.results, "results section missing after reopening batch");
      assert(loaded.rows, "saved batch rows not rendered");
      assert(loaded.hasSigButton, "interactive [[sig:N]] highlight button missing");
      assertEq(loaded.autoLoaded, 5, "saved batch should auto-load into the single-page workspace");

      await clickFirst('button[title*="click to pin"]');
      await sleep(250);
      const pinned = await evalJs(`(() => {
        const btn = document.querySelector('button[title*="click to pin"]');
        return {
          clearVisible: document.body.innerText.includes("Clear highlight"),
          pinnedClass: !!btn && btn.className.includes("bg-accent"),
        };
      })()`);
      assert(pinned.clearVisible, "click-to-pin did not expose Clear highlight");
      assert(pinned.pinnedClass, "clicked [[sig:N]] phrase did not highlight");
    });

    // ===== 5. Weekly Plan outcome logging + reload persistence =====
    await test("Weekly Plan drawer logs Contacted, updates progress bar, and persists across reload", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await openTab("weekly");
      const before = await evalJs(`({
        progress: (document.body.innerText.match(/\\d+ of \\d+ Tuesday shots[^\\n]*/) || [""])[0],
        pct: (document.body.innerText.match(/\\d+%/) || [""])[0],
        columns: ["Today (Tuesday", "Thursday Wave", "Skip Entirely"].every(t => document.body.innerText.includes(t)),
        dates: document.body.innerText.includes("Today (Tuesday, ") && document.body.innerText.includes("Thursday Wave ("),
        copy: document.body.innerText.includes("Copy Qualified"),
        csv: document.body.innerText.includes("Export CSV (No Skips)"),
      })`);
      assertEq(before.progress, "2 of 3 Tuesday shots marked contacted", "initial Tuesday progress");
      assertEq(before.pct, "67%", "initial progress pct");
      assert(before.columns, "weekly board columns missing");
      assert(before.dates, "weekly board should show real upcoming Tue/Thu dates");
      assert(before.copy && before.csv, "weekly header actions missing");

      const openedCard = await evalJs(`(() => {
        const el = Array.from(document.querySelectorAll('#this-week button')).find((b) => b.innerText.includes("Cooper Climate Control"));
        if (!el) return false;
        el.click();
        return true;
      })()`);
      assert(openedCard, "weekly board card button missing");
      await sleep(400);
      const drawerOpen = await evalJs(`!!document.querySelector('[role="dialog"]')`);
      assert(drawerOpen, "Weekly Plan inspector drawer did not open");
      await clickText('[role="dialog"] button', "Contacted", true);
      await sleep(400);
      const after = await evalJs(`({
        progress: (document.body.innerText.match(/\\d+ of \\d+ Tuesday shots[^\\n]*/) || [""])[0],
        pct: (document.body.innerText.match(/\\d+%/) || [""])[0],
        stored: JSON.parse(localStorage.getItem("salvo_angle_memory_v1")).outcomes["cooperclimatecontrol.com"]?.status ?? null,
      })`);
      assertEq(after.progress, "3 of 3 Tuesday shots marked contacted", "progress after Contacted");
      assertEq(after.pct, "100%", "progress pct after Contacted");
      assertEq(after.stored, "contacted", "outcome persisted to localStorage");

      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(300);
      assert(!(await evalJs(`!!document.querySelector('[role="dialog"]')`)), "Esc must close inspector drawer");

      await goto("/app");
      await openTab("weekly");
      const reloaded = await evalJs(`(document.body.innerText.match(/\\d+ of \\d+ Tuesday shots[^\\n]*/) || [""])[0]`);
      assertEq(reloaded, "3 of 3 Tuesday shots marked contacted", "progress persisted after reload");
    });

    // ===== 6. Demo Profile switching, save defaults, clear-all-data =====
    await test("Workspace settings: save defaults persists locally and pre-fills the setup form", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await openTab("profile");
      const newOffer = "E2E saved offer: instant booking + SMS missed-call text-back for HVAC owners.";
      const newPersona = "Owner / Operations Lead";
      await setInput("#profile-offer", newOffer);
      await setInput("#profile-persona", newPersona);
      await clickText("button", "Save defaults");
      await sleep(400);
      const saved = await evalJs(`({
        notice: document.body.innerText.includes("Saved locally in this browser."),
        defaults: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).defaults,
      })`);
      assert(saved.notice, "save defaults confirmation missing");
      assertEq(saved.defaults.offer, newOffer, "saved offer");
      assertEq(saved.defaults.targetPersona, newPersona, "saved persona");

      // Fresh workspace (no saved batches) should open the setup form prefilled with saved defaults
      await evalJs(`(() => {
        const store = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1"));
        store.savedBatches = [];
        localStorage.setItem("salvo_demo_workspace_v1", JSON.stringify(store));
      })()`);
      await goto("/app");
      await sleep(500);
      const prefill = await evalJs(`({
        offer: document.querySelector("#setup-offer")?.value ?? null,
        persona: document.querySelector("#setup-persona")?.value ?? null,
        dialog: !!document.querySelector('[aria-label="Batch setup form"]'),
      })`);
      assert(prefill.dialog, "setup form did not auto-open on empty workspace");
      assertEq(prefill.offer, newOffer, "setup form offer prefill from saved defaults");
      assertEq(prefill.persona, newPersona, "setup form persona prefill from saved defaults");

      // Editing an active batch prefills its current inputs
      await seedWorkspace();
      await sleep(400);
      await clickText("button", "Edit inputs");
      await sleep(400);
      const batchPrefill = await evalJs(`({
        offer: document.querySelector("#setup-offer")?.value ?? null,
        domains: document.querySelector("#setup-domains")?.value ?? "",
      })`);
      assert(batchPrefill.offer && batchPrefill.offer.includes("HVAC offer"), "Edit inputs should prefill active batch offer");
      assert(batchPrefill.domains.includes("applewoodfixit.com"), "Edit inputs should prefill active batch domains");
    });

    await test("Workspace settings: Clear All Local Data requires inline confirm and wipes batches + memory", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await openTab("profile");
      await evalJs(`Array.from(document.querySelectorAll("button")).find(b => b.innerText.trim() === "Clear All Local Data").click()`);
      await sleep(250);
      const confirm = await evalJs(`({
        shown: document.body.innerText.includes("Clear everything saved in this browser?"),
        stillThere: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.length,
      })`);
      assert(confirm.shown, "inline confirmation not shown");
      assertEq(confirm.stillThere, 2, "first click must not wipe data");

      await clickText("button", "Cancel");
      await sleep(200);
      assert(
        await evalJs(`!document.body.innerText.includes("Clear everything saved in this browser?") && JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.length === 2`),
        "Cancel must keep data intact",
      );

      await evalJs(`Array.from(document.querySelectorAll("button")).find(b => b.innerText.trim() === "Clear All Local Data").click()`);
      await sleep(200);
      await clickText("button", "Yes, clear everything");
      await sleep(400);
      const cleared = await evalJs(`({
        workspaceKey: localStorage.getItem("salvo_demo_workspace_v1"),
        memoryKey: localStorage.getItem("salvo_angle_memory_v1"),
        notice: document.body.innerText.includes("All local data cleared"),
        header: document.querySelector("header").innerText.includes("Workspace"),
      })`);
      const clearedWs = JSON.parse(cleared.workspaceKey || "{}");
      assertEq(clearedWs.savedBatches?.length ?? -1, 0, "workspace batches cleared");
      assertEq(clearedWs.name, "E2E Workspace", "workspace name kept after reset");
      assertEq(cleared.memoryKey, null, "angle memory storage cleared");
      assert(cleared.notice, "clear confirmation notice missing");
      assert(cleared.header, "header should show local workspace");
    });

    // ===== 6b. Corrupted storage self-heal (regression) =====
    await test("corrupted / malformed localStorage self-heals cleanly across all /app sections", async () => {
      await setViewport(VIEWPORTS[1]);
      await goto("/", 600);
      await evalJs(`localStorage.setItem("salvo_storage_reset_v2", "1"); localStorage.setItem("salvo_demo_workspace_v1", '{"version":1,"savedBatches":[{"id":"x"'); localStorage.setItem("salvo_angle_memory_v1", '{"outcomes":{"a.com":{"status":"contacted"');`);
      await seedAuth();
      await goto("/app");
      await showSections();
      const truncated = await evalJs(`({
        welcome: document.body.innerText.includes("Your weekly 10 accounts"),
        guide: document.body.innerText.includes("Your first 10 accounts"),
      })`);
      assert(truncated.welcome && truncated.guide, "truncated storage did not fall back to empty dashboard");

      await evalJs(`localStorage.setItem("salvo_demo_workspace_v1", JSON.stringify({ version: 1, activeProfileId: "services", savedBatches: [{ id: "b", savedAt: "2026-12-17T00:00:00.000Z", rows: [null, "x", { domain: "ok.com" }], verdict: { contactFirst: "nope" }, angleSnapshots: { default: { rowDrafts: "no" } } }] })); localStorage.setItem("salvo_angle_memory_v1", JSON.stringify({ runsCount: "x", outcomes: { "ok.com": null, "good.com": { domain: "good.com", status: "replied", angle: "nope" } } }));`);
      await goto("/app");
      await showSections();
      assert(await evalJs(`document.body.innerText.includes("Your weekly 10 accounts") && document.body.innerText.includes("BATCHES RUN")`), "malformed storage crashed dashboard");
      for (const tab of ["weekly", "profile", "researcher", "dashboard"]) {
        await openTab(tab);
        const ok = await evalJs(`document.body.innerText.length > 80`);
        assert(ok, `malformed storage crashed /app#${tab}`);
      }
    });

    // ===== 6c. Messy domain input UI counts (regression) =====
    await test("messy 14-line domain paste reports invalid/overflow counts and drops private hosts", async () => {
      await setViewport(VIEWPORTS[1]);
      await clearStorage();
      await goto("/app");
      await showSections();
      await waitFor(`!!document.querySelector("#domains-input")`, 8000, "domains input");
      const messy = [
        "https://www.LINEAR.app/pricing/",
        "linear.app",
        "http://localhost:3000",
        "127.0.0.1",
        "8.8.8.8",
        "javascript:alert(1)",
        "does-not-exist-salvo-9999.xyz",
        "goettl.com",
        "applewoodfixit.com",
        "christophersplumbing.com",
        "cooperclimatecontrol.com",
        "azperfectcomfort.com",
        "teamaustin.com",
        "abacusplumbing.net",
      ].join("\n");
      await setInput("#domains-input", messy);
      await sleep(350);
      const meta = await evalJs(`(() => {
        const label = document.querySelector('label[for="domains-input"]').parentElement.innerText;
        return { text: label, btn: document.body.innerText.includes("Research These 9") };
      })()`);
      assert(meta.text.includes("4 invalid skipped"), `invalid count missing: ${meta.text}`);
      assert(meta.text.includes("9 / 10"), `valid count wrong: ${meta.text}`);
      assert(meta.btn, "run button count label not updated to 9");
    });

    // ===== 6d. Older saved batch reopen + CSV export integrity (regression) =====
    await test("older saved batch reopens from Dashboard; Export CSV has required columns, no markers, formula escaping", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      // Add an older services batch (same profile so both appear in the Dashboard table)
      const olderServices = {
        ...FIXTURE_BATCHES[0],
        id: "e2e-batch-older",
        savedAt: "2026-12-14T10:00:00.000Z",
        offer: "Older services offer: website rebuild + missed-call text-back.",
        rows: [
          ...FIXTURE_BATCHES[0].rows.slice(0, 3),
          makeRow(9, "formula.example.com", '=HYPERLINK("http://evil")', "contact", 70),
          FIXTURE_BATCHES[0].rows[4],
        ],
      };
      await evalJs(`(() => {
        const store = JSON.parse(localStorage.getItem("salvo_demo_workspace_v1"));
        store.savedBatches = [store.savedBatches[0], ${JSON.stringify(olderServices)}];
        localStorage.setItem("salvo_demo_workspace_v1", JSON.stringify(store));
      })()`);
      await goto("/app");
      await showSections();
      const clicked = await evalJs(`(() => {
        const rows = Array.from(document.querySelectorAll("table tbody tr"));
        const older = rows[rows.length - 1];
        if (!older) return false;
        const btn = Array.from(older.querySelectorAll("button")).find(b => b.title === "Open results");
        if (!btn) return false;
        btn.click();
        return true;
      })()`);
      assert(clicked, "could not open older saved batch from Dashboard table");
      await waitFor(`document.body.innerText.includes("Re-angle all")`, 10000, "older batch loaded in Researcher");
      await sleep(400);
      assert(
        await evalJs(`document.body.innerText.includes("Older services offer")`),
        "older batch offer not loaded",
      );

      await evalJs(`(() => {
        window.__blob = null; window.__dl = null;
        URL.createObjectURL = (blob) => { window.__blob = blob; return "blob:test"; };
        URL.revokeObjectURL = () => {};
        HTMLAnchorElement.prototype.click = function () { window.__dl = { download: this.download }; };
      })()`);
      await clickText("button", "Export CSV");
      await sleep(350);
      const csv = await evalJs(`(async () => {
        const text = window.__blob ? await window.__blob.text() : "";
        const lines = text.split("\\r\\n");
        const headers = lines[0].split(",");
        return {
          downloaded: window.__dl?.download ?? null,
          headers,
          lines: lines.length,
          excludesSkip: !text.includes("roto-rooter.com"),
          noMarkers: !text.includes("[[sig:") && !text.includes("[[/sig]]"),
          formulaEscaped: text.includes("'=HYPERLINK"),
        };
      })()`);
      assert(csv.downloaded && csv.downloaded.endsWith(".csv"), "CSV download did not trigger");
      for (const h of ["weekly_slot", "email_body", "followup_day3", "followup_day7", "linkedin_dm"]) {
        assert(csv.headers.includes(h), `CSV missing column ${h}`);
      }
      assert(csv.excludesSkip, "No Skips export must exclude roto-rooter.com");
      assert(csv.noMarkers, "CSV leaked [[sig:N]] markers");
      assert(csv.formulaEscaped, "CSV did not escape formula injection");
      assertEq(csv.lines, 5, "CSV line count (header + 4 qualified rows)");
    });

    // ===== 6d2. Full node canvas (default view) =====
    await test("full node canvas: renders graph nodes, opens drawer, toggles sections, zoom controls, no overflow", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await sleep(500);
      const canvas = await evalJs(`({
        root: !!document.querySelector('[aria-label="Full node canvas"]'),
        stages: document.querySelectorAll('[data-canvas-node="stage"]').length,
        accounts: document.querySelectorAll('[data-canvas-node="account"]').length,
        lanes: document.querySelectorAll('[data-canvas-node="lane"]').length,
        edges: document.querySelectorAll('[aria-label="Full node canvas"] svg path').length,
        sectionsHidden: document.querySelector("#flow")?.offsetParent === null,
      })`);
      assert(canvas.root, "node canvas root missing");
      assertEq(canvas.stages, 5, "canvas should render 5 stage nodes");
      assertEq(canvas.accounts, 5, "canvas should render 5 account nodes");
      assertEq(canvas.lanes, 3, "canvas should render 3 week-lane nodes");
      assert(canvas.edges >= 10, `canvas edges missing (${canvas.edges})`);
      assert(canvas.sectionsHidden, "sections view should be hidden in canvas mode");

      // Zoom control updates the scale readout
      const zoomBefore = await evalJs(`document.querySelector('button[aria-label="Zoom in"]')?.parentElement?.innerText ?? ""`);
      await evalJs(`document.querySelector('button[aria-label="Zoom in"]')?.click()`);
      await sleep(250);
      const zoomAfter = await evalJs(`document.querySelector('button[aria-label="Zoom in"]')?.parentElement?.innerText ?? ""`);
      assert(zoomBefore !== zoomAfter, "zoom control did not change scale");

      // Keyboard shortcut help modal
      await evalJs(`document.querySelector('button[aria-label="Keyboard shortcuts"]')?.click()`);
      await sleep(250);
      const helpOpen = await evalJs(`document.body.innerText.includes("Canvas shortcuts") && document.body.innerText.includes("Fit graph")`);
      assert(helpOpen, "canvas shortcut help modal missing");
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(200);

      // Clicking an account node opens the inspector drawer
      const opened = await evalJs(`(() => {
        const node = document.querySelector('[data-account-node="applewoodfixit.com"]');
        const btn = node?.querySelector("button");
        if (!btn) return false;
        btn.click();
        return true;
      })()`);
      assert(opened, "account node button missing on canvas");
      await sleep(450);
      const drawer = await evalJs(`({
        dialog: !!document.querySelector('[role="dialog"]'),
        name: document.body.innerText.includes("Applewood Fix It"),
        emailPanel: document.body.innerText.includes("3-TOUCH OUTREACH"),
        liveLink: !!document.querySelector('[role="dialog"] a[href="https://applewoodfixit.com"]') && document.body.innerText.includes("Open live page"),
        contactHints: document.body.innerText.includes("hello@applewoodfixit.com"),
      })`);
      assert(drawer.dialog && drawer.name, "account node did not open the inspector drawer");
      assert(drawer.emailPanel, "drawer missing 3-touch outreach panel");
      assert(drawer.liveLink, "evidence card should link to the live crawled page");
      assert(drawer.contactHints, "drawer should list contact hints found on crawled pages");

      // Edit draft before copy (email + DM) persists to the saved batch
      const clickedEdit = await evalJs(`(() => {
        const b = document.querySelector('[role="dialog"] button[data-edit-draft]');
        if (!b) return false;
        b.click();
        return true;
      })()`);
      assert(clickedEdit, "draft Edit button missing in drawer");
      await sleep(300);
      const hasTextarea = await evalJs(`!!document.querySelector('textarea[aria-label="Edit draft text"]')`);
      assert(hasTextarea, "draft edit textarea missing");
      await setInput('textarea[aria-label="Edit draft text"]', "Edited draft body from E2E.");
      await sleep(250);
      const clickedSave = await evalJs(`(() => {
        const b = document.querySelector('[role="dialog"] button[data-save-draft]');
        if (!b) return false;
        b.click();
        return true;
      })()`);
      assert(clickedSave, "Save draft button missing");
      await sleep(450);
      const edited = await evalJs(`({
        dialogText: document.querySelector('[role="dialog"]')?.innerText ?? "",
        stored: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.some((b) => b.rows.some((r) => r.emailBody === "Edited draft body from E2E.")),
      })`);
      assert(edited.dialogText.includes("Edited draft body from E2E."), "edited draft not shown in drawer | stored=" + edited.stored + " | tail=" + edited.dialogText.slice(-260).replace(/\n/g, " / "));
      assert(edited.stored, "edited draft not persisted to saved batch");

      // Suppress domain (do not contact again)
      await evalJs(`(() => {
        const cb = Array.from(document.querySelectorAll('[role="dialog"] input[type="checkbox"]')).find((i) => i.closest("label")?.innerText.includes("Do not contact again"));
        cb?.click();
      })()`);
      await sleep(300);
      const suppressed = await evalJs(`(JSON.parse(localStorage.getItem("salvo_suppression_v1") || "[]")).some((e) => e.domain === "applewoodfixit.com")`);
      assert(suppressed, "suppression checkbox did not persist domain");

      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(250);
      assert(!(await evalJs(`!!document.querySelector('[role="dialog"]')`)), "Esc must close the canvas drawer");

      // Status chain on a canvas node persists and updates the outreach stage stat
      await evalJs(`document.querySelector('button[aria-label="Mark Cooper Climate Control as contacted"]')?.click()`);
      await sleep(400);
      const afterContact = await evalJs(`({
        stored: JSON.parse(localStorage.getItem("salvo_angle_memory_v1")).outcomes["cooperclimatecontrol.com"]?.status ?? null,
        outreachStat: Array.from(document.querySelectorAll('[data-canvas-node="stage"]')).map((n) => n.innerText).join(" "),
      })`);
      assertEq(afterContact.stored, "contacted", "canvas status chain did not persist");
      assert(afterContact.outreachStat.includes("3·1"), `outreach stage stat did not update: ${afterContact.outreachStat}`);

      // Toolbar features: run controls, actions, re-angle node, batches node
      const features = await evalJs(`(() => {
        const root = document.querySelector('[aria-label="Full node canvas"]');
        const text = root?.innerText ?? "";
        return {
          rerun: text.includes("Re-run"),
          newWeek: text.includes("New week"),
          editInputs: text.includes("Edit inputs"),
          copyQualified: text.includes("Copy Qualified"),
          exportCsv: text.includes("Export CSV (No Skips)"),
          reangleNode: !!document.querySelector('[data-canvas-node="reangle"]'),
          reangleAngles: document.querySelectorAll('[data-canvas-node="reangle"] button[aria-pressed]').length,
          batchesNode: !!document.querySelector('[data-canvas-node="batches"]'),
          batchesText: document.querySelector('[data-canvas-node="batches"]')?.innerText ?? "",
          filters: document.querySelectorAll('[data-canvas-filter]').length,
        };
      })()`);
      assert(features.rerun && features.newWeek && features.editInputs, "canvas run/edit toolbar controls missing");
      assert(features.copyQualified && features.exportCsv, "canvas outreach actions missing");
      assert(features.reangleNode && features.reangleAngles === 5, "canvas re-angle node missing angles");
      assert(features.batchesNode && features.batchesText.includes("Services"), "canvas batches node missing saved batches");
      assertEq(features.filters, 7, "canvas filter chips missing");

      // Filter chips dim non-matching account nodes
      await evalJs(`document.querySelector('[data-canvas-filter="replied"]')?.click()`);
      await sleep(350);
      const dimmed = await evalJs(`({
        dimmed: document.querySelectorAll('[data-canvas-node="account"].opacity-20').length,
        pressed: document.querySelector('[data-canvas-filter="replied"]')?.getAttribute("aria-pressed"),
      })`);
      assertEq(dimmed.dimmed, 4, "replied filter should dim 4 non-replied account nodes");
      assertEq(dimmed.pressed, "true", "canvas filter chip aria-pressed not set");
      await evalJs(`document.querySelector('[data-canvas-filter="all"]')?.click()`);
      await sleep(250);

      // Search dims non-matching account nodes
      await setInput('input[aria-label="Search accounts"]', "roto");
      await sleep(300);
      const searched = await evalJs(`document.querySelectorAll('[data-canvas-node="account"].opacity-20').length`);
      assertEq(searched, 4, "search should dim 4 non-matching account nodes");
      await setInput('input[aria-label="Search accounts"]', "");
      await sleep(250);

      // Export CSV from the canvas toolbar
      await evalJs(`(() => {
        window.__blob = null; window.__dl = null;
        URL.createObjectURL = (blob) => { window.__blob = blob; return "blob:test"; };
        URL.revokeObjectURL = () => {};
        HTMLAnchorElement.prototype.click = function () { window.__dl = { download: this.download }; };
      })()`);
      await clickText("button", "Export CSV (No Skips)");
      await sleep(350);
      const csv = await evalJs(`(async () => {
        const text = window.__blob ? await window.__blob.text() : "";
        return {
          downloaded: window.__dl?.download ?? null,
          hasHeaders: text.includes("weekly_slot") && text.includes("email_body"),
          excludesSkip: !text.includes("roto-rooter.com"),
        };
      })()`);
      assert(csv.downloaded && csv.downloaded.endsWith(".csv"), "canvas CSV export did not trigger");
      assert(csv.hasHeaders && csv.excludesSkip, "canvas CSV export content wrong");

      // Edit inputs opens the setup drawer (single place to fill all fields)
      await clickText("button", "Edit inputs");
      await sleep(450);
      const editJump = await evalJs(`({
        dialog: !!document.querySelector('[aria-label="Batch setup form"]'),
        offer: !!document.querySelector("#setup-offer"),
        persona: !!document.querySelector("#setup-persona"),
        domains: !!document.querySelector("#setup-domains"),
        angle: !!document.querySelector("#setup-angle"),
      })`);
      assert(editJump.dialog && editJump.offer && editJump.persona && editJump.domains && editJump.angle, "Edit inputs should open the setup form with all four fields");
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(250);

      // Toggle to sections and back to confirm both views work
      await showSections();
      assert(await evalJs(`document.querySelector("#flow")?.offsetParent !== null`), "sections view did not appear after toggle");
      await showCanvas();
      assert(await evalJs(`!!document.querySelector('[aria-label="Full node canvas"]')`), "canvas view did not return after toggle");

      const info = await overflowInfo();
      assert(info.ok, `canvas overflow: ${info.sw} > ${info.cw}`);
    });

    // ===== 6d3. Canvas Reset data (two-step confirm) =====
    await test("canvas Reset data: confirm dialog wipes saved batches + memory and returns to Start node", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await sleep(400);
      await clickText("button", "Reset data");
      await sleep(250);
      const dialog = await evalJs(`({
        open: !!document.querySelector('[role="dialog"]'),
        title: document.body.innerText.includes("Reset all local data?"),
        stillThere: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.length,
      })`);
      assert(dialog.open && dialog.title, "reset confirm dialog missing");
      assertEq(dialog.stillThere, 2, "opening confirm must not wipe data");

      await clickText("button", "Cancel");
      await sleep(200);
      assert(
        await evalJs(`!document.body.innerText.includes("Reset all local data?") && JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.length === 2`),
        "Cancel must keep data intact",
      );

      await clickText("button", "Reset data");
      await sleep(200);
      await clickText("button", "Yes, clear everything");
      await sleep(500);
      const cleared = await evalJs(`({
        workspaceKey: localStorage.getItem("salvo_demo_workspace_v1"),
        memoryKey: localStorage.getItem("salvo_angle_memory_v1"),
        startNode: !!document.querySelector('[data-canvas-node="start"]'),
        accounts: document.querySelectorAll('[data-canvas-node="account"]').length,
      })`);
      const resetWs = JSON.parse(cleared.workspaceKey || "{}");
      assertEq(resetWs.savedBatches?.length ?? -1, 0, "reset must clear saved batches");
      assertEq(cleared.memoryKey, null, "reset must clear memory storage");
      assert(cleared.startNode, "canvas should return to the Start node after reset");
      assertEq(cleared.accounts, 0, "no account nodes should remain after reset");
    });

    // ===== 6e. Signal Flow: node pipeline, status chain, filters =====
    await test("single-page Signal Flow: pipeline reflects status changes, status chain persists, filters narrow account nodes", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await openTab("results");
      await sleep(400);

      const initial = await evalJs(`({
        nodes: document.querySelectorAll("#flow ol li").length,
        cards: document.querySelectorAll("[data-account-node]").length,
        outreach: (document.querySelector('#flow a[aria-label^="Outreach"]')?.getAttribute("aria-label") ?? "").includes("2 contacted · 1 replied"),
        scoreRings: document.querySelectorAll("[data-account-node] svg circle.ring-draw").length,
      })`);
      assertEq(initial.nodes, 5, "pipeline should render 5 nodes");
      assertEq(initial.cards, 5, "account nodes should render for the saved batch");
      assert(initial.outreach, "pipeline outreach metric missing initial counts");
      assertEq(initial.scoreRings, 5, "account nodes should render score rings");
      const favicons = await evalJs(`document.querySelectorAll('[data-account-node] img[src*="favicon"]').length`);
      assertEq(favicons, 5, "account nodes should render real favicon images");

      // Mark Cooper Climate Control (currently not contacted) as contacted via the inline status chain
      const clickedContacted = await evalJs(`(() => {
        const btn = document.querySelector('button[aria-label="Mark Cooper Climate Control as contacted"]');
        if (!btn) return false;
        btn.click();
        return true;
      })()`);
      assert(clickedContacted, "status chain Contacted button missing on account node");
      await sleep(350);
      const afterContacted = await evalJs(`({
        stored: JSON.parse(localStorage.getItem("salvo_angle_memory_v1")).outcomes["cooperclimatecontrol.com"]?.status ?? null,
        pressed: document.querySelector('button[aria-label="Mark Cooper Climate Control as contacted"]')?.getAttribute("aria-pressed"),
        pipeline: (document.querySelector('#flow a[aria-label^="Outreach"]')?.getAttribute("aria-label") ?? "").includes("3 contacted · 1 replied"),
      })`);
      assertEq(afterContacted.stored, "contacted", "status chain did not persist contacted");
      assertEq(afterContacted.pressed, "true", "status chain aria-pressed not updated");
      assert(afterContacted.pipeline, "pipeline outreach metric did not update");

      // Replied step
      await evalJs(`document.querySelector('button[aria-label="Mark Cooper Climate Control as replied"]')?.click()`);
      await sleep(350);
      const afterReplied = await evalJs(`({
        stored: JSON.parse(localStorage.getItem("salvo_angle_memory_v1")).outcomes["cooperclimatecontrol.com"]?.status ?? null,
        pipeline: (document.querySelector('#flow a[aria-label^="Outreach"]')?.getAttribute("aria-label") ?? "").includes("3 contacted · 2 replied"),
      })`);
      assertEq(afterReplied.stored, "replied", "status chain did not persist replied");
      assert(afterReplied.pipeline, "pipeline replied metric did not update");

      // Filter chips narrow account nodes
      const filterResult = await evalJs(`(() => {
        const chip = Array.from(document.querySelectorAll('#results [aria-label="Filter accounts"] button')).find((b) => b.innerText.startsWith("Replied"));
        if (!chip) return null;
        chip.click();
        return true;
      })()`);
      assert(filterResult, "status filter chip missing");
      await sleep(350);
      const filtered = await evalJs(`({
        cards: Array.from(document.querySelectorAll("[data-account-node]")).map((n) => n.getAttribute("data-account-node")),
        pressed: Array.from(document.querySelectorAll('#results [aria-label="Filter accounts"] button')).find((b) => b.innerText.startsWith("Replied"))?.getAttribute("aria-pressed"),
      })`);
      assertEq(filtered.cards.length, 2, "Replied filter should show 2 accounts");
      assert(filtered.cards.includes("applewoodfixit.com") && filtered.cards.includes("cooperclimatecontrol.com"), "Replied filter returned wrong accounts");
      assertEq(filtered.pressed, "true", "filter chip aria-pressed not set");

      // Reset to all via chip
      await evalJs(`Array.from(document.querySelectorAll('#results [aria-label="Filter accounts"] button')).find((b) => b.innerText.startsWith("All"))?.click()`);
      await sleep(300);
      assertEq(await evalJs(`document.querySelectorAll("[data-account-node]").length`), 5, "All filter should restore 5 account nodes");
    });

    // ===== 6f. Export / backup / ICS / Markdown + funnel + undo delete =====
    await test("export & backup: JSON backup, ICS calendar, Markdown plan, funnel card, undo delete", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await openTab("profile");
      await sleep(300);
      const cards = await evalJs(`({
        backup: document.body.innerText.includes("Export backup (JSON)"),
        restore: document.body.innerText.includes("Import backup"),
        markdown: document.body.innerText.includes("Export plan (Markdown)"),
        ics: document.body.innerText.includes("Export follow-ups (ICS)"),
        print: document.body.innerText.includes("Print"),
        offers: document.body.innerText.includes("Saved offers"),
      })`);
      assert(cards.backup && cards.restore && cards.markdown && cards.ics && cards.print && cards.offers, "export & backup cards incomplete");

      await evalJs(`(() => {
        window.__blobs = [];
        URL.createObjectURL = (blob) => { window.__blobs.push(blob); return "blob:test"; };
        URL.revokeObjectURL = () => {};
        HTMLAnchorElement.prototype.click = function () {};
      })()`);
      await clickText("button", "Export backup (JSON)");
      await sleep(250);
      await clickText("button", "Export follow-ups (ICS)");
      await sleep(250);
      await clickText("button", "Export plan (Markdown)");
      await sleep(300);
      const blobs = await evalJs(`(async () => {
        const out = [];
        for (const b of window.__blobs) out.push(await b.text());
        return out;
      })()`);
      assert(blobs.some((t) => t.includes('"workspace"') && t.includes('"memory"')), "JSON backup content missing");
      assert(blobs.some((t) => t.includes("BEGIN:VCALENDAR") && t.includes("Day 3 follow-up")), "ICS follow-up calendar missing events");
      assert(blobs.some((t) => t.startsWith("# Weekly plan") && t.includes("**Subject:**")), "Markdown weekly plan content missing");

      // Funnel card + compare batches + CSV format select + suppression card + PWA manifest
      await openTab("dashboard");
      const funnel = await evalJs(`(() => { const t = document.body.innerText.toLowerCase(); return t.includes("batch funnel") && t.includes("worth tuesday") && t.includes("researched"); })()`);
      assert(funnel, "batch funnel card missing");
      const extras = await evalJs(`({
        compare: document.body.innerText.includes("Compare batches"),
        manifest: !!document.querySelector('link[rel="manifest"]'),
      })`);
      assert(extras.compare, "compare batches card missing");
      assert(extras.manifest, "PWA manifest link missing");
      await openTab("profile");
      const settingsExtras = await evalJs(`({
        csvFormat: !!document.querySelector('select[aria-label="CSV format"]'),
        exportCsv: document.body.innerText.includes("Export CSV"),
        suppressCard: document.body.innerText.includes("Suppressed domains (do not contact)"),
      })`);
      assert(settingsExtras.csvFormat && settingsExtras.exportCsv, "CSV format export controls missing");
      assert(settingsExtras.suppressCard, "suppressed domains card missing");

      // Undo delete saved batch
      await openTab("dashboard");
      await evalJs(`document.querySelector('button[aria-label="Delete saved batch"]')?.click()`);
      await sleep(350);
      const afterDelete = await evalJs(`({
        toast: document.body.innerText.includes("Batch deleted."),
        count: JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.length,
      })`);
      assert(afterDelete.toast, "delete toast with Undo missing");
      assertEq(afterDelete.count, 1, "delete should remove one batch");
      await clickText("button", "Undo");
      await sleep(400);
      const afterUndo = await evalJs(`JSON.parse(localStorage.getItem("salvo_demo_workspace_v1")).savedBatches.length`);
      assertEq(afterUndo, 2, "Undo should restore the deleted batch");
    });

    // ===== 6g. Setup form dedupe + saved offers + CSV import =====
    await test("setup form: known-domain warnings, skip toggle, saved offers, CSV import", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await sleep(400);
      await clickText("button", "Edit inputs");
      await sleep(450);
      const dedupe = await evalJs(`({
        warn: document.body.innerText.includes("Already in your local memory"),
        toggle: !!document.querySelector("#setup-skip-known"),
        tone: !!document.querySelector("#setup-tone"),
        precheck: document.body.innerText.includes("Check domains"),
        btn: Array.from(document.querySelectorAll('[aria-label="Batch setup form"] button')).map((b) => b.innerText).join(" | "),
      })`);
      assert(dedupe.warn && dedupe.toggle, "known-domain warning/skip toggle missing");
      assert(dedupe.btn.includes("Research These 3 Live"), `skip toggle should reduce 5 domains to 3 (got: ${dedupe.btn})`);
      await evalJs(`document.querySelector("#setup-skip-known")?.click()`);
      await sleep(300);
      const afterUnskip = await evalJs(`Array.from(document.querySelectorAll('[aria-label="Batch setup form"] button')).map((b) => b.innerText).join(" | ")`);
      assert(afterUnskip.includes("Research These 5 Live"), "unchecking skip should restore all 5 domains");

      // Saved offers library
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(250);
      await openTab("profile");
      await evalJs(`Array.from(document.querySelectorAll("button")).find((b) => b.innerText.includes("Save current defaults to library"))?.click()`);
      await sleep(300);
      const library = await evalJs(`({
        listed: document.body.innerText.includes("Saved offers") && document.body.innerText.includes("Use"),
        stored: JSON.parse(localStorage.getItem("salvo_offer_library_v1") || "[]").length,
      })`);
      assert(library.stored >= 1 && library.listed, "saved offer library not populated");

      await showCanvas();
      await clickText("button", "Edit inputs");
      await sleep(400);
      const offerSelect = await evalJs(`!!document.querySelector("#setup-offers")`);
      assert(offerSelect, "setup form should show saved offers selector");

      // CSV import via the hidden file input (DataTransfer not needed: set files through CDP is unavailable, so test paste merge path instead)
      const imported = await evalJs(`(() => {
        const ta = document.querySelector("#setup-domains");
        if (!ta) return false;
        const ev = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
        Object.defineProperty(ev, "clipboardData", { value: { getData: () => ["domain,company", "new-one.com,One", "new-two.com,Two"].join(String.fromCharCode(10)) } });
        ta.dispatchEvent(ev);
        return true;
      })()`);
      assert(imported, "could not simulate CSV paste");
      await sleep(300);
      const pasteResult = await evalJs(`({
        value: document.querySelector("#setup-domains")?.value ?? "",
        note: document.body.innerText.includes("Imported 2 new domains"),
      })`);
      assert(pasteResult.value.includes("new-one.com") && pasteResult.value.includes("new-two.com"), "CSV paste should extract the domain column");
      assert(pasteResult.note, "CSV import note missing");
    });

    // ===== 7. Keyboard: Esc closes How-it-works modal =====
    await test("keyboard: Esc closes How it works modal; no focus trap", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await clickFirst('button[aria-label="How it works"]');
      await sleep(250);
      assert(await evalJs(`!!document.querySelector('[role="dialog"]')`), "modal did not open");
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(250);
      assert(!(await evalJs(`!!document.querySelector('[role="dialog"]')`)), "Esc did not close modal");
    });

    // ===== 8. Overflow matrix: every route + every tab at 3 viewports =====
    // ===== 7b. P0 features: reply triage, sender health DNS, contact quality, subject audit =====
    await test("P0: reply triage classifies + applies outcome, sender health checks DNS, contact quality + subject audit", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await sleep(500);

      // Open Cooper Climate Control account drawer from canvas node
      const opened = await evalJs(`(() => {
        const node = document.querySelector('[data-account-node="cooperclimatecontrol.com"]');
        const btn = node?.querySelector("button");
        if (!btn) return false;
        btn.click();
        return true;
      })()`);
      assert(opened, "account node button missing");
      await sleep(450);

      const drawerText = await evalJs(`document.querySelector('[role="dialog"]')?.innerText ?? ""`);
      assert(/Reply triage/i.test(drawerText), "drawer missing Reply triage panel");
      assert(/shared inbox|named mailbox|free-mail/i.test(drawerText), "contact hint quality label missing");
      assert(/Send-Readiness Audit/i.test(drawerText), "send-readiness audit missing");
      assert(/Subject line deliverable/i.test(drawerText), "subject line check missing from honesty audit");

      // Mark Contacted → Email 1 is logged into the conversation thread
      const contacted = await evalJs(`(() => {
        const b = document.querySelector('[role="dialog"] button[aria-label="Mark Cooper Climate Control as contacted"]');
        if (!b) return false;
        b.click();
        return true;
      })()`);
      assert(contacted, "status chain Contacted button missing in drawer");
      await sleep(450);
      const afterContact = await evalJs(`({
        drawer: document.querySelector('[role="dialog"]')?.innerText ?? "",
        thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
      })`);
      assert(/Conversation history/i.test(afterContact.drawer), "conversation history missing after Contacted");
      assertEq(afterContact.thread.length, 1, "Contacted should log Email 1 into the thread");
      assertEq(afterContact.thread[0].step, "day0", "first thread message should be Email 1");
      assert(!afterContact.thread[0].body.includes("[[sig:"), "thread body should strip signal markers");

      // Paste an interested reply and triage it (model sees the thread history)
      const filled = await evalJs(`(() => {
        const ta = document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]');
        if (!ta) return false;
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
        setter.call(ta, "Yes — how much does it cost for a shop like ours?");
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()`);
      assert(filled, "reply textarea missing");
      await sleep(150);
      const clickedTriage = await evalJs(`(() => {
        const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Triage reply"));
        if (!btn) return false;
        btn.click();
        return true;
      })()`);
      assert(clickedTriage, "Triage reply button missing");
      await waitFor(
        `(() => { const d = document.querySelector('[role="dialog"]'); if (!d) return false; const t = d.innerText; return /Interested/i.test(t) && !!d.querySelector('textarea[aria-label="Suggested reply draft"]'); })()`,
        25000,
        "reply triage result",
      );
      const triaged = await evalJs(`({
        drawer: document.querySelector('[role="dialog"]')?.innerText ?? "",
        draft: document.querySelector('[role="dialog"] textarea[aria-label="Suggested reply draft"]')?.value ?? "",
        thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
      })`);
      assert(triaged.draft.length > 20, "editable suggested reply draft missing");
      assert(/Reply received/i.test(triaged.drawer) && /AI ·/.test(triaged.drawer), "history should show inbound reply with AI triage");
      assertEq(triaged.thread.length, 2, "inbound reply should be logged in the thread");
      assertEq(triaged.thread[1].direction, "in", "second thread message should be inbound");
      assertEq(triaged.thread[1].triage?.classification, "interested", "triage should attach to inbound message");

      // Edit the draft, then log it as sent → outbound reply appears in the thread
      const edited = await evalJs(`(() => {
        const ta = document.querySelector('[role="dialog"] textarea[aria-label="Suggested reply draft"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
        setter.call(ta, ta.value + " (edited)");
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        return ta.value;
      })()`);
      assert(edited.includes("(edited)"), "draft edit failed");
      await sleep(100);
      await evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Log reply as sent"))?.click()`);
      await sleep(450);
      const afterSend = await evalJs(`({
        drawer: document.querySelector('[role="dialog"]')?.innerText ?? "",
        thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
      })`);
      assert(/Your reply/i.test(afterSend.drawer) && /logged as sent/i.test(afterSend.drawer), "sent reply should appear in history");
      assertEq(afterSend.thread.length, 3, "sent reply should be logged in the thread");
      assertEq(afterSend.thread[2].direction, "out", "third thread message should be outbound");
      assert(afterSend.thread[2].body.includes("(edited)"), "sent reply should use the edited draft");

      // Second reply (multi-turn): unsubscribe → triage → apply Lost + suppress
      await evalJs(`(() => {
        const ta = document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
        setter.call(ta, "Actually, please unsubscribe me from your list.");
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()`);
      await sleep(150);
      await evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Triage reply"))?.click()`);
      await waitFor(
        `(() => { const t = document.querySelector('[role="dialog"]')?.innerText ?? ""; const th = JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || []; return th.length === 4 && /Unsubscribe/i.test(t) && Array.from(document.querySelectorAll('[role="dialog"] button')).some((b) => b.innerText.includes("Apply: mark")); })()`,
        25000,
        "second reply triage result",
      );
      const second = await evalJs(`({
        applyBtn: Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Apply: mark"))?.innerText ?? "",
        thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
      })`);
      assert(second.applyBtn.includes("Lost") && second.applyBtn.includes("suppress"), "apply button should mark Lost + suppress");
      assertEq(second.thread[3].triage?.classification, "unsubscribe", "second triage should classify unsubscribe");

      // Apply → outcome Lost + domain suppressed
      await evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Apply: mark"))?.click()`);
      await sleep(450);
      const applied = await evalJs(`({
        outcome: JSON.parse(localStorage.getItem("salvo_angle_memory_v1") || "{}").outcomes?.["cooperclimatecontrol.com"]?.status ?? null,
        suppressed: (JSON.parse(localStorage.getItem("salvo_suppression_v1") || "[]")).some((e) => e && e.domain === "cooperclimatecontrol.com"),
        appliedNote: document.querySelector('[role="dialog"]')?.innerText.includes("Applied") ?? false,
      })`);
      assertEq(applied.outcome, "lost", "triage apply did not mark Lost");
      assert(applied.suppressed, "unsubscribe triage did not suppress domain");
      assert(applied.appliedNote, "applied confirmation missing");

      // Close drawer
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(250);

      // Sender health card in Settings: check DNS for stripe.com
      await openTab("settings");
      await sleep(300);
      assert(await evalJs(`document.body.innerText.includes("Sender health (deliverability)")`), "sender health card missing");
      const dnsFocused = await evalJs(`(() => {
        const input = document.getElementById("sender-domain");
        if (!input) return false;
        input.focus();
        input.select();
        return true;
      })()`);
      assert(dnsFocused, "sender domain input missing");
      await S("Input.insertText", { text: "stripe.com" });
      await sleep(250);
      await evalJs(`Array.from(document.querySelectorAll("#settings button")).find((b) => b.innerText.includes("Check DNS"))?.click()`);
      await waitFor(
        `(() => { const t = document.getElementById("settings")?.innerText ?? ""; return /ready to send|needs work|dns check failed|network error|dns lookup failed/i.test(t); })()`,
        15000,
        "dns check result",
      );
      const dnsText = await evalJs(`document.getElementById("settings")?.innerText ?? ""`);
      assert(
        dnsText.includes("MX records") && dnsText.includes("SPF") && dnsText.includes("DKIM") && dnsText.includes("DMARC"),
        "DNS checklist rows missing",
      );
      assert(
        /ready to send|needs work/i.test(dnsText),
        "DNS verdict badge missing",
      );
    });

    // ===== 7c. P0/P1 additions: OOO keeps sequence, replies inbox, reminders, override, pacing, analytics =====
    await test("P0/P1: OOO keeps sequence, Replies inbox in Today, reminders, manual override, pacing + reply analytics", async () => {
      await setViewport(VIEWPORTS[1]);
      await seedWorkspace();
      await sleep(500);
      const pasteReply = async (text) => {
        await evalJs(`(() => {
          const ta = document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]');
          const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
          setter.call(ta, ${JSON.stringify(text)});
          ta.dispatchEvent(new Event("input", { bubbles: true }));
          return true;
        })()`);
        await sleep(150);
        await evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Triage reply"))?.click()`);
      };
      const readThread = () => evalJs(`JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || []`);

      // Open Cooper drawer → mark Contacted (logs Email 1)
      await evalJs(`document.querySelector('[data-account-node="cooperclimatecontrol.com"] button')?.click()`);
      await sleep(500);
      await evalJs(`document.querySelector('[role="dialog"] button[aria-label$=" as contacted"]')?.click()`);
      await sleep(400);

      // Out-of-office reply → triage must NOT stop the sequence
      await pasteReply("I am out of the office until Monday with limited access to email.");
      await waitFor(
        `(() => { const th = JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || []; return th.length === 2 && Boolean(th[1]?.triage) && Array.from(document.querySelectorAll('[role="dialog"] button')).some((b) => b.innerText.includes("Apply: mark")); })()`,
        25000,
        "ooo triage result",
      ).catch(async (e) => {
        const diag = await evalJs(`({
          thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || null,
          dialog: (document.querySelector('[role="dialog"]')?.innerText ?? "").slice(-700),
          hasTextarea: !!document.querySelector('[role="dialog"] textarea[aria-label="Prospect reply text"]'),
        })`);
        throw new Error(e.message + " :: " + JSON.stringify(diag));
      });
      const ooo = await evalJs(`({
        applyBtn: Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Apply: mark"))?.innerText ?? "",
        thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
      })`);
      assert(ooo.applyBtn.includes("Contacted") && !ooo.applyBtn.includes("Lost"), "OOO apply button should mark Contacted (no suppression)");
      assertEq(ooo.thread[1]?.triage?.classification, "out_of_office", "OOO should classify as out_of_office");
      await evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Apply: mark"))?.click()`);
      await sleep(450);
      const afterOoo = await evalJs(`({
        outcome: JSON.parse(localStorage.getItem("salvo_angle_memory_v1") || "{}").outcomes?.["cooperclimatecontrol.com"]?.status ?? null,
        suppressed: (JSON.parse(localStorage.getItem("salvo_suppression_v1") || "[]")).some((e) => e && e.domain === "cooperclimatecontrol.com"),
      })`);
      assertEq(afterOoo.outcome, "contacted", "OOO apply should keep status Contacted");
      assert(!afterOoo.suppressed, "OOO must never suppress the domain");
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(300);

      // Today → Replies awaiting your answer → Open conversation reopens the drawer on canvas
      await openTab("today");
      await sleep(400);
      const todayText = await evalJs(`document.getElementById("today")?.innerText ?? ""`);
      assert(/Replies awaiting your answer/i.test(todayText) && /Cooper Climate Control/.test(todayText), "Today should list the unanswered reply");
      await evalJs(`Array.from(document.querySelectorAll("#today button")).find((b) => b.innerText.includes("Open conversation"))?.click()`);
      await sleep(800);
      const reopened = await evalJs(`({
        dialog: !!document.querySelector('[role="dialog"]'),
        canvas: !document.querySelector("#flow")?.offsetParent,
      })`);
      assert(reopened.dialog && reopened.canvas, "Open conversation should switch to canvas and open the drawer");
      await sleep(300);

      // "Not now" reply → reminder buttons → stored locally
      await pasteReply("Not right now — circle back next quarter.");
      await waitFor(
        `(() => { const t = document.querySelector('[role="dialog"]')?.innerText ?? ""; return /Not now/i.test(t) && /Remind me/i.test(t); })()`,
        25000,
        "not_now triage result",
      );
      await evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.trim() === "In 2 weeks")?.click()`);
      await sleep(350);
      const rem = await evalJs(`JSON.parse(localStorage.getItem("salvo_reminders_v1") || "{}")["cooperclimatecontrol.com"] || null`);
      assert(rem && new Date(rem.dueAt).getTime() > Date.now(), "reminder should be stored with a future due date");

      // Manual override: wrong class → Interested
      await evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.getAttribute("aria-pressed") !== null && b.innerText.trim().toLowerCase() === "interested")?.click()`);
      await sleep(450);
      const overridden = await evalJs(`({
        thread: JSON.parse(localStorage.getItem("salvo_threads_v1") || "{}")["cooperclimatecontrol.com"] || [],
        applyBtn: Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.innerText.includes("Apply: mark"))?.innerText ?? "",
      })`);
      assertEq(overridden.thread[2]?.triage?.classification, "interested", "override should update the thread triage");
      assert(overridden.applyBtn.includes("Replied"), "apply button should follow the overridden class");
      await evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await sleep(300);

      // Make the reminder due → appears in Today → Done removes it
      await evalJs(`(() => {
        const s = JSON.parse(localStorage.getItem("salvo_reminders_v1") || "{}");
        s["cooperclimatecontrol.com"].dueAt = new Date(Date.now() - 86400000).toISOString();
        localStorage.setItem("salvo_reminders_v1", JSON.stringify(s));
        window.dispatchEvent(new CustomEvent("salvo-reminders-change"));
        return true;
      })()`);
      await openTab("today");
      await sleep(450);
      const todayDue = await evalJs(`document.getElementById("today")?.innerText ?? ""`);
      assert(/Reconnect reminders due/i.test(todayDue) && /Cooper Climate Control/.test(todayDue), "due reminder should appear in Today");
      await evalJs(`Array.from(document.querySelectorAll("#today button")).find((b) => b.innerText.trim() === "Done")?.click()`);
      await sleep(350);
      const remAfter = await evalJs(`Object.keys(JSON.parse(localStorage.getItem("salvo_reminders_v1") || "{}")).length`);
      assertEq(remAfter, 0, "Done should remove the reminder");

      // Sender health shows local sending pace (Email 1 logged today)
      await openTab("settings");
      await sleep(400);
      const health = await evalJs(`document.getElementById("sender-domain")?.closest("section")?.innerText ?? ""`);
      assert(/Sending pace/i.test(health) && /Sent today 1\b/i.test(health), "sender health should show sending pace with 1 sent today");

      // Reply outcomes analytics card reflects the thread
      await openTab("batches");
      await sleep(400);
      const batches = await evalJs(`document.getElementById("batches")?.innerText ?? ""`);
      assert(/Reply outcomes/i.test(batches) && /Interested:/i.test(batches), "reply outcomes card should summarize triage classes");
    });

    await test("zero horizontal overflow at 1440×900, 1280×800, 375×812 across /, /login and all /app sections", async () => {
      for (const vp of VIEWPORTS) {
        await setViewport(vp);
        await goto("/");
        let info = await overflowInfo();
        assert(info.ok, `overflow / @ ${vp.name}: ${info.sw} > ${info.cw}`);
        await clearAuth();
        await goto("/login");
        info = await overflowInfo();
        assert(info.ok, `overflow /login @ ${vp.name}: ${info.sw} > ${info.cw}`);
        await seedWorkspace();
        await showCanvas();
        info = await overflowInfo();
        assert(info.ok, `overflow /app canvas @ ${vp.name}: ${info.sw} > ${info.cw}`);
        for (const tab of ["dashboard", "researcher", "weekly", "profile"]) {
          await openTab(tab);
          await sleep(250);
          info = await overflowInfo();
          assert(
            info.ok,
            `overflow /app#${tab} @ ${vp.name}: ${info.sw} > ${info.cw}`,
          );
        }
      }
    });

    // ===== 9. Zero console / page errors across the entire run =====
    await test("zero console errors and zero uncaught page errors across the whole suite", async () => {
      assertEq(
        consoleErrors.length,
        0,
        `unexpected browser errors:\n  ${consoleErrors.join("\n  ")}`,
      );
    });
  } finally {
    try {
      cdp.ws.close();
    } catch {}
    try {
      chrome.child.kill("SIGKILL");
    } catch {}
    try {
      rmSync(chrome.profileDir, { recursive: true, force: true });
    } catch {}
    if (serverChild) {
      try {
        process.kill(-serverChild.pid, "SIGTERM");
      } catch {}
    }
  }

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length > 0) {
    for (const f of failures) console.log(`FAIL: ${f.name} — ${f.message}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
