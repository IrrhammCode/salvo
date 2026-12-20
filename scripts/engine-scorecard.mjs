// Engine scorecard: runs a live batch through the running app and grades the
// engine's real output — grounding, honesty audit, spam flags, verdict spread,
// crawl/inference timing, retries/hedge. Use it to verify the engine is
// genuinely useful before shipping prompt or crawler changes.
//
// Usage:
//   node scripts/engine-scorecard.mjs [domain1,domain2,...]
// Env:
//   SALVO_BASE   default http://localhost:3000
//   SALVO_OFFER  default local HVAC/plumbing rebuild offer
//   SALVO_PERSONA default "Owner-operator"
import { auditEmailHonesty } from "../src/lib/honesty-check.ts";
import { extractReferencedSignalIds, stripSignalMarkers } from "../src/lib/evidence-markup.ts";

const BASE = process.env.SALVO_BASE || "http://localhost:3000";
const OFFER =
  process.env.SALVO_OFFER ||
  "I rebuild local HVAC & plumbing websites with instant online booking, SMS missed-call text-back, and automated estimate follow-ups.";
const PERSONA = process.env.SALVO_PERSONA || "Owner-operator";
const domains = (
  process.argv[2] ||
  "cooperclimatecontrol.com,applewoodfixit.com,roto-rooter.com,stripe.com,signalcut.tech"
)
  .split(",")
  .map((d) => d.trim())
  .filter(Boolean);

console.log(`Engine scorecard · ${BASE}`);
console.log(`Offer: ${OFFER.slice(0, 90)}${OFFER.length > 90 ? "…" : ""}`);
console.log(`Domains (${domains.length}): ${domains.join(", ")}\n`);

const res = await fetch(`${BASE}/api/batch`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ domains, offer: OFFER, targetPersona: PERSONA, angle: "default" }),
});
if (!res.ok || !res.body) {
  console.error(`Batch request failed: HTTP ${res.status} — ${await res.text()}`);
  process.exit(1);
}

const reader = res.body.getReader();
const dec = new TextDecoder();
let buf = "";
const rows = new Map();
let batchDone = null;
let retryingEvents = 0;

while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  buf += dec.decode(value, { stream: true });
  let idx;
  while ((idx = buf.indexOf("\n\n")) !== -1) {
    const chunk = buf.slice(0, idx);
    buf = buf.slice(idx + 2);
    const ev = chunk.split("\n").find((l) => l.startsWith("event: "))?.slice(7).trim();
    const dataLine = chunk.split("\n").find((l) => l.startsWith("data: "));
    if (!ev || !dataLine) continue;
    const data = JSON.parse(dataLine.slice(6));
    if (ev === "row_crawled") {
      rows.set(data.domain, {
        ...(rows.get(data.domain) || {}),
        crawled: true,
        crawlMs: data.crawlMs,
        pages: data.crawledPages?.length ?? 0,
        crawledContextText: data.crawledContextText || "",
      });
    } else if (ev === "row_done") {
      rows.set(data.domain, {
        ...(rows.get(data.domain) || {}),
        status: "done",
        result: data.result,
        crawlMs: data.crawlMs,
        inferenceMs: data.inferenceMs,
        completionTokens: data.completionTokens,
        retries: data.retries ?? 0,
        hedge: Boolean(data.hedgeUsed),
        ungrounded: data.ungroundedSignals ?? 0,
      });
    } else if (ev === "row_blocked" || ev === "row_error") {
      rows.set(data.domain, {
        ...(rows.get(data.domain) || {}),
        status: ev === "row_blocked" ? "blocked" : "error",
        message: data.message || data.reason || "unknown",
      });
    } else if (ev === "row_retrying") {
      retryingEvents += 1;
    } else if (ev === "batch_done") {
      batchDone = data;
    }
  }
}

// ---- per-row table + honesty audit ----
const contactRows = [];
let totalUngrounded = 0;
let totalSignals = 0;
let emptyQuoteSignals = 0;
let truncatedQuoteSignals = 0;
let honestyChecksPassed = 0;
let honestyChecksTotal = 0;
let spamFlagCount = 0;

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(pad("DOMAIN", 28), pad("STATUS", 8), pad("VERDICT", 8), pad("SCORE", 5), pad("SIG", 4), pad("UNGR", 5), pad("HONESTY", 22), "MS(crawl/infer)");
console.log("-".repeat(110));

for (const [domain, r] of rows) {
  if (r.status !== "done") {
    console.log(pad(domain, 28), pad(r.status, 8), pad("—", 8), pad("—", 5), pad("—", 4), pad("—", 5), pad("—", 22), r.message || "");
    continue;
  }
  const result = r.result;
  const signals = result.signals || [];
  totalSignals += signals.length;
  totalUngrounded += r.ungrounded;
  for (const s of signals) {
    const q = (s.quote || "").trim();
    if (!q) emptyQuoteSignals += 1;
    // A quote that ends on a partial word (no terminal punctuation and short final token)
    const lastToken = q.split(/\s+/).pop() || "";
    if (q.length > 0 && !/[.!?"')\]]$/.test(q) && lastToken.length <= 2) truncatedQuoteSignals += 1;
  }

  let honestyLabel = "—";
  if (result.verdict !== "skip") {
    const audit = auditEmailHonesty({
      emailSubject: result.emailSubject,
      emailBody: result.emailBody,
      followupDay3: result.followupDay3,
      followupDay7: result.followupDay7,
      signals,
      verdict: result.verdict,
      crawledContextText: r.crawledContextText,
    });
    const passed = audit.checks.filter((c) => c.passed).length;
    honestyChecksPassed += passed;
    honestyChecksTotal += audit.checks.length;
    spamFlagCount += audit.spamFlags.length;
    const cited = extractReferencedSignalIds(result.emailBody || "", signals).length;
    honestyLabel = `${passed}/${audit.checks.length} ${audit.personalizationDepth}(${cited})`;
    contactRows.push({ domain, result, audit, wordCount: audit.wordCount });
  }

  console.log(
    pad(domain, 28),
    pad("done", 8),
    pad(result.verdict, 8),
    pad(result.icpScore, 5),
    pad(signals.length, 4),
    pad(r.ungrounded, 5),
    pad(honestyLabel, 22),
    `${r.crawlMs}/${r.inferenceMs}ms`,
  );
}

// ---- drafts ----
for (const { domain, result, audit, wordCount } of contactRows) {
  const clean = stripSignalMarkers(result.emailBody || "").trim();
  console.log(`\n--- ${domain} draft (${wordCount} words, ${audit.personalizationDepth}) ---`);
  console.log(`Subject: ${result.emailSubject}`);
  console.log(clean);
  const failed = audit.checks.filter((c) => !c.passed);
  if (failed.length > 0) {
    console.log("Honesty checks FAILED:");
    for (const f of failed) console.log(`  ✗ ${f.label}: ${f.detail}`);
  }
  if (audit.spamFlags.length > 0) console.log(`Spam flags: ${audit.spamFlags.join("; ")}`);
  const citedIds = extractReferencedSignalIds(result.emailBody || "", result.signals || []);
  console.log(`Cited signals: ${citedIds.length}/${(result.signals || []).length}`);
}

// ---- summary ----
const doneRows = [...rows.values()].filter((r) => r.status === "done");
const contactCount = doneRows.filter((r) => r.result.verdict === "contact").length;
const considerCount = doneRows.filter((r) => r.result.verdict === "consider").length;
const skipCount = doneRows.filter((r) => r.result.verdict === "skip").length;
const blockedCount = [...rows.values()].filter((r) => r.status === "blocked" || r.status === "error").length;
const avgScore = doneRows.length
  ? Math.round(doneRows.reduce((s, r) => s + (r.result.icpScore || 0), 0) / doneRows.length)
  : 0;
const avgCrawl = doneRows.length ? Math.round(doneRows.reduce((s, r) => s + r.crawlMs, 0) / doneRows.length) : 0;
const avgInfer = doneRows.length ? Math.round(doneRows.reduce((s, r) => s + r.inferenceMs, 0) / doneRows.length) : 0;
const contactDraftMissing = contactRows.filter((c) => !c.result.emailBody || !c.result.emailSubject).length;
const skipDraftLeak = doneRows.filter(
  (r) => r.result.verdict === "skip" && (r.result.emailBody || r.result.emailSubject || r.result.linkedinDm),
).length;

console.log("\n=== SCORECARD ===");
console.log(`rows: ${rows.size} · done ${doneRows.length} · contact ${contactCount} · consider ${considerCount} · skip ${skipCount} · blocked/error ${blockedCount}`);
console.log(`avg score ${avgScore} · avg crawl ${avgCrawl}ms · avg inference ${avgInfer}ms · batch total ${batchDone ? (batchDone.totalElapsedMs / 1000).toFixed(1) + "s" : "—"}`);
console.log(`tokens ${batchDone?.totalTokens ?? "—"} · retries ${batchDone?.retriesTotal ?? 0} · hedge ${batchDone?.hedgeTotal ?? 0} · retrying events ${retryingEvents}`);
console.log(`signals ${totalSignals} · ungrounded dropped ${totalUngrounded} · empty quotes ${emptyQuoteSignals} · truncated quotes ${truncatedQuoteSignals}`);
console.log(
  `honesty checks ${honestyChecksPassed}/${honestyChecksTotal} passed · spam flags ${spamFlagCount} · contact drafts missing ${contactDraftMissing} · skip draft leaks ${skipDraftLeak}`,
);

const problems = [];
if (blockedCount > 0) problems.push(`${blockedCount} blocked/error row(s)`);
if (totalUngrounded > 0) problems.push(`${totalUngrounded} ungrounded signal(s)`);
if (emptyQuoteSignals > 0) problems.push(`${emptyQuoteSignals} empty quote(s)`);
if (truncatedQuoteSignals > 0) problems.push(`${truncatedQuoteSignals} truncated quote(s)`);
if (honestyChecksTotal > 0 && honestyChecksPassed < honestyChecksTotal) {
  problems.push(`${honestyChecksTotal - honestyChecksPassed} honesty check(s) failed`);
}
if (spamFlagCount > 0) problems.push(`${spamFlagCount} spam flag(s)`);
if (contactDraftMissing > 0) problems.push(`${contactDraftMissing} contact row(s) without draft`);
if (skipDraftLeak > 0) problems.push(`${skipDraftLeak} skip row(s) leaking draft text`);

if (problems.length === 0) {
  console.log("VERDICT: CLEAN — every row grounded, honest, and consistent.");
} else {
  console.log("VERDICT: ATTENTION — " + problems.join("; "));
  process.exitCode = 2;
}
