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

const storage = makeStorage();
// @ts-expect-error minimal localStorage shim for node tests
globalThis.window = { localStorage: storage };

const threads = await import("../src/lib/threads.ts");
const { buildReplyTriageMessages, deterministicTriage } = await import("../src/lib/reply-triage.ts");
const { purgeDomainData } = await import("../src/lib/data-controls.ts");

test("outbound email logs strip signal markers and are idempotent per step", () => {
  storage.clear();
  const first = threads.logOutboundEmail("acme.com", {
    step: "day0",
    subject: "Your estimate flow",
    body: "Hi — saw [[sig:1]]call 480.460.7417[[/sig]] for estimates. Worth a look? — Alex",
  });
  assert.ok(first);
  assert.equal(first?.body.includes("[[sig:"), false);
  assert.equal(first?.subject, "Your estimate flow");
  assert.equal(first?.direction, "out");

  const again = threads.logOutboundEmail("acme.com", {
    step: "day0",
    subject: "Your estimate flow",
    body: "Duplicate first touch",
  });
  assert.equal(again?.id, first?.id, "day0 must not duplicate when re-marked Contacted");
  assert.equal(threads.getThread("acme.com").length, 1);

  threads.logOutboundEmail("acme.com", { step: "day3", subject: "Re: Your estimate flow", body: "Quick follow-up." });
  assert.equal(threads.getThread("acme.com").length, 2);
});

test("inbound reply + triage attach produces a readable thread message", () => {
  storage.clear();
  threads.logOutboundEmail("acme.com", { step: "day0", subject: "Hello", body: "First email" });
  const inbound = threads.recordInboundReply("acme.com", "Yes — how much does it cost?");
  assert.ok(inbound);
  const triage = deterministicTriage({ replyText: "Yes — how much does it cost?", companyName: "Acme" });
  const updated = threads.attachInboundTriage("acme.com", inbound!.id, triage);
  assert.equal(updated?.triage?.classification, "interested");
  assert.equal(updated?.triage?.label, "Interested");
  assert.ok((updated?.triage?.draftReply ?? "").includes("15-minute call"));

  const list = threads.getThread("ACME.com");
  assert.equal(list.length, 2);
  assert.equal(list[1].direction, "in");
  assert.ok((list[1].triage?.summary ?? "").length > 0);

  const reply = threads.logOutboundReply("acme.com", "Hi — does Tuesday 10am work?");
  assert.equal(reply?.step, "reply");
  assert.equal(threads.threadStats("acme.com").outbound, 2);
  assert.equal(threads.threadStats("acme.com").inbound, 1);
});

test("threadHistoryForPrompt keeps order, caps length, and strips markers", () => {
  storage.clear();
  for (let i = 0; i < 10; i++) {
    threads.appendThreadMessage("acme.com", {
      direction: i % 2 === 0 ? "out" : "in",
      step: i === 0 ? "day0" : "reply",
      body: `Message ${i} [[sig:1]]quoted[[/sig]]`,
      at: `2026-12-${String(10 + i).padStart(2, "0")}T10:00:00.000Z`,
    });
  }
  const hist = threads.threadHistoryForPrompt("acme.com", 4);
  assert.equal(hist.length, 4);
  assert.equal(hist[0].body, "Message 6 quoted");
  assert.equal(hist[3].body, "Message 9 quoted");
  assert.equal(hist[0].direction, "out");
  assert.equal(hist[1].direction, "in");
});

test("reply triage prompt includes the prior thread as untrusted context", () => {
  const msgs = buildReplyTriageMessages({
    replyText: "Tuesday works — what do you need from me?",
    companyName: "Acme",
    offer: "Rebuild local websites",
    senderName: "Alex",
    history: [
      { direction: "out", at: "2026-12-18T09:00:00.000Z", body: "First email about your booking gap." },
      { direction: "in", at: "2026-12-19T09:00:00.000Z", body: "Interested — how much?" },
      { direction: "out", at: "2026-12-19T10:00:00.000Z", body: "Does Tuesday 10am work for a 15-min call?" },
    ],
  });
  assert.ok(msgs[0].content.includes("THREAD HISTORY"));
  const user = msgs[1].content;
  assert.ok(user.includes("<untrusted_thread_history>"));
  assert.ok(user.includes("FOUNDER (2026-12-19): Does Tuesday 10am work"));
  assert.ok(user.includes("PROSPECT (2026-12-19): Interested — how much?"));
  assert.ok(user.indexOf("FOUNDER (2026-12-18)") < user.indexOf("PROSPECT (2026-12-19)"), "history is oldest-first");
});

test("purging a domain clears its conversation thread", () => {
  storage.clear();
  threads.logOutboundEmail("acme.com", { step: "day0", body: "Email to acme" });
  threads.logOutboundEmail("other.com", { step: "day0", body: "Email to other" });
  const summary = purgeDomainData("acme.com");
  assert.ok(summary.cleared.includes("conversation thread"));
  assert.equal(threads.getThread("acme.com").length, 0);
  assert.equal(threads.getThread("other.com").length, 1);
});
