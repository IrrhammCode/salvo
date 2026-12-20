import {
  extractReferencedSignalIds,
  stripSignalMarkers,
} from "./evidence-markup.ts";
import { verifyQuoteGrounding } from "./grounding.ts";
import { lintSubjectLine } from "./subject-lint.ts";
import type { EvidenceSignal, RowVerdict } from "./types.ts";

export interface HonestyCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface EmailHonestyAudit {
  personalizationDepth: "deep" | "grounded" | "thin";
  personalizationLabel: string;
  wordCount: number;
  spamFlags: string[];
  checks: HonestyCheckItem[];
  passedCount: number;
  totalCount: number;
}

const GENERIC_OPENERS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /hope this (email )?finds you well/i, label: '"hope this finds you well"' },
  { pattern: /i hope you('re| are) doing well/i, label: '"hope you are doing well"' },
  { pattern: /i came across your website/i, label: '"came across your website"' },
  { pattern: /^my name is\b/im, label: '"my name is" opener' },
  { pattern: /just wanted to reach out/i, label: '"just wanted to reach out"' },
  { pattern: /reaching out because/i, label: '"reaching out because"' },
  { pattern: /\bquick question\b/i, label: '"quick question" cliché' },
];

// Template placeholders that must never survive into a send-ready draft
// (matches "[Your Name]", "[Founder Name]", "[Name]", "[Company Name]", "[Email]", etc.)
const PLACEHOLDER_PATTERN =
  /\[\s*(?:[A-Za-z]+\s+){0,2}(?:name|company|business|website|domain|role|title|email|phone)\s*\]/i;

const HYPE_WORDS = [
  "revolutionary",
  "game-changer",
  "game changer",
  "synergy",
  "skyrocket",
  "10x",
  "cutting-edge",
  "disruptive",
  "guaranteed",
  "unlock your potential",
  "transform your business",
  "best-in-class",
  "world-class",
];

const LAZY_FOLLOWUP_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /just bumping/i, label: '"just bumping"' },
  { pattern: /bumping this/i, label: '"bumping this"' },
  { pattern: /circling back/i, label: '"circling back"' },
  { pattern: /touching base/i, label: '"touching base"' },
  { pattern: /did you get a chance to see/i, label: '"did you see my last email"' },
  { pattern: /floating this to the top/i, label: '"floating to the top"' },
];

export function auditEmailHonesty(params: {
  emailSubject?: string;
  emailBody: string;
  followupDay3?: string;
  followupDay7?: string;
  signals: EvidenceSignal[];
  verdict: RowVerdict;
  crawledContextText?: string;
  compliance?: { active: boolean; hasAddress: boolean; hasOptOut: boolean };
}): EmailHonestyAudit {
  const cleanBody = stripSignalMarkers(params.emailBody || "").trim();
  const cleanDay3 = stripSignalMarkers(params.followupDay3 || "").trim();
  const cleanDay7 = stripSignalMarkers(params.followupDay7 || "").trim();

  const words = cleanBody ? cleanBody.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  const citedIds = extractReferencedSignalIds(params.emailBody || "", params.signals);
  const personalizationDepth: EmailHonestyAudit["personalizationDepth"] =
    citedIds.length >= 2 ? "deep" : citedIds.length === 1 ? "grounded" : "thin";

  const personalizationLabel =
    personalizationDepth === "deep"
      ? `Deep (${citedIds.length} site signals cited)`
      : personalizationDepth === "grounded"
        ? "Grounded (1 live site signal cited)"
        : "Thin (no live signal explicitly cited)";

  const spamFlags: string[] = [];

  // 1. Generic opener + template placeholder check
  const matchedOpeners = GENERIC_OPENERS.filter((g) => g.pattern.test(cleanBody)).map(
    (g) => g.label,
  );
  if (matchedOpeners.length > 0) {
    spamFlags.push(`Generic opener: ${matchedOpeners[0]}`);
  }
  const hasPlaceholder =
    PLACEHOLDER_PATTERN.test(cleanBody) ||
    PLACEHOLDER_PATTERN.test(cleanDay3) ||
    PLACEHOLDER_PATTERN.test(cleanDay7);
  if (hasPlaceholder) {
    spamFlags.push('Template placeholder like "[Your Name]" left in draft');
  }

  // 2. Hype words check
  const lowerBody = cleanBody.toLowerCase();
  const matchedHype = HYPE_WORDS.filter((w) => lowerBody.includes(w));
  if (matchedHype.length > 0) {
    spamFlags.push(`Hype language: "${matchedHype[0]}"`);
  }

  // 3. Link hygiene check
  const linkMatches = cleanBody.match(/https?:\/\/\S+/gi) || [];
  if (linkMatches.length > 1) {
    spamFlags.push(`${linkMatches.length} links in cold email (spam filter risk)`);
  }

  // 4. Exclamation / hype punctuation check
  const exclamationCount = (cleanBody.match(/!/g) || []).length;
  if (exclamationCount >= 2) {
    spamFlags.push(`${exclamationCount} exclamation marks (reads promotional)`);
  }

  // 5. Length check
  const concisePassed = wordCount > 0 && wordCount <= 95;
  if (wordCount > 110) {
    spamFlags.push(`${wordCount} words (too long for cold founder email)`);
  }

  // 6. Follow-up anti-bump discipline (for qualified accounts)
  const combinedFollowups = `${cleanDay3} ${cleanDay7}`.trim();
  const matchedLazyFollowup = LAZY_FOLLOWUP_PATTERNS.filter((f) =>
    f.pattern.test(combinedFollowups),
  ).map((f) => f.label);
  if (matchedLazyFollowup.length > 0) {
    spamFlags.push(`Lazy follow-up filler: ${matchedLazyFollowup[0]}`);
  }

  const checks: HonestyCheckItem[] = [
    {
      id: "evidence",
      label: "Live-site hook",
      passed: citedIds.length >= 1,
      detail:
        citedIds.length >= 1
          ? `References ${citedIds.length} pulled signal${citedIds.length > 1 ? "s" : ""} from crawled pages`
          : "No live signal linked — tighten opening line before sending",
    },
    {
      id: "brevity",
      label: "Founder brevity",
      passed: concisePassed,
      detail:
        wordCount === 0
          ? "No draft yet"
          : concisePassed
            ? `${wordCount} words (reads cleanly on mobile)`
            : `${wordCount} words — trim under 95 words before sending`,
    },
    {
      id: "opener",
      label: "Zero generic opener",
      passed: matchedOpeners.length === 0 && !hasPlaceholder,
      detail:
        matchedOpeners.length > 0
          ? `Flagged ${matchedOpeners.join(", ")}`
          : hasPlaceholder
            ? 'Template placeholder like "[Your Name]" left in draft — replace before sending'
            : "Opens directly on observation, no template filler",
    },
    {
      id: "hype",
      label: "Zero hype & link bloat",
      passed:
        matchedHype.length === 0 && linkMatches.length <= 1 && exclamationCount < 2,
      detail:
        matchedHype.length === 0 && linkMatches.length <= 1 && exclamationCount < 2
          ? `Plain tone, ${linkMatches.length} link${linkMatches.length === 1 ? "" : "s"}`
          : [
              matchedHype.length > 0 ? `hype: "${matchedHype[0]}"` : "",
              linkMatches.length > 1 ? `${linkMatches.length} links` : "",
              exclamationCount >= 2 ? `${exclamationCount} "!" marks` : "",
            ]
              .filter(Boolean)
              .join(" · "),
    },
  ];

  // Grounding check: when crawled text is available, verify cited quotes actually appear in it.
  if (params.crawledContextText && params.crawledContextText.trim()) {
    const citedSignals = params.signals.filter((sig) => citedIds.includes(sig.id));
    const pool = citedSignals.length > 0 ? citedSignals : params.signals;
    const ungrounded = pool.filter(
      (sig) => !verifyQuoteGrounding(sig.quote, params.crawledContextText as string).grounded,
    );
    checks.push({
      id: "grounding",
      label: "Quotes grounded in crawled text",
      passed: pool.length > 0 && ungrounded.length === 0,
      detail:
        pool.length === 0
          ? "No evidence quotes to verify"
          : ungrounded.length === 0
            ? `All ${pool.length} quote${pool.length === 1 ? "" : "s"} found in the crawled pages`
            : `${ungrounded.length} quote${ungrounded.length === 1 ? "" : "s"} not found in crawled text — re-check before sending`,
    });
  }

  if (params.compliance?.active && params.verdict !== "skip") {
    const ok = params.compliance.hasAddress && params.compliance.hasOptOut;
    checks.push({
      id: "compliance",
      label: "Opt-out + physical address footer",
      passed: ok,
      detail: ok
        ? "CAN-SPAM footer appended at copy/export (sender, address, opt-out)"
        : "Add your physical address + opt-out line in Settings → Draft compliance",
    });
  }

  // Subject line lint (mobile length, spam-trigger words, template clichés).
  // Only audited when a subject is supplied and a draft exists to send.
  if (
    params.verdict !== "skip" &&
    cleanBody.length > 0 &&
    typeof params.emailSubject === "string"
  ) {
    const lint = lintSubjectLine(params.emailSubject);
    const warnIssues = lint.issues.filter((i) => i.severity === "warn");
    for (const issue of warnIssues) {
      spamFlags.push(`Subject: ${issue.label}`);
    }
    checks.push({
      id: "subject",
      label: "Subject line deliverable",
      passed: lint.ok,
      detail:
        warnIssues.length > 0
          ? warnIssues.map((i) => i.detail).join(" ")
          : `${lint.charCount} chars, ${lint.wordCount} words — shows fully on mobile, no spam triggers`,
    });
  }

  if (params.verdict !== "skip" && combinedFollowups.length > 0) {
    checks.push({
      id: "followups",
      label: "Non-generic Day-3 / Day-7",
      passed: matchedLazyFollowup.length === 0 && cleanDay3.length > 15 && cleanDay7.length > 15,
      detail:
        matchedLazyFollowup.length > 0
          ? `Flagged ${matchedLazyFollowup[0]}`
          : cleanDay3.length > 15 && cleanDay7.length > 15
            ? "Both follow-ups add a fresh angle — zero 'just bumping' filler"
            : "One follow-up draft is short or missing",
    });
  }

  const passedCount = checks.filter((c) => c.passed).length;

  return {
    personalizationDepth,
    personalizationLabel,
    wordCount,
    spamFlags,
    checks,
    passedCount,
    totalCount: checks.length,
  };
}
