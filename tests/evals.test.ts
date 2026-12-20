import test from "node:test";
import assert from "node:assert/strict";
import { GOLDEN_CASES, runGoldenEvals, summarizeQualityLog } from "../src/lib/quality-eval.ts";

test("golden eval suite passes all deterministic checks", () => {
  assert(GOLDEN_CASES.length >= 5);
  const results = runGoldenEvals();
  for (const r of results) {
    assert.equal(r.passed, true, `${r.name}: ${r.detail}`);
  }
  assert.equal(results.length, GOLDEN_CASES.length);
});

test("quality log summary computes grounded rate, honesty average and draft edits", () => {
  const summary = summarizeQualityLog([
    { at: "2026-12-20T10:00:00Z", type: "row", domain: "a.com", verdict: "contact", score: 80, signals: 2, ungrounded: 0, honestyPassed: 5, honestyTotal: 5 },
    { at: "2026-12-20T10:01:00Z", type: "row", domain: "b.com", verdict: "skip", score: 30, signals: 1, ungrounded: 1, honestyPassed: 3, honestyTotal: 5 },
    { at: "2026-12-20T10:02:00Z", type: "draft_edit", domain: "a.com", field: "emailBody" },
  ]);
  assert.equal(summary.rows, 2);
  assert.equal(summary.groundedRate, 50);
  assert.equal(summary.avgHonesty, 80);
  assert.equal(summary.draftEdits, 1);
  assert.equal(summary.lastAt, "2026-12-20T10:00:00Z");
});
