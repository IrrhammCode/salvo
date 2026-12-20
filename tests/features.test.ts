import test from "node:test";
import assert from "node:assert/strict";
import { extractDomainsFromTabular } from "../src/lib/domains.ts";
import { followupDue, nextWeekday } from "../src/lib/dates.ts";
import { extractContactHints } from "../src/lib/contact-extract.ts";
import { buildFollowupIcs, buildWeeklyMarkdown } from "../src/lib/export.ts";
import type { BatchRowResult } from "../src/lib/types.ts";
import type { SavedWeeklyBatch } from "../src/lib/demo-workspace.ts";

test("extractDomainsFromTabular picks the domain column from CSV with header", () => {
  const csv = "company,website,notes\nOne,one.com,a\nTwo,https://two.com/pricing,b\n";
  assert.equal(extractDomainsFromTabular(csv), "one.com\nhttps://two.com/pricing");
});

test("extractDomainsFromTabular handles tab-separated paste and plain lines", () => {
  assert.equal(extractDomainsFromTabular("one.com\tOne\ntwo.com\tTwo"), "one.com\ntwo.com");
  assert.equal(extractDomainsFromTabular("one.com\ntwo.com"), "one.com\ntwo.com");
});

test("nextWeekday returns upcoming Tuesday/Thursday including today", () => {
  const monday = new Date(2026, 11, 21); // Mon Dec 21 2026
  const tue = nextWeekday(2, monday);
  assert.equal(tue.getDay(), 2);
  assert.equal(tue.getDate(), 22);
  const thu = nextWeekday(4, monday);
  assert.equal(thu.getDay(), 4);
  assert.equal(thu.getDate(), 24);
  const tueSame = nextWeekday(2, new Date(2026, 11, 22));
  assert.equal(tueSame.getDate(), 22);
});

test("followupDue flags Day 3 and Day 7", () => {
  const now = new Date(2026, 11, 20);
  assert.equal(followupDue(new Date(2026, 11, 18).toISOString(), now).label, null);
  assert.equal(followupDue(new Date(2026, 11, 16).toISOString(), now).label, "Day 3 due");
  assert.equal(followupDue(new Date(2026, 11, 12).toISOString(), now).label, "Day 7 due");
  assert.equal(followupDue(undefined, now).label, null);
});

test("extractContactHints finds public emails on crawled pages and ignores asset names", () => {
  const row = {
    crawledContextText: "Contact hello@acme.com or noreply@acme.com. Logo: sprite@2x.png",
    crawledPages: [{ url: "https://acme.com", source: "homepage", title: "Acme", excerpt: "Sales: sales@acme.com", charCount: 10 }],
  } as unknown as BatchRowResult;
  const hints = extractContactHints(row);
  assert(hints.includes("hello@acme.com"));
  assert(hints.includes("sales@acme.com"));
  assert(!hints.some((h) => h.startsWith("noreply") || h.endsWith(".png")));
});

function fixtureBatch(): SavedWeeklyBatch {
  const row = {
    id: "r1",
    domain: "acme.com",
    companyName: "Acme",
    status: "done",
    verdict: "contact",
    verdictReason: "Good fit",
    icpScore: 88,
    signals: [{ id: 1, source: "homepage", quote: "Same-day service", whyItMatters: "urgent" }],
    emailSubject: "Quick idea for Acme",
    emailBody: "Saw [[sig:1]]Same-day service[[/sig]] — worth a look?",
    followupDay3: "Day 3 follow-up body",
    followupDay7: "Day 7 follow-up body",
    linkedinDm: "Quick note for Acme",
    angle: "default",
    crawledPages: [],
    crawlStatus: "ok",
    crawlMs: 100,
    inferenceMs: 200,
    ttftMs: 50,
    completionTokens: 100,
    tokensPerSec: 200,
  } as unknown as BatchRowResult;
  return {
    id: "b1",
    savedAt: "2026-12-20T09:00:00.000Z",
    profileId: "services",
    presetId: null,
    presetTag: null,
    offer: "Website rebuild for HVAC",
    targetPersona: "Owner",
    angle: "default",
    domainsInput: "acme.com",
    elapsedMs: 4800,
    totalTokens: 1200,
    aggregateTokensPerSec: 250,
    model: "nexus",
    rows: [row],
    verdict: null,
    angleSnapshots: {},
  };
}

test("buildWeeklyMarkdown includes subjects, follow-ups and strips signal markers", () => {
  const md = buildWeeklyMarkdown(fixtureBatch());
  assert(md.startsWith("# Weekly plan"));
  assert(md.includes("**Subject:** Quick idea for Acme"));
  assert(md.includes("**Day 3:** Day 3 follow-up body"));
  assert(!md.includes("[[sig:"));
});

test("buildFollowupIcs emits Day 3 and Day 7 VEVENTs", () => {
  const ics = buildFollowupIcs(fixtureBatch());
  assert(ics.includes("BEGIN:VCALENDAR"));
  assert(ics.includes("Day 3 follow-up: Acme"));
  assert(ics.includes("Day 7 follow-up: Acme"));
  assert(ics.includes("BEGIN:VEVENT"));
});
