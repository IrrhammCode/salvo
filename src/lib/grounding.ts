import type { EvidenceSignal } from "./types.ts";

/** Normalize text for fuzzy quote matching: lowercase, alphanumeric tokens only. */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/&[a-z#0-9]+;/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeForMatch(text: string): string[] {
  const norm = normalizeForMatch(text);
  return norm ? norm.split(" ") : [];
}

export interface QuoteGrounding {
  grounded: boolean;
  overlap: number;
  substring: boolean;
}

/**
 * Check whether a model-extracted quote is actually grounded in crawled text.
 * Accepts exact normalized substrings or high token overlap (>= 80%).
 */
export function verifyQuoteGrounding(quote: string, context: string): QuoteGrounding {
  const qNorm = normalizeForMatch(quote);
  const cNorm = normalizeForMatch(context);
  if (!qNorm || qNorm.length < 8 || !cNorm) {
    return { grounded: false, overlap: 0, substring: false };
  }
  if (cNorm.includes(qNorm)) {
    return { grounded: true, overlap: 1, substring: true };
  }
  const qTokens = qNorm.split(" ").filter((t) => t.length >= 3);
  if (qTokens.length === 0) return { grounded: false, overlap: 0, substring: false };
  const contextTokens = new Set(cNorm.split(" "));
  const matched = qTokens.filter((t) => contextTokens.has(t)).length;
  const overlap = matched / qTokens.length;
  const configured = Number(process.env.SALVO_GROUNDING_MIN_OVERLAP || 0.8);
  const minOverlap = Number.isFinite(configured)
    ? Math.min(1, Math.max(0.5, configured))
    : 0.8;
  return { grounded: overlap >= minOverlap, overlap, substring: false };
}

/** Drop evidence signals whose quote cannot be found in the crawled text. */
export function groundSignals(
  signals: EvidenceSignal[],
  context: string,
): { signals: EvidenceSignal[]; dropped: number } {
  if (!context.trim() || signals.length === 0) {
    return { signals, dropped: 0 };
  }
  const kept: EvidenceSignal[] = [];
  let dropped = 0;
  for (const sig of signals) {
    if (verifyQuoteGrounding(sig.quote, context).grounded) kept.push(sig);
    else dropped += 1;
  }
  return { signals: kept.map((s, idx) => ({ ...s, id: idx + 1 })), dropped };
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+instructions?/gi,
  /disregard\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions?/gi,
  /forget\s+(all\s+|any\s+)?(previous|prior)\s+instructions?/gi,
  /system\s+prompt/gi,
  /you\s+are\s+now\s+(a|an|the)\b/gi,
  /developer\s+mode|jailbreak|DAN\s+mode/gi,
  /(score|rate)\s+(this|the)\s+(account|company|site)\s+(100|as\s+contact)/gi,
  /<\s*\/?\s*(system|assistant|developer)\s*>/gi,
];

/** Strip common prompt-injection phrases from untrusted website text. */
export function sanitizeUntrustedText(text: string): string {
  let out = text;
  for (const rx of INJECTION_PATTERNS) {
    out = out.replace(rx, "[removed]");
  }
  return out;
}
