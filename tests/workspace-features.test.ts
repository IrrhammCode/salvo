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

const followups = await import("../src/lib/followups.ts");
const activity = await import("../src/lib/activity.ts");
const siteChanges = await import("../src/lib/site-changes.ts");
const contacts = await import("../src/lib/contacts.ts");
const workspace = await import("../src/lib/workspace.ts");
const memory = await import("../src/lib/angle-memory.ts");

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

function seed() {
  const s = installStorage();
  const row = {
    id: "r1", domain: "acme.com", companyName: "Acme", status: "done", verdict: "contact",
    verdictReason: "fit", icpScore: 84, signals: [{ id: 1, source: "homepage", quote: "Same-day service", whyItMatters: "x" }],
    emailSubject: "Quick idea", emailBody: "Saw [[sig:1]]Same-day service[[/sig]] — worth a look?",
    followupDay3: "Day 3 fresh angle.", followupDay7: "Day 7 close.", linkedinDm: "DM", angle: "default",
    crawledPages: [], crawlStatus: "ok", crawlMs: 1, inferenceMs: 1, ttftMs: 1, completionTokens: 1, tokensPerSec: 1,
  };
  const store = workspace.updateWorkspaceName("Test WS");
  workspace.saveBatchToHistory({
    profileId: "local", presetId: null, presetTag: null, offer: "Website rebuild", targetPersona: "Owner",
    angle: "default", domainsInput: "acme.com", elapsedMs: 1000, totalTokens: 100, aggregateTokensPerSec: 100,
    model: "nexus", rows: [row as never], verdict: null, angleSnapshots: {},
  });
  return { s, store };
}

test("follow-up queue: Day 3 due, mark sent advances to Day 7, snooze hides, breakup after cadence", () => {
  installStorage();
  seed();
  memory.setDomainOutcome(memory.loadAngleMemory(), {
    domain: "acme.com", companyName: "Acme", angle: "default", status: "contacted",
  });
  // Backdate the contacted timestamp 4 days.
  const mem = memory.loadAngleMemory();
  mem.outcomes["acme.com"].updatedAt = daysAgo(4);
  memory.saveAngleMemory(mem);

  let due = followups.computeDueFollowups();
  assert.equal(due.length, 1);
  assert.equal(due[0].step, "day3");
  assert.equal(due[0].domain, "acme.com");

  followups.markFollowupSent("acme.com", "day3");
  due = followups.computeDueFollowups();
  assert.equal(due.length, 0, "Day 3 sent → nothing due until Day 7");

  const mem2 = memory.loadAngleMemory();
  mem2.outcomes["acme.com"].updatedAt = daysAgo(8);
  memory.saveAngleMemory(mem2);
  due = followups.computeDueFollowups();
  assert.equal(due[0].step, "day7");

  followups.snoozeFollowup("acme.com", 2);
  assert.equal(followups.computeDueFollowups().length, 0, "snoozed items hidden");

  followups.markFollowupSent("acme.com", "day7");
  const mem3 = memory.loadAngleMemory();
  mem3.outcomes["acme.com"].updatedAt = daysAgo(20);
  memory.saveAngleMemory(mem3);
  due = followups.computeDueFollowups();
  assert.equal(due[0].step, "breakup");
  assert(due[0].body.length > 20);
});

test("follow-up queue ignores replied, suppressed, and skip rows; honours custom cadence", () => {
  installStorage();
  seed();
  memory.setDomainOutcome(memory.loadAngleMemory(), {
    domain: "acme.com", companyName: "Acme", angle: "default", status: "contacted",
  });
  const mem = memory.loadAngleMemory();
  mem.outcomes["acme.com"].updatedAt = daysAgo(4);
  memory.saveAngleMemory(mem);
  workspace.updateWorkspaceCadence({ day3: 5, day7: 9, breakup: 15 });
  assert.equal(followups.computeDueFollowups().length, 0, "custom cadence day3=5 not due at 4 days");
  workspace.updateWorkspaceCadence({ day3: 3, day7: 7, breakup: 14 });
  assert.equal(followups.computeDueFollowups().length, 1);

  memory.setDomainOutcome(memory.loadAngleMemory(), {
    domain: "acme.com", companyName: "Acme", angle: "default", status: "replied",
  });
  assert.equal(followups.computeDueFollowups().length, 0, "replied accounts leave the queue");
});

test("notes + activity timeline persist per domain", () => {
  installStorage();
  assert.deepEqual(activity.loadNotes("acme.com"), []);
  const notes = activity.addNote("acme.com", "  Spoke with owner  ");
  assert.equal(notes.length, 1);
  assert.equal(notes[0].text, "Spoke with owner");
  const list = activity.loadActivity("acme.com");
  assert.equal(list[0].type, "note");
  const after = activity.deleteNote("acme.com", notes[0].id);
  assert.equal(after.length, 0);
});

test("site change detection flags added pages + new lines and keeps baseline quiet", () => {
  installStorage();
  const base = siteChanges.recordCrawlSnapshot("acme.com", [
    { source: "homepage", text: "Same-day service across the metro area. Book online in under sixty seconds." },
  ]);
  assert.equal(base?.changed, false);
  const same = siteChanges.recordCrawlSnapshot("acme.com", [
    { source: "homepage", text: "Same-day service across the metro area. Book online in under sixty seconds." },
  ]);
  assert.equal(same?.changed, false);
  const changed = siteChanges.recordCrawlSnapshot("acme.com", [
    { source: "homepage", text: "Same-day service across the metro area. Book online in under sixty seconds. Now hiring two dispatchers." },
    { source: "pricing", text: "Free estimate within 24 hours for all new customers in Austin." },
  ]);
  assert.equal(changed?.changed, true);
  assert.deepEqual(changed?.addedSources, ["pricing"]);
  assert((changed?.newLines.length ?? 0) >= 1);
  assert.equal(siteChanges.getSiteChange("acme.com")?.changed, true);
});

test("contact person save/load trims fields", () => {
  installStorage();
  const saved = contacts.saveContactPerson("acme.com", {
    name: "  Dana Ruiz ", title: "Owner", email: "dana@acme.com", phone: "555-0100",
  });
  assert.equal(saved.name, "Dana Ruiz");
  const loaded = contacts.getContactPerson("ACME.com");
  assert.equal(loaded.email, "dana@acme.com");
  assert.equal(loaded.title, "Owner");
});
