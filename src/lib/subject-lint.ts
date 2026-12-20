/**
 * Deterministic subject-line lint for cold emails.
 * Grounded in 2025-2026 cold email benchmarks: 36–50 chars / 6–10 words displays
 * fully on mobile, spam-trigger words get reported straight from the subject,
 * and AI-cliché openers ("Quick question", "Following up") are pattern-matched.
 */

export type SubjectIssueSeverity = "warn" | "info";

export interface SubjectIssue {
  id: string;
  severity: SubjectIssueSeverity;
  label: string;
  detail: string;
}

export interface SubjectLintResult {
  /** True when there are no warn-level issues and the subject is non-empty. */
  ok: boolean;
  charCount: number;
  wordCount: number;
  issues: SubjectIssue[];
}

const IDEAL_CHARS_MIN = 36;
const IDEAL_CHARS_MAX = 50;
const MAX_CHARS = 60;
const MAX_WORDS = 10;

const SPAM_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bfree\b/i, label: '"free"' },
  { pattern: /\b\d+\s*%\s*off\b|\bpercent off\b/i, label: '"% off"' },
  { pattern: /\bdiscount\b/i, label: '"discount"' },
  { pattern: /\bguarantee[ds]?\b/i, label: '"guaranteed"' },
  { pattern: /\bact now\b/i, label: '"act now"' },
  { pattern: /\blimited[\s-]time\b/i, label: '"limited time"' },
  { pattern: /\burgent\b/i, label: '"urgent"' },
  { pattern: /\brisk[\s-]free\b/i, label: '"risk-free"' },
  { pattern: /\b(buy now|order now|shop now)\b/i, label: '"buy now"' },
  { pattern: /\b(prize|winner|congratulations you)\b/i, label: '"prize/winner"' },
  { pattern: /\bspecial offer\b/i, label: '"special offer"' },
  { pattern: /\bcheap(est)?\b|\blowest price\b/i, label: '"cheap/lowest price"' },
];

const CLICHE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /^quick question\b/i, label: '"Quick question" — now reads as automation' },
  { pattern: /^(just )?following up\b/i, label: '"Following up" — pattern-matched as template' },
  { pattern: /^checking in\b/i, label: '"Checking in" — reads as filler' },
  { pattern: /^touching base\b/i, label: '"Touching base" — reads as filler' },
  { pattern: /^circling back\b/i, label: '"Circling back" — reads as filler' },
  { pattern: /^just (reaching out|wanted to reach out)\b|^reaching out\b/i, label: '"Reaching out" — generic opener' },
  { pattern: /^partnership opportunity\b/i, label: '"Partnership opportunity" — generic sales template' },
  { pattern: /^opportunity for\b/i, label: '"Opportunity for…" — generic sales template' },
  { pattern: /^quick chat\b/i, label: '"Quick chat" — generic sales template' },
  { pattern: /^are you open to\b/i, label: '"Are you open to…" — generic sales template' },
  { pattern: /^(hello|hi|hey|greetings)[!.\s]*$/i, label: "Bare greeting — says nothing about them" },
  { pattern: /^(quick note|short note|a quick idea)[!.\s]*$/i, label: "Vague filler subject — no specific hook" },
];

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

export function lintSubjectLine(raw: string): SubjectLintResult {
  const subject = (raw || "").trim();
  const issues: SubjectIssue[] = [];

  if (!subject) {
    issues.push({
      id: "missing",
      severity: "warn",
      label: "No subject line",
      detail: "Add a specific 3–6 word subject (36–50 characters).",
    });
    return { ok: false, charCount: 0, wordCount: 0, issues };
  }

  const charCount = subject.length;
  const words = subject.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  if (charCount > MAX_CHARS) {
    issues.push({
      id: "length",
      severity: "warn",
      label: "Too long for mobile",
      detail: `${charCount} chars — keep to ${IDEAL_CHARS_MIN}–${IDEAL_CHARS_MAX} so the whole subject shows on a phone.`,
    });
  } else if (charCount > IDEAL_CHARS_MAX) {
    issues.push({
      id: "length",
      severity: "info",
      label: "Slightly over ideal length",
      detail: `${charCount} chars — ${IDEAL_CHARS_MIN}–${IDEAL_CHARS_MAX} is the sweet spot.`,
    });
  } else if (charCount < 20) {
    issues.push({
      id: "length",
      severity: "info",
      label: "Very short subject",
      detail: `${charCount} chars — add one specific detail from their site to earn the open.`,
    });
  }

  if (wordCount > MAX_WORDS) {
    issues.push({
      id: "words",
      severity: "warn",
      label: "Too many words",
      detail: `${wordCount} words — 6–10 words reads cleanly and scans fast.`,
    });
  }

  const matchedSpam = SPAM_PATTERNS.filter((s) => s.pattern.test(subject)).map((s) => s.label);
  if (matchedSpam.length > 0) {
    issues.push({
      id: "spam",
      severity: "warn",
      label: "Spam-trigger word",
      detail: `Contains ${matchedSpam.join(", ")} — many recipients report spam from the subject alone.`,
    });
  }

  const matchedCliche = CLICHE_PATTERNS.filter((c) => c.pattern.test(subject)).map((c) => c.label);
  if (matchedCliche.length > 0) {
    issues.push({
      id: "cliche",
      severity: "warn",
      label: "Template cliché",
      detail: `${matchedCliche[0]} — use a specific observation instead.`,
    });
  }

  const allCapsWords = words.filter((w) => w.length >= 3 && /^[A-Z0-9%$!]+$/.test(w) && /[A-Z]/.test(w));
  if (allCapsWords.length >= 2) {
    issues.push({
      id: "allcaps",
      severity: "warn",
      label: "ALL CAPS words",
      detail: `"${allCapsWords[0]}" and ${allCapsWords.length - 1} more — caps read as shouting/spam.`,
    });
  }

  const exclamations = (subject.match(/!/g) || []).length;
  if (exclamations >= 2) {
    issues.push({
      id: "exclaim",
      severity: "warn",
      label: "Too many exclamation marks",
      detail: `${exclamations} "!" marks — promotional tone; one at most, ideally none.`,
    });
  }

  if (EMOJI_REGEX.test(subject)) {
    issues.push({
      id: "emoji",
      severity: "warn",
      label: "Emoji in subject",
      detail: "Emoji in cold subjects reads promotional and trips filters — drop it.",
    });
  }

  const ok = issues.every((i) => i.severity !== "warn");
  return { ok, charCount, wordCount, issues };
}
