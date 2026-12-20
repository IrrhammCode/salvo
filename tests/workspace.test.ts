import test from "node:test";
import assert from "node:assert/strict";

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

function installStorage() {
  const storage = makeStorage();
  // @ts-expect-error minimal localStorage shim for node tests
  globalThis.window = { localStorage: storage };
  return storage;
}

const lib = await import("../src/lib/workspace.ts");

function baseRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "r1",
    domain: "acme.com",
    companyName: "Acme",
    status: "done",
    verdict: "contact",
    verdictReason: "Good fit",
    icpScore: 80,
    signals: [],
    emailSubject: "Hi",
    emailBody: "Body",
    followupDay3: "",
    followupDay7: "",
    linkedinDm: "",
    angle: "default",
    crawledPages: [],
    crawlStatus: "ok",
    crawlMs: 100,
    inferenceMs: 200,
    ttftMs: 50,
    completionTokens: 100,
    tokensPerSec: 200,
    ...overrides,
  };
}

test("createDefaultWorkspace starts with blank defaults and no batches", () => {
  const store = lib.createDefaultWorkspace();
  assert.equal(store.version, 2);
  assert.equal(store.name, "");
  assert.deepEqual(store.defaults, { offer: "", targetPersona: "" });
  assert.deepEqual(store.savedBatches, []);
});

test("updateWorkspaceDefaults persists offer and target buyer", () => {
  installStorage();
  const next = lib.updateWorkspaceDefaults({
    offer: "Website rebuild for HVAC",
    targetPersona: "Owner",
  });
  assert.equal(next.defaults.offer, "Website rebuild for HVAC");
  assert.equal(next.defaults.targetPersona, "Owner");
  assert.equal(lib.loadWorkspace().defaults.offer, "Website rebuild for HVAC");
});

test("legacy demo-profile storage migrates to single workspace defaults", () => {
  const storage = installStorage();
  storage.setItem(
    lib.DEMO_WORKSPACE_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeProfileId: "services",
      profileDefaults: {
        services: { offer: "Legacy offer text here", targetPersona: "Legacy buyer" },
        saas: { offer: "Other", targetPersona: "Other" },
      },
      savedBatches: [],
    }),
  );
  const store = lib.loadWorkspace();
  assert.equal(store.version, 2);
  assert.equal(store.defaults.offer, "Legacy offer text here");
  assert.equal(store.defaults.targetPersona, "Legacy buyer");
});

test("save, update, delete and restore saved batch round-trip", () => {
  installStorage();
  const store = lib.saveBatchToHistory({
    profileId: "local",
    presetId: null,
    presetTag: null,
    offer: "Offer",
    targetPersona: "Owner",
    angle: "default",
    domainsInput: "acme.com",
    elapsedMs: 4800,
    totalTokens: 1000,
    aggregateTokensPerSec: 200,
    model: "nexus",
    rows: [baseRow() as never],
    verdict: null,
    angleSnapshots: {},
  });
  assert.equal(store.savedBatches.length, 1);
  const batch = store.savedBatches[0];
  const updated = lib.updateSavedBatch({
    ...batch,
    rows: [baseRow({ emailSubject: "Edited subject" }) as never],
  });
  assert.equal(updated.savedBatches[0].rows[0].emailSubject, "Edited subject");
  const deleted = lib.deleteSavedBatch(batch.id);
  assert.equal(deleted.savedBatches.length, 0);
  const restored = lib.restoreSavedBatch(updated.savedBatches[0]);
  assert.equal(restored.savedBatches.length, 1);
});

test("corrupted / malformed storage self-heals without crashing", () => {
  const storage = installStorage();
  storage.setItem(lib.DEMO_WORKSPACE_STORAGE_KEY, '{"version":2,"savedBatches":[{');
  assert.equal(lib.loadWorkspace().savedBatches.length, 0);
  storage.setItem(
    lib.DEMO_WORKSPACE_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      defaults: { offer: "", targetPersona: "x" },
      savedBatches: [
        { id: "b", savedAt: "2026-12-17T00:00:00.000Z", rows: [null, "x", { domain: "ok.com" }], verdict: { contactFirst: "nope" }, angleSnapshots: { default: { rowDrafts: "no" } } },
      ],
    }),
  );
  const store = lib.loadWorkspace();
  assert.equal(store.savedBatches.length, 1);
  assert(store.savedBatches[0].rows.length <= 1);
});

test("resetWorkspace clears storage and returns blank defaults", () => {
  const storage = installStorage();
  lib.updateWorkspaceDefaults({ offer: "Something long enough", targetPersona: "Owner" });
  const reset = lib.resetWorkspace();
  assert.equal(reset.defaults.offer, "");
  assert.equal(storage.getItem(lib.DEMO_WORKSPACE_STORAGE_KEY), null);
});


test("updateWorkspaceName creates and renames the workspace", () => {
  installStorage();
  const named = lib.updateWorkspaceName("  Irham's Outbound Desk  ");
  assert.equal(named.name, "Irham's Outbound Desk");
  assert.equal(lib.loadWorkspace().name, "Irham's Outbound Desk");
  const renamed = lib.updateWorkspaceName("Salvo HQ");
  assert.equal(renamed.name, "Salvo HQ");
  assert.equal(lib.loadWorkspace().name, "Salvo HQ");
});
