import test from "node:test";
import assert from "node:assert/strict";

function installStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
  // @ts-expect-error minimal localStorage shim
  globalThis.window = { localStorage: storage };
  return storage;
}

const controls = await import("../src/lib/data-controls.ts");
const workspace = await import("../src/lib/workspace.ts");
const memory = await import("../src/lib/angle-memory.ts");
const activity = await import("../src/lib/activity.ts");
const contacts = await import("../src/lib/contacts.ts");
const siteChanges = await import("../src/lib/site-changes.ts");

function seed() {
  const s = installStorage();
  const row = (id: string, domain: string) => ({
    id, domain, companyName: domain, status: "done", verdict: "contact", verdictReason: "fit", icpScore: 80,
    signals: [], emailSubject: "s", emailBody: "b", followupDay3: "d3", followupDay7: "d7", linkedinDm: "dm",
    angle: "default", crawledPages: [], crawlStatus: "ok", crawlMs: 1, inferenceMs: 1, ttftMs: 1, completionTokens: 1, tokensPerSec: 1,
  });
  workspace.saveBatchToHistory({
    profileId: "local", presetId: null, presetTag: null, offer: "Offer", targetPersona: "Owner", angle: "default",
    domainsInput: "acme.com\nbeta.com", elapsedMs: 1000, totalTokens: 100, aggregateTokensPerSec: 100, model: "nexus",
    rows: [row("r1", "acme.com") as never, row("r2", "beta.com") as never], verdict: null, angleSnapshots: {},
  });
  memory.saveAngleMemory(
    memory.setDomainOutcome(memory.loadAngleMemory(), { domain: "acme.com", companyName: "acme.com", angle: "default", status: "contacted" }),
  );
  activity.addNote("acme.com", "note about acme");
  contacts.saveContactPerson("acme.com", { name: "Dana", title: "", email: "", phone: "" });
  siteChanges.recordCrawlSnapshot("acme.com", [{ source: "homepage", text: "Some long enough homepage content for a snapshot test." }]);
  s.setItem("salvo_suppression_v1", JSON.stringify([{ domain: "acme.com", addedAt: new Date().toISOString() }]));
  return s;
}

test("purgeDomainData erases rows and all auxiliary stores for one domain only", () => {
  const s = seed();
  const res = controls.purgeDomainData("https://www.ACME.com/pricing");
  assert.equal(res.removedRows, 1);
  assert.equal(res.removedBatches, 0);
  const ws = workspace.loadWorkspace();
  assert.equal(ws.savedBatches.length, 1);
  assert.deepEqual(ws.savedBatches[0].rows.map((r) => r.domain), ["beta.com"]);
  assert.equal(memory.loadAngleMemory().outcomes["acme.com"], undefined);
  assert.equal(activity.loadNotes("acme.com").length, 0);
  assert.equal(contacts.getContactPerson("acme.com").name, "");
  assert.equal(siteChanges.getSiteChange("acme.com"), null);
  assert.equal(JSON.parse(s.getItem("salvo_suppression_v1") ?? "[]").length, 0);
});

test("purgeDomainData drops batches that become empty", () => {
  installStorage();
  workspace.saveBatchToHistory({
    profileId: "local", presetId: null, presetTag: null, offer: "Offer", targetPersona: "Owner", angle: "default",
    domainsInput: "solo.com", elapsedMs: 1, totalTokens: 1, aggregateTokensPerSec: 1, model: "nexus",
    rows: [{ id: "r1", domain: "solo.com", companyName: "Solo", status: "done", verdict: "contact", verdictReason: "", icpScore: 80, signals: [], emailSubject: "", emailBody: "", followupDay3: "", followupDay7: "", linkedinDm: "", angle: "default", crawledPages: [], crawlStatus: "ok", crawlMs: 1, inferenceMs: 1, ttftMs: 1, completionTokens: 1, tokensPerSec: 1 } as never],
    verdict: null, angleSnapshots: {},
  });
  const res = controls.purgeDomainData("solo.com");
  assert.equal(res.removedBatches, 1);
  assert.equal(workspace.loadWorkspace().savedBatches.length, 0);
});

test("purgeOlderThan removes old notes/activity/snapshots but keeps recent ones", () => {
  const s = seed();
  const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
  const notes = JSON.parse(s.getItem("salvo_notes_v1") ?? "{}");
  notes["acme.com"].push({ id: "old-note", text: "old", at: old });
  s.setItem("salvo_notes_v1", JSON.stringify(notes));
  const snaps = JSON.parse(s.getItem("salvo_site_snapshots_v1") ?? "{}");
  snaps["old.com"] = { at: old, pages: {}, tokens: [] };
  s.setItem("salvo_site_snapshots_v1", JSON.stringify(snaps));

  const res = controls.purgeOlderThan(30);
  assert.equal(res.purgedNotes, 1);
  assert.equal(res.purgedSnapshots, 1);
  const after = JSON.parse(s.getItem("salvo_notes_v1") ?? "{}");
  assert.equal(after["acme.com"].length, 1);
  assert.equal(activity.loadNotes("acme.com")[0].text, "note about acme");
  assert.equal(workspace.loadWorkspace().savedBatches.length, 1, "saved batches untouched by retention purge");
});

test("retention days persist and clamp", () => {
  const s = installStorage();
  assert.equal(controls.loadRetentionDays(), 0);
  controls.saveRetentionDays(45);
  assert.equal(controls.loadRetentionDays(), 45);
  controls.saveRetentionDays(-5);
  assert.equal(controls.loadRetentionDays(), 0);
  controls.saveRetentionDays(12);
  assert.equal(s.getItem("salvo_retention_days_v1"), "12");
});
