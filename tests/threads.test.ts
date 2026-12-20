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

// ---------------- unanswered replies, analytics, pacing, reminders ----------------

test("listUnansweredReplies surfaces only threads whose last message is an open inbound reply", () => {
  storage.clear();
  // open reply
  threads.logOutboundEmail("open.com", { step: "day0", subject: "Hi", body: "First touch" });
  const in1 = threads.recordInboundReply("open.com", "How much?");
  threads.attachInboundTriage(
    "open.com",
    in1!.id,
    deterministicTriage({ replyText: "How much?", companyName: "Open" }),
  );
  // answered
  threads.logOutboundEmail("answered.com", { step: "day0", body: "First" });
  const in2 = threads.recordInboundReply("answered.com", "Interested");
  threads.attachInboundTriage("answered.com", in2!.id, deterministicTriage({ replyText: "Interested" }));
  threads.logOutboundReply("answered.com", "Great — Tuesday?");
  // unsubscribe handled by suppression
  threads.logOutboundEmail("unsub.com", { step: "day0", body: "First" });
  const in3 = threads.recordInboundReply("unsub.com", "Unsubscribe me");
  threads.attachInboundTriage("unsub.com", in3!.id, deterministicTriage({ replyText: "Unsubscribe me" }));
  // outbound only
  threads.logOutboundEmail("cold.com", { step: "day0", body: "First" });

  const open = threads.listUnansweredReplies();
  assert.deepEqual(open.map((x) => x.domain), ["open.com"]);
  assert.equal(open[0].message.triage?.classification, "interested");
});

test("computeThreadAnalytics reports class counts, first-reply touch, and median reply time", () => {
  storage.clear();
  const t0 = "2026-12-10T09:00:00.000Z";
  threads.appendThreadMessage("a.com", { direction: "out", step: "day0", body: "First", at: t0 });
  threads.appendThreadMessage("a.com", { direction: "out", step: "day3", body: "Follow-up", at: "2026-12-13T09:00:00.000Z" });
  const inA = threads.recordInboundReply("a.com", "Interested — tell me more");
  threads.attachInboundTriage("a.com", inA!.id, deterministicTriage({ replyText: "Interested — tell me more" }));
  threads.appendThreadMessage("b.com", { direction: "out", step: "day0", body: "First", at: t0 });
  const inB = threads.recordInboundReply("b.com", "Not interested, thanks");
  threads.attachInboundTriage("b.com", inB!.id, deterministicTriage({ replyText: "Not interested, thanks" }));

  // Pin timestamps: a.com replied 72h after first touch (after Day 3), b.com same day (0h).
  const store = threads.loadThreads();
  store["a.com"][2].at = "2026-12-13T09:00:00.000Z";
  store["b.com"][1].at = t0;
  storage.setItem(threads.THREADS_STORAGE_KEY, JSON.stringify(store));

  const a = threads.computeThreadAnalytics();
  assert.equal(a.threads, 2);
  assert.equal(a.withReply, 2);
  assert.equal(a.byClass.interested, 1);
  assert.equal(a.byClass.not_interested, 1);
  assert.equal(a.firstReplyByTouch.day3, 1);
  assert.equal(a.firstReplyByTouch.day0, 1);
  assert.equal(a.medianFirstReplyHours, 36); // (0 + 72) / 2
});

test("sendPacingStats counts outbound email touches today and excludes LinkedIn DMs", () => {
  storage.clear();
  const now = new Date("2026-12-21T12:00:00.000Z");
  const todayIso = new Date(now.getTime() - 3_600_000).toISOString();
  threads.appendThreadMessage("a.com", { direction: "out", step: "day0", body: "x", at: todayIso });
  threads.appendThreadMessage("b.com", { direction: "out", step: "reply", body: "y", at: todayIso });
  threads.appendThreadMessage("c.com", { direction: "out", step: "linkedin", body: "z", at: todayIso });
  threads.appendThreadMessage("d.com", { direction: "in", step: "reply", body: "inbound", at: todayIso });
  threads.appendThreadMessage("e.com", { direction: "out", step: "day0", body: "old", at: "2026-12-01T10:00:00.000Z" });
  const stats = threads.sendPacingStats(now);
  assert.equal(stats.today, 2);
  assert.equal(stats.last7Days, 2);
  assert.equal(stats.perDay.length, 7);
});

test("reminders: add, due list, snooze target, remove, and domain purge", async () => {
  storage.clear();
  const reminders = await import("../src/lib/reminders.ts");
  const past = new Date(Date.now() - 86_400_000).toISOString();
  const future = reminders.daysFromNow(30);
  reminders.addReminder("due.com", { companyName: "Due Co", dueAt: past, note: "Not now: circle back" });
  reminders.addReminder("later.com", { companyName: "Later Co", dueAt: future, note: "Next quarter" });
  assert.equal(reminders.getReminder("due.com")?.companyName, "Due Co");
  const due = reminders.listDueReminders();
  assert.deepEqual(due.map((r) => r.domain), ["due.com"]);
  assert.equal(reminders.listAllReminders().length, 2);

  reminders.addReminder("later.com", { companyName: "Later Co", dueAt: reminders.daysFromNow(7), note: "Snoozed" });
  assert.equal(reminders.getReminder("later.com")?.note, "Snoozed");

  const summary = purgeDomainData("due.com");
  assert.ok(summary.cleared.includes("reconnect reminder"));
  assert.equal(reminders.getReminder("due.com"), null);
  assert.ok(reminders.getReminder("later.com"));
  reminders.removeReminder("later.com");
  assert.equal(reminders.getReminder("later.com"), null);
});

test("compliance footer includes booking + unsubscribe links and rejects non-http URLs", async () => {
  storage.clear();
  const { buildComplianceFooter } = await import("../src/lib/compliance.ts");
  const { updateWorkspaceCompliance, loadWorkspace } = await import("../src/lib/workspace.ts");
  const footer = buildComplianceFooter({
    senderName: "Alex",
    companyAddress: "123 Main St, Austin TX",
    optOutLine: "Reply stop to opt out.",
    appendToDrafts: true,
    bookingUrl: "https://cal.com/alex/15min",
    unsubscribeUrl: "https://acme.com/unsubscribe",
  });
  assert.ok(footer.includes("Book a 15-min call: https://cal.com/alex/15min"));
  assert.ok(footer.includes("Unsubscribe: https://acme.com/unsubscribe"));
  assert.ok(footer.includes("123 Main St"));

  const ws = updateWorkspaceCompliance({
    senderName: "Alex",
    companyAddress: "123 Main St",
    optOutLine: "Reply stop.",
    appendToDrafts: true,
    bookingUrl: "javascript:alert(1)",
    unsubscribeUrl: "https://acme.com/unsub",
  });
  assert.equal(ws.compliance.bookingUrl, "");
  assert.equal(ws.compliance.unsubscribeUrl, "https://acme.com/unsub");
  assert.equal(loadWorkspace().compliance.unsubscribeUrl, "https://acme.com/unsub");
});
