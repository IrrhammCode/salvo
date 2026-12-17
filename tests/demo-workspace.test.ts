import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  DEMO_PROFILES,
  DEMO_WORKSPACE_STORAGE_KEY,
  MAX_SAVED_BATCHES,
  createDefaultDemoWorkspace,
  deleteSavedBatch,
  getDemoProfile,
  loadDemoWorkspace,
  profileIdForPreset,
  resetDemoWorkspace,
  sanitizeNextPath,
  saveBatchToHistory,
  switchDemoProfile,
  updateProfileDefaults,
  updateSavedBatch,
  type DemoProfileId,
  type SavedWeeklyBatch,
} from "../src/lib/demo-workspace.ts";
import { FOUNDER_PRESETS } from "../src/lib/presets.ts";

function createFakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, String(value));
    },
  } as Storage;
}

function installWindow(storage: Storage) {
  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: storage,
  };
}

function uninstallWindow() {
  delete (globalThis as unknown as { window?: unknown }).window;
}

function makeBatch(
  profileId: DemoProfileId,
  overrides: Partial<SavedWeeklyBatch> = {},
): Omit<SavedWeeklyBatch, "id" | "savedAt"> {
  return {
    profileId,
    presetId: profileId === "saas" ? "founder-saas" : "founder-services",
    presetTag: null,
    offer: "Offer text for testing",
    targetPersona: "Owner",
    angle: "default",
    domainsInput: "linear.app",
    elapsedMs: 5000,
    totalTokens: 1200,
    aggregateTokensPerSec: 240,
    model: "deepseek-v4p1-flash-1214-ultrafast",
    rows: [],
    verdict: null,
    angleSnapshots: {},
    ...overrides,
  };
}

let storage: Storage;

beforeEach(() => {
  storage = createFakeStorage();
  installWindow(storage);
});

afterEach(() => {
  uninstallWindow();
});

test("SSR-safe: no window returns default store and helpers never throw", () => {
  uninstallWindow();
  const store = loadDemoWorkspace();
  assert.equal(store.activeProfileId, "services");
  assert.equal(store.savedBatches.length, 0);
  assert.equal(store.version, 1);
  assert.doesNotThrow(() => switchDemoProfile("saas"));
  assert.doesNotThrow(() => updateProfileDefaults("saas", { offer: "x" }));
  assert.doesNotThrow(() => saveBatchToHistory(makeBatch("services")));
  assert.doesNotThrow(() => deleteSavedBatch("nope"));
  assert.doesNotThrow(() => resetDemoWorkspace());
});

test("demo founder profiles: Irham (services) and Alex (saas) with exact contract fields", () => {
  assert.equal(DEMO_PROFILES.length, 2);
  const irham = getDemoProfile("services");
  assert.equal(irham.name, "Irham");
  assert.equal(irham.email, "irham@demo.salvo");
  assert.equal(irham.role, "Solo Services Founder");
  assert.equal(irham.presetId, "founder-services");
  assert.match(irham.focus, /HVAC & Plumbing/);

  const alex = getDemoProfile("saas");
  assert.equal(alex.name, "Alex");
  assert.equal(alex.email, "alex@demo.salvo");
  assert.equal(alex.role, "Solo SaaS Founder");
  assert.equal(alex.presetId, "founder-saas");
  assert.match(alex.focus, /docs-to-pipeline/);

  assert.equal(profileIdForPreset("founder-services"), "services");
  assert.equal(profileIdForPreset("founder-saas"), "saas");
  assert.equal(profileIdForPreset("unknown"), null);

  // Default offers stay in lockstep with the live-crawl-verified presets
  for (const profile of DEMO_PROFILES) {
    const preset = FOUNDER_PRESETS.find((p) => p.id === profile.presetId);
    assert.ok(preset, `preset ${profile.presetId} exists`);
    assert.equal(profile.defaultOffer, preset.offer);
    assert.equal(profile.defaultTargetPersona, preset.targetPersona);
  }
});

test("sanitizeNextPath only allows in-app /app destinations", () => {
  assert.equal(sanitizeNextPath(null), "/app");
  assert.equal(sanitizeNextPath(undefined), "/app");
  assert.equal(sanitizeNextPath(""), "/app");
  assert.equal(sanitizeNextPath("/app"), "/app");
  assert.equal(sanitizeNextPath("/app/"), "/app/");
  assert.equal(
    sanitizeNextPath("/app?preset=founder-saas&autorun=1"),
    "/app?preset=founder-saas&autorun=1",
  );
  assert.equal(sanitizeNextPath("  /app?preset=founder-services  "), "/app?preset=founder-services");
  // Reject everything outside /app
  assert.equal(sanitizeNextPath("/login"), "/app");
  assert.equal(sanitizeNextPath("/application"), "/app");
  assert.equal(sanitizeNextPath("//evil.example/app"), "/app");
  assert.equal(sanitizeNextPath("https://evil.example/app"), "/app");
  assert.equal(sanitizeNextPath("/app\\..\\evil"), "/app");
  assert.equal(sanitizeNextPath("/app?x=https://evil.example"), "/app");
});

test("cold visit starts on the default demo profile with no fake history", () => {
  const store = loadDemoWorkspace();
  assert.equal(store.activeProfileId, "services");
  assert.deepEqual(store.savedBatches, []);
  assert.equal(store.profileDefaults.services.offer, getDemoProfile("services").defaultOffer);
  assert.equal(store.profileDefaults.saas.targetPersona, "Founder or Head of Growth");
});

test("switchDemoProfile persists the active profile and ignores invalid ids", () => {
  let store = switchDemoProfile("saas");
  assert.equal(store.activeProfileId, "saas");
  assert.equal(loadDemoWorkspace().activeProfileId, "saas");

  store = switchDemoProfile("bogus" as DemoProfileId);
  assert.equal(store.activeProfileId, "services");
});

test("updateProfileDefaults updates one profile without touching the other", () => {
  const store = updateProfileDefaults("saas", {
    offer: "  Custom SaaS offer  ",
    targetPersona: "Head of Growth",
  });
  assert.equal(store.profileDefaults.saas.offer, "Custom SaaS offer");
  assert.equal(store.profileDefaults.saas.targetPersona, "Head of Growth");
  assert.equal(
    store.profileDefaults.services.offer,
    getDemoProfile("services").defaultOffer,
  );

  // Blank input keeps the previous value instead of erasing defaults
  const next = updateProfileDefaults("saas", { offer: "   " });
  assert.equal(next.profileDefaults.saas.offer, "Custom SaaS offer");

  assert.equal(loadDemoWorkspace().profileDefaults.saas.offer, "Custom SaaS offer");
});

test("saveBatchToHistory assigns id/savedAt, prepends newest, and caps at last 8", () => {
  for (let i = 0; i < 10; i += 1) {
    saveBatchToHistory(makeBatch("services", { offer: `Offer ${i}` }));
  }
  const store = loadDemoWorkspace();
  assert.equal(store.savedBatches.length, MAX_SAVED_BATCHES);
  assert.equal(store.savedBatches.length, 8);
  assert.equal(store.savedBatches[0].offer, "Offer 9");
  assert.equal(store.savedBatches[7].offer, "Offer 2");
  assert.ok(store.savedBatches[0].id.length > 0);
  assert.ok(!Number.isNaN(Date.parse(store.savedBatches[0].savedAt)));
  assert.equal(
    new Set(store.savedBatches.map((b) => b.id)).size,
    MAX_SAVED_BATCHES,
  );
});

test("updateSavedBatch updates in place without duplicating or reordering", () => {
  saveBatchToHistory(makeBatch("services", { id: "first", offer: "First" }));
  saveBatchToHistory(makeBatch("saas", { id: "second", offer: "Second" }));
  const before = loadDemoWorkspace().savedBatches;
  assert.equal(before[0].id, "second");
  const updated = updateSavedBatch({
    ...before[0],
    offer: "Second re-angled",
    angle: "cost",
  });
  assert.equal(updated.savedBatches.length, 2);
  assert.equal(updated.savedBatches[0].id, "second");
  assert.equal(updated.savedBatches[1].id, "first");
  assert.equal(updated.savedBatches[0].offer, "Second re-angled");
  assert.equal(updated.savedBatches[0].angle, "cost");
  assert.equal(updated.savedBatches[0].savedAt, before[0].savedAt);
  assert.equal(loadDemoWorkspace().savedBatches[0].offer, "Second re-angled");

  // Unknown id falls back to saving as a new entry
  const appended = updateSavedBatch({
    ...before[1],
    id: "brand-new",
    offer: "Brand new",
  });
  assert.equal(appended.savedBatches.length, 3);
  assert.equal(appended.savedBatches[0].id, "brand-new");
});

test("deleteSavedBatch removes only the targeted batch", () => {
  saveBatchToHistory(makeBatch("services", { offer: "First" }));
  saveBatchToHistory(makeBatch("saas", { offer: "Second" }));
  const before = loadDemoWorkspace();
  assert.equal(before.savedBatches.length, 2);
  const targetId = before.savedBatches[0].id;
  const after = deleteSavedBatch(targetId);
  assert.equal(after.savedBatches.length, 1);
  assert.equal(after.savedBatches[0].offer, "First");
  assert.equal(loadDemoWorkspace().savedBatches.length, 1);
});

test("resetDemoWorkspace removes the storage key and returns defaults", () => {
  switchDemoProfile("saas");
  updateProfileDefaults("saas", { offer: "Changed offer" });
  saveBatchToHistory(makeBatch("saas"));
  assert.ok(storage.getItem(DEMO_WORKSPACE_STORAGE_KEY));

  const store = resetDemoWorkspace();
  assert.equal(storage.getItem(DEMO_WORKSPACE_STORAGE_KEY), null);
  assert.deepEqual(store, createDefaultDemoWorkspace());
});

test("malformed rows, verdict, and angle snapshots are sanitized instead of crashing", () => {
  storage.setItem(
    DEMO_WORKSPACE_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeProfileId: "services",
      savedBatches: [
        {
          id: "messy-batch",
          savedAt: "2026-12-17T00:00:00.000Z",
          profileId: "services",
          rows: [
            null,
            "garbage",
            { id: "no-domain" },
            { domain: "ok.com", status: "bogus", verdict: "nope", signals: "bad" },
            {
              domain: "full.com",
              status: "done",
              verdict: "contact",
              icpScore: 999,
              signals: [null, { source: "pricing", quote: "Q", whyItMatters: "W" }],
              crawledPages: [{ url: "https://full.com", source: "homepage", title: "T", excerpt: "E" }],
            },
          ],
          verdict: { contactFirst: "not-an-array", skipList: [] },
          angleSnapshots: {
            default: { rowDrafts: "not-a-record" },
            cost: { label: "Cost & Margin", rowDrafts: { r1: null, r2: { emailSubject: "S" } } },
            bogus: { rowDrafts: {} },
          },
        },
      ],
    }),
  );
  const store = loadDemoWorkspace();
  assert.equal(store.savedBatches.length, 1);
  const batch = store.savedBatches[0];
  assert.equal(batch.rows.length, 2);
  const minimal = batch.rows[0];
  assert.equal(minimal.domain, "ok.com");
  assert.equal(minimal.status, "error");
  assert.equal(minimal.verdict, "consider");
  assert.deepEqual(minimal.signals, []);
  assert.equal(minimal.emailBody, "");
  const full = batch.rows[1];
  assert.equal(full.icpScore, 100);
  assert.equal(full.signals.length, 1);
  assert.equal(full.signals[0].source, "pricing");
  assert.equal(full.crawledPages.length, 1);
  assert.equal(batch.verdict, null);
  assert.deepEqual(Object.keys(batch.angleSnapshots), ["cost"]);
  assert.equal(batch.angleSnapshots.cost?.rowDrafts.r2?.emailSubject, "S");
  assert.equal(batch.angleSnapshots.cost?.rowDrafts.r1, undefined);
});

test("corrupt or malformed storage falls back cleanly", () => {
  storage.setItem(DEMO_WORKSPACE_STORAGE_KEY, "{not valid json");
  assert.deepEqual(loadDemoWorkspace(), createDefaultDemoWorkspace());

  storage.setItem(
    DEMO_WORKSPACE_STORAGE_KEY,
    JSON.stringify({
      activeProfileId: "hacker",
      profileDefaults: { services: { offer: "", targetPersona: "x" }, saas: "nope" },
      savedBatches: [
        { id: "ok", savedAt: "2026-12-17T00:00:00.000Z", rows: [], profileId: "saas" },
        { id: "", savedAt: "x", rows: [] },
        "garbage",
        { id: "bad-rows", savedAt: "2026-12-17T00:00:00.000Z", rows: "no" },
      ],
    }),
  );
  const store = loadDemoWorkspace();
  assert.equal(store.activeProfileId, "services");
  assert.equal(store.profileDefaults.services.offer, getDemoProfile("services").defaultOffer);
  assert.equal(store.profileDefaults.saas.targetPersona, "Founder or Head of Growth");
  assert.equal(store.savedBatches.length, 1);
  assert.equal(store.savedBatches[0].id, "ok");
  assert.equal(store.savedBatches[0].profileId, "saas");
});
