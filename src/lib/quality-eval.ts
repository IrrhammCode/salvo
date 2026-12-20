import { parseRowJsonOutput, safeParseLlmJson } from "./prompts.ts";
import { verifyQuoteGrounding } from "./grounding.ts";
import { auditEmailHonesty } from "./honesty-check.ts";

const CONTEXT = `=== SOURCE: HOMEPAGE (https://acme.com) ===
Title: Acme Plumbing
Body:
Same-day service across the metro area. Book a technician online in under 60 seconds. Free estimate within 24 hours.`;

export interface GoldenCase {
  name: string;
  raw: string;
  expect: {
    verdict?: string;
    maxScore?: number;
    minScore?: number;
    maxSignals?: number;
    minSignals?: number;
    ungrounded?: number;
    followupsEmpty?: boolean;
    grounded?: boolean;
  };
}

function output(overrides: Record<string, unknown>): string {
  return JSON.stringify({
    companyName: "Acme Plumbing",
    verdict: "contact",
    verdictReason: "Matches the offer with visible booking signals.",
    scoreBreakdown: {
      segmentFit: { score: 28, max: 30, signalFound: true, reason: "Local HVAC plumber matches" },
      budgetSignal: { score: 20, max: 25, signalFound: true, reason: "Pricing page present" },
      timingSignal: { score: 18, max: 25, signalFound: true, reason: "Booking funnel gap" },
      reachability: { score: 16, max: 20, signalFound: true, reason: "Public booking page" },
    },
    signals: [
      { source: "homepage", quote: "Same-day service across the metro area", whyItMatters: "Urgent demand" },
      { source: "pricing", quote: "Free estimate within 24 hours", whyItMatters: "Estimate funnel" },
    ],
    emailSubject: "Quick idea for Acme",
    emailBody: "Saw [[sig:1]]Same-day service across the metro area[[/sig]] — worth a quick look?",
    followupDay3: "Day 3: fresh angle on the pricing page.",
    followupDay7: "Day 7: low-pressure close.",
    linkedinDm: "Quick note about missed calls.",
    hookSummary: "Same-day service hook",
    ...overrides,
  });
}

/** Golden fixtures covering the core deterministic guarantees of the engine. */
export const GOLDEN_CASES: GoldenCase[] = [
  {
    name: "grounded contact row passes",
    raw: output({}),
    expect: { verdict: "contact", minScore: 70, maxScore: 82, minSignals: 2, ungrounded: 0, grounded: true },
  },
  {
    name: "fabricated quote is dropped and contact downgraded",
    raw: output({
      signals: [{ source: "pricing", quote: "Raised $50M Series C led by Sequoia", whyItMatters: "x" }],
    }),
    expect: { verdict: "consider", maxSignals: 0, ungrounded: 1 },
  },
  {
    name: "missing-signal components are clamped in code",
    raw: output({
      scoreBreakdown: {
        segmentFit: { score: 30, max: 30, signalFound: true, reason: "match" },
        budgetSignal: { score: 25, max: 25, signalFound: false, reason: "No budget signal found on crawled pages." },
        timingSignal: { score: 25, max: 25, signalFound: false, reason: "No timing signal found on crawled pages." },
        reachability: { score: 20, max: 20, signalFound: false, reason: "No public contact/team signal found." },
      },
    }),
    expect: { maxScore: 44, verdict: "skip" },
  },
  {
    name: "skip rows never carry follow-ups",
    raw: output({
      verdict: "skip",
      verdictReason: "National franchise chain",
      disqualifyingSignal: "National franchise with corporate call center",
    }),
    expect: { verdict: "skip", followupsEmpty: true },
  },
  {
    name: "malformed JSON with stray quotes still parses",
    raw: '{"companyName":"Acme","verdict":"contact","verdictReason":"He said "hi" and fit","scoreBreakdown":{"segmentFit":{"score":28,"max":30,"signalFound":true,"reason":"x"},"budgetSignal":{"score":20,"max":25,"signalFound":true,"reason":"x"},"timingSignal":{"score":18,"max":25,"signalFound":true,"reason":"x"},"reachability":{"score":16,"max":20,"signalFound":true,"reason":"x"}},"signals":[{"source":"homepage","quote":"Same-day service across the metro area","whyItMatters":"x"}],"emailBody":"Saw [[sig:1]]Same-day service across the metro area[[/sig]]."}',
    expect: { verdict: "contact", minSignals: 1 },
  },
];

export interface EvalResult {
  name: string;
  passed: boolean;
  detail: string;
}

export function runGoldenEvals(): EvalResult[] {
  return GOLDEN_CASES.map((c) => {
    const parsed = parseRowJsonOutput(c.raw, "Acme", "homepage", CONTEXT);
    const problems: string[] = [];
    const e = c.expect;
    if (e.verdict && parsed.verdict !== e.verdict) problems.push(`verdict ${parsed.verdict} ≠ ${e.verdict}`);
    if (e.minScore !== undefined && parsed.icpScore < e.minScore) problems.push(`score ${parsed.icpScore} < ${e.minScore}`);
    if (e.maxScore !== undefined && parsed.icpScore > e.maxScore) problems.push(`score ${parsed.icpScore} > ${e.maxScore}`);
    if (e.minSignals !== undefined && parsed.signals.length < e.minSignals) problems.push(`signals ${parsed.signals.length} < ${e.minSignals}`);
    if (e.maxSignals !== undefined && parsed.signals.length > e.maxSignals) problems.push(`signals ${parsed.signals.length} > ${e.maxSignals}`);
    if (e.ungrounded !== undefined && (parsed.ungroundedSignals ?? 0) !== e.ungrounded) problems.push(`ungrounded ${parsed.ungroundedSignals ?? 0} ≠ ${e.ungrounded}`);
    if (e.followupsEmpty && (parsed.followupDay3 || parsed.followupDay7)) problems.push("skip row has follow-ups");
    if (e.grounded) {
      const bad = parsed.signals.filter((s) => !verifyQuoteGrounding(s.quote, CONTEXT).grounded);
      if (bad.length > 0) problems.push(`${bad.length} ungrounded signal(s) kept`);
    }
    // Honesty audit must always produce a deterministic result without throwing.
    try {
      const audit = auditEmailHonesty({
        emailSubject: parsed.emailSubject,
        emailBody: parsed.emailBody,
        followupDay3: parsed.followupDay3,
        followupDay7: parsed.followupDay7,
        signals: parsed.signals,
        verdict: parsed.verdict,
        crawledContextText: CONTEXT,
      });
      if (audit.checks.length < 5) problems.push("honesty audit missing checks");
    } catch {
      problems.push("honesty audit threw");
    }
    return { name: c.name, passed: problems.length === 0, detail: problems.join("; ") || "ok" };
  });
}

// ---------- Local quality trace log ----------
const LOG_KEY = "salvo_quality_log_v1";

export interface QualityLogEntry {
  at: string;
  type: "row" | "draft_edit";
  domain: string;
  verdict?: string;
  score?: number;
  signals?: number;
  ungrounded?: number;
  honestyPassed?: number;
  honestyTotal?: number;
  field?: string;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadQualityLog(): QualityLogEntry[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(LOG_KEY) ?? "[]");
    return Array.isArray(raw) ? (raw as QualityLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendQualityLog(entry: Omit<QualityLogEntry, "at">): void {
  const s = storage();
  if (!s) return;
  try {
    const log = loadQualityLog();
    log.unshift({ ...entry, at: new Date().toISOString() });
    s.setItem(LOG_KEY, JSON.stringify(log.slice(0, 300)));
  } catch {
    // ignore
  }
}

export function clearQualityLog(): void {
  try {
    storage()?.removeItem(LOG_KEY);
  } catch {
    // ignore
  }
}

export interface QualitySummary {
  rows: number;
  groundedRate: number;
  avgHonesty: number;
  draftEdits: number;
  lastAt: string | null;
}

export function summarizeQualityLog(log?: QualityLogEntry[]): QualitySummary {
  const entries = log ?? loadQualityLog();
  const rows = entries.filter((e) => e.type === "row");
  const grounded = rows.filter((e) => (e.ungrounded ?? 0) === 0 && (e.signals ?? 0) > 0).length;
  const honestyRows = rows.filter((e) => (e.honestyTotal ?? 0) > 0);
  const avgHonesty = honestyRows.length
    ? Math.round(
        (honestyRows.reduce((a, e) => a + (e.honestyPassed ?? 0) / (e.honestyTotal || 1), 0) / honestyRows.length) * 100,
      )
    : 0;
  return {
    rows: rows.length,
    groundedRate: rows.length ? Math.round((grounded / rows.length) * 100) : 0,
    avgHonesty,
    draftEdits: entries.filter((e) => e.type === "draft_edit").length,
    lastAt: entries[0]?.at ?? null,
  };
}

export { safeParseLlmJson };
