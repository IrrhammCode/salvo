import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeHtmlEntities,
  discoverSubpages,
  extractTitleAndMeta,
  guessCompanyName,
  htmlToCleanText,
} from "../src/lib/crawler.ts";
import { verifyQuoteGrounding } from "../src/lib/grounding.ts";
import { parseRowJsonOutput } from "../src/lib/prompts.ts";

test("extractTitleAndMeta reads title, description, and og fallbacks", () => {
  const html = `<html><head>
    <title>Acme Plumbing &amp; Heating | 24/7 Service</title>
    <meta name="description" content="Same-day repair in Austin.">
  </head><body></body></html>`;
  const meta = extractTitleAndMeta(html);
  assert.equal(meta.title, "Acme Plumbing & Heating | 24/7 Service");
  assert.equal(meta.description, "Same-day repair in Austin.");

  const ogOnly = extractTitleAndMeta(
    `<head><meta property="og:title" content="OG Name"><meta property="og:description" content="OG desc"></head>`,
  );
  assert.equal(ogOnly.title, "OG Name");
  assert.equal(ogOnly.description, "OG desc");
});

test("htmlToCleanText strips chrome, keeps headings and visible copy", () => {
  const html = `<html><head><title>Acme</title></head><body>
    <nav>Home About Contact Pricing</nav>
    <h1>Emergency plumbing done right</h1>
    <p>We offer same-day water heater repair across Austin with flat-rate pricing.</p>
    <script>var secret = "should not appear";</script>
    <footer>Copyright 2026 Acme</footer>
  </body></html>`;
  const text = htmlToCleanText(html, 4000);
  assert.match(text, /Emergency plumbing done right/);
  assert.match(text, /same-day water heater repair/);
  assert.doesNotMatch(text, /should not appear/);
  assert.doesNotMatch(text, /Copyright 2026/);
  assert.ok(text.length <= 4000);
});

test("htmlToCleanText respects maxChars budget", () => {
  const long = `<h1>Heading</h1><p>${"service ".repeat(400)}</p>`;
  const text = htmlToCleanText(long, 300);
  assert.ok(text.length <= 300);
});

test("discoverSubpages finds priority subpages and ignores externals/assets", () => {
  const html = `
    <a href="/pricing">Pricing</a>
    <a href="/about-us">About</a>
    <a href="https://www.acme.com/careers">Careers</a>
    <a href="https://other.com/pricing">External</a>
    <a href="/brochure.pdf">PDF</a>
    <a href="mailto:hi@acme.com">Email</a>
    <a href="/">Home</a>`;
  const found = discoverSubpages(html, "https://acme.com/");
  const sources = found.map((f) => f.source);
  // Budget cap: at most 2 subpages, highest priority first (pricing > careers > about)
  assert.equal(found.length, 2);
  assert.deepEqual(sources, ["pricing", "careers"]);
  assert.ok(!found.some((f) => f.url.includes("other.com")));
  assert.ok(!found.some((f) => f.url.endsWith(".pdf")));
  assert.equal(new Set(sources).size, sources.length);
});

test("guessCompanyName prefers clean page title and falls back to domain", () => {
  assert.equal(guessCompanyName("acme.com", "Acme Plumbing | Austin TX"), "Acme Plumbing");
  assert.equal(guessCompanyName("acme-plumbing.com"), "Acme Plumbing");
  assert.equal(guessCompanyName("acme.com", "A very long title that exceeds the forty two character cap for names"), "Acme");
});

test("decodeHtmlEntities handles named and numeric entities", () => {
  assert.equal(decodeHtmlEntities("Fish &amp; Chips &#65; &quot;best&quot; &lt;3"), 'Fish & Chips A "best" <3');
});

test("grounding threshold is configurable via SALVO_GROUNDING_MIN_OVERLAP", () => {
  const context = "we offer same-day water heater repair across austin with flat rate pricing";
  const quote = "same-day water heater repair across dallas with flat rate pricing";
  // 10/11 tokens match (~0.909): grounded at default 0.8, rejected at 0.95
  delete process.env.SALVO_GROUNDING_MIN_OVERLAP;
  assert.equal(verifyQuoteGrounding(quote, context).grounded, true);
  process.env.SALVO_GROUNDING_MIN_OVERLAP = "0.95";
  assert.equal(verifyQuoteGrounding(quote, context).grounded, false);
  delete process.env.SALVO_GROUNDING_MIN_OVERLAP;
});

test("parseRowJsonOutput rejects unparseable and schema-empty model output", () => {
  assert.throws(
    () => parseRowJsonOutput("not json at all {{{", "Acme"),
    /unparseable JSON output/,
  );
  assert.throws(
    () => parseRowJsonOutput("{}", "Acme"),
    /empty JSON object/,
  );
});

test("htmlToCleanText cuts at a word boundary, never mid-word", () => {
  const html = `<h1>Service</h1><p>${"alpha ".repeat(200)}</p>`;
  const text = htmlToCleanText(html, 103);
  assert.ok(text.length <= 103);
  assert.ok(text.endsWith("alpha"), `expected to end on a full word, got: ...${text.slice(-12)}`);
});

test("skip rows never carry draft text; dangling subjects are dropped", () => {
  const skipRaw = JSON.stringify({
    companyName: "Acme",
    verdict: "skip",
    verdictReason: "Too large",
    disqualifyingSignal: "National franchise",
    icpScore: 20,
    scoreBreakdown: {},
    signals: [],
    emailSubject: "Dangling subject",
    emailBody: "Should not ship",
    linkedinDm: "Should not ship",
  });
  const skip = parseRowJsonOutput(skipRaw, "Acme");
  assert.equal(skip.emailSubject, "");
  assert.equal(skip.emailBody, "");
  assert.equal(skip.linkedinDm, "");

  const noBody = parseRowJsonOutput(
    JSON.stringify({
      verdict: "contact",
      verdictReason: "Good fit",
      icpScore: 80,
      scoreBreakdown: {},
      signals: [],
      emailSubject: "Orphan subject",
      emailBody: "",
    }),
    "Acme",
  );
  assert.equal(noBody.emailSubject, "");
  assert.equal(noBody.emailBody, "");
});
