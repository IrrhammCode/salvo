import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeDomainInput,
  parseDomainListWithMeta,
} from "../src/lib/domains.ts";
import { assignWeeklySlots, buildOutboundCsv } from "../src/lib/csv.ts";
import type { BatchRowResult } from "../src/lib/types.ts";

test("SSRF guard blocks private hosts, raw IPs, and unsafe schemes", () => {
  for (const bad of [
    "http://localhost:3000",
    "localhost",
    "127.0.0.1",
    "http://127.0.0.1:8080/admin",
    "8.8.8.8",
    "192.168.1.10",
    "10.0.0.5",
    "172.16.0.1",
    "169.254.169.254",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "data:text/html,hi",
    "[::1]",
    "foo.local",
    "service.internal",
    "notadomain",
    "",
    "   ",
  ]) {
    assert.equal(normalizeDomainInput(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test("normalizeDomainInput cleans valid public URLs", () => {
  assert.equal(normalizeDomainInput("https://www.LINEAR.app/pricing/"), "linear.app");
  assert.equal(normalizeDomainInput("  HTTP://ApplewoodFixIt.com/about "), "applewoodfixit.com");
  assert.equal(normalizeDomainInput("'goettl.com',"), "goettl.com");
});

test("parseDomainListWithMeta handles messy 14-line input gracefully", () => {
  const messy = [
    "https://www.LINEAR.app/pricing/",
    "linear.app", // duplicate after normalization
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
  const meta = parseDomainListWithMeta(messy, 10);
  assert.equal(meta.domains[0], "linear.app");
  assert.equal(new Set(meta.domains).size, meta.domains.length);
  assert.equal(meta.domains.length, 9);
  assert.ok(meta.domains.includes("does-not-exist-salvo-9999.xyz"));
  assert.ok(meta.domains.includes("goettl.com"));
  assert.equal(meta.invalidCount, 4);
  assert.equal(meta.overflowCount, 0);

  // More than 10 unique valid domains overflow cleanly
  const many = Array.from({ length: 13 }, (_, i) => `site${i}.example.com`).join("\n");
  const overflowMeta = parseDomainListWithMeta(many, 10);
  assert.equal(overflowMeta.domains.length, 10);
  assert.equal(overflowMeta.overflowCount, 3);
  assert.equal(overflowMeta.invalidCount, 0);
  for (const blocked of ["localhost", "127.0.0.1", "8.8.8.8", "javascript"]) {
    assert.ok(!meta.domains.some((d) => d.includes(blocked)), `${blocked} leaked through`);
  }
});

function makeRow(overrides: Partial<BatchRowResult> = {}): BatchRowResult {
  return {
    id: "row-1",
    domain: "applewoodfixit.com",
    companyName: "Applewood Fix It",
    status: "done",
    verdict: "contact",
    verdictReason: "Visible booking gap",
    icpScore: 88,
    signals: [{ id: 1, source: "homepage", quote: "Same-day service", whyItMatters: "Demand" }],
    emailSubject: "Quick idea",
    emailBody: "Saw [[sig:1]]Same-day service[[/sig]] — worth a look?",
    followupDay3: "Day 3: [[sig:1]]Same-day service[[/sig]] angle.",
    followupDay7: "Day 7: low-pressure close.",
    linkedinDm: "Quick note about missed calls.",
    angle: "default",
    crawledPages: [],
    crawlStatus: "ok",
    crawlMs: 400,
    inferenceMs: 900,
    ttftMs: 300,
    completionTokens: 300,
    tokensPerSec: 200,
    ...overrides,
  };
}

test("buildOutboundCsv emits required columns, strips [[sig:N]], and escapes formulas", () => {
  const rows = [
    makeRow(),
    makeRow({
      id: "row-2",
      domain: "roto-rooter.com",
      companyName: "=HYPERLINK(\"http://evil\")",
      verdict: "skip",
      verdictReason: "+cmd|' /C calc'!A0",
      emailSubject: "@SUM(1+1)",
      emailBody: "",
      followupDay3: "",
      followupDay7: "",
      linkedinDm: "",
      icpScore: 34,
    }),
  ];
  const slots = assignWeeklySlots(rows);
  const csv = buildOutboundCsv(rows, slots);
  const lines = csv.split("\r\n");
  assert.equal(lines.length, 3);
  const headers = lines[0].split(",");
  for (const required of [
    "weekly_slot",
    "email_body",
    "followup_day3",
    "followup_day7",
    "linkedin_dm",
  ]) {
    assert.ok(headers.includes(required), `missing column ${required}`);
  }
  assert.ok(!csv.includes("[[sig:"), "raw sig markers leaked into CSV");
  assert.ok(!csv.includes("[[/sig]]"), "raw closing sig markers leaked into CSV");
  assert.ok(csv.includes('"Today (Tuesday)"'), "weekly slot label missing");
  assert.ok(csv.includes('"Skip"'), "skip slot label missing");
  // Formula injection escaping
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"")"'), "formula = escaping failed");
  assert.ok(csv.includes("\"'+cmd|' /C calc'!A0\""), "formula + escaping failed");
  assert.ok(csv.includes("\"'@SUM(1+1)\""), "formula @ escaping failed");
  // Skip row has empty follow-ups
  const skipLine = lines[2];
  assert.ok(skipLine.includes('"Skip","SKIP"'));
});

test("assignWeeklySlots puts top 3 contact rows on Tuesday, rest Thursday, skips Skip", () => {
  const rows = [
    makeRow({ id: "a", domain: "a.com", verdict: "contact", icpScore: 90 }),
    makeRow({ id: "b", domain: "b.com", verdict: "contact", icpScore: 80 }),
    makeRow({ id: "c", domain: "c.com", verdict: "contact", icpScore: 70 }),
    makeRow({ id: "d", domain: "d.com", verdict: "contact", icpScore: 60 }),
    makeRow({ id: "e", domain: "e.com", verdict: "consider", icpScore: 64 }),
    makeRow({ id: "f", domain: "f.com", verdict: "skip", icpScore: 20 }),
  ];
  const slots = assignWeeklySlots(rows);
  assert.equal(slots.a, "today");
  assert.equal(slots.b, "today");
  assert.equal(slots.c, "today");
  assert.equal(slots.d, "thursday");
  assert.equal(slots.e, "thursday");
  assert.equal(slots.f, "skip");
});
