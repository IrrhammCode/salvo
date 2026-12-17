import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  clearAngleMemory,
  loadAngleMemory,
  saveAngleMemory,
  setDomainOutcome,
  summarizeAngleMemory,
} from "../src/lib/angle-memory.ts";

const KEY = "salvo_angle_memory_v1";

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

let storage: Storage;
beforeEach(() => {
  storage = createFakeStorage();
  (globalThis as unknown as { window?: unknown }).window = { localStorage: storage };
});
afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

test("corrupted or truncated angle memory self-heals to an empty store", () => {
  for (const raw of [
    "{not valid json",
    '{"outcomes": {"a.com": {"status": "contacted"',
    "null",
    "[]",
    '"just a string"',
    '{"outcomes": null, "runsCount": "oops"}',
    '{"outcomes": [], "runsCount": -5}',
  ]) {
    storage.setItem(KEY, raw);
    const store = loadAngleMemory();
    assert.deepEqual(store, { outcomes: {}, runsCount: 0 }, `raw=${raw}`);
    assert.doesNotThrow(() => summarizeAngleMemory(store));
  }
});

test("malformed outcome entries are dropped while valid entries survive", () => {
  storage.setItem(
    KEY,
    JSON.stringify({
      runsCount: 3.9,
      outcomes: {
        "good.com": {
          domain: "GOOD.com",
          companyName: "Good Co",
          angle: "cost",
          status: "replied",
          updatedAt: "2026-12-17T00:00:00.000Z",
        },
        "bad-status.com": {
          domain: "bad-status.com",
          companyName: "Bad",
          angle: "default",
          status: "maybe",
        },
        "bad-angle.com": {
          domain: "bad-angle.com",
          companyName: "Bad Angle",
          angle: "purple-slop",
          status: "contacted",
        },
        null: null,
        broken: "nope",
        array: [],
      },
    }),
  );
  const store = loadAngleMemory();
  assert.equal(store.runsCount, 3);
  assert.equal(store.outcomes["good.com"].companyName, "Good Co");
  assert.equal(store.outcomes["good.com"].status, "replied");
  // Invalid angle falls back to default instead of crashing the summary
  assert.equal(store.outcomes["bad-angle.com"].angle, "default");
  assert.equal(store.outcomes["bad-status.com"], undefined);
  assert.equal(store.outcomes["broken"], undefined);
  assert.equal(store.outcomes["array"], undefined);
  const summary = summarizeAngleMemory(store);
  assert.equal(summary.hasData, true);
  assert.equal(summary.totalContacted, 2);
  assert.equal(summary.totalReplied, 1);
  assert.doesNotThrow(() => summarizeAngleMemory(loadAngleMemory()));
});

test("setDomainOutcome persists and summarize counts replied as contacted", () => {
  let store = setDomainOutcome(
    { outcomes: {}, runsCount: 0 },
    { domain: "A.com", companyName: "A", angle: "default", status: "contacted" },
  );
  store = setDomainOutcome(store, {
    domain: "b.com",
    companyName: "B",
    angle: "cost",
    status: "replied",
  });
  assert.equal(loadAngleMemory().outcomes["a.com"].status, "contacted");
  const summary = summarizeAngleMemory(store);
  assert.equal(summary.totalContacted, 2);
  assert.equal(summary.totalReplied, 1);
  assert.equal(summary.recommendedAngle, "cost");
  assert.ok(summary.bannerText?.startsWith("Local memory:"));

  // Marking none removes the entry
  store = setDomainOutcome(store, {
    domain: "a.com",
    companyName: "A",
    angle: "default",
    status: "none",
  });
  assert.equal(store.outcomes["a.com"], undefined);
});

test("clearAngleMemory removes the storage key and save/load round-trips", () => {
  saveAngleMemory({
    runsCount: 1,
    outcomes: {
      "x.com": {
        domain: "x.com",
        companyName: "X",
        angle: "speed",
        status: "contacted",
        updatedAt: "2026-12-17T00:00:00.000Z",
      },
    },
  });
  assert.ok(storage.getItem(KEY));
  const cleared = clearAngleMemory();
  assert.deepEqual(cleared, { outcomes: {}, runsCount: 0 });
  assert.equal(storage.getItem(KEY), null);
});
