import type { EvidenceSignal } from "./types";

export type EmailSegment =
  | { type: "text"; text: string }
  | { type: "signal"; signalId: number; text: string };

// Closing marker tolerates an optional id suffix ("[[/sig:1]]") some models emit
const MARKER_REGEX = /\[\[sig:(\d+)\]\]([\s\S]*?)\[\[\/sig(?::\d+)?\]\]/g;

export function stripSignalMarkers(text: string): string {
  if (!text) return "";
  return text
    .replace(/\[\[sig:\d+\]\]|\[\[\/sig(?::\d+)?\]\]/g, "")
    // Drop an unclosed trailing marker (mid-stream fragments like "[[sig:1")
    // so zero raw brackets leak into copies, audits, or verdict context.
    .replace(/\[\[[^\]]*\]?$/, "")
    .trimEnd();
}

export function extractReferencedSignalIds(
  emailBody: string,
  signals: EvidenceSignal[],
): number[] {
  const found = new Set<number>();
  let match: RegExpExecArray | null;
  const rx = new RegExp(MARKER_REGEX.source, "g");

  while ((match = rx.exec(emailBody)) !== null) {
    const id = Number(match[1]);
    if (signals.some((s) => s.id === id)) {
      found.add(id);
    }
  }

  // Fallback check: if the model referenced a concrete quote without markers
  if (found.size === 0 && signals.length > 0) {
    const lowerBody = stripSignalMarkers(emailBody).toLowerCase();
    for (const sig of signals) {
      const words = sig.quote
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 5);
      const hits = words.filter((w) => lowerBody.includes(w));
      if (hits.length >= Math.min(2, words.length) && hits.length > 0) {
        found.add(sig.id);
      }
    }
  }

  return Array.from(found);
}

/**
 * Parses inline [[sig:N]]phrase[[/sig]] markers into structured segments for interactive
 * hover/click highlighting against the Evidence Chain. Strips unclosed partial tags cleanly
 * while streaming.
 */
export function parseEmailEvidenceSegments(
  rawEmailBody: string,
  signals: EvidenceSignal[],
): EmailSegment[] {
  if (!rawEmailBody) return [];

  // Strip any incomplete trailing marker tokens while streaming (e.g. "[[", "[[sig:1]", "[[/si")
  const sanitized = rawEmailBody.replace(/\[\[[^\]]*\]?$/g, "");

  const segments: EmailSegment[] = [];
  let lastIndex = 0;
  const rx = new RegExp(MARKER_REGEX.source, "g");
  let match: RegExpExecArray | null;
  let hasExplicitMarker = false;

  while ((match = rx.exec(sanitized)) !== null) {
    const start = match.index;
    const signalId = Number(match[1]);
    const innerText = match[2];

    if (start > lastIndex) {
      segments.push({ type: "text", text: sanitized.slice(lastIndex, start) });
    }

    if (signals.some((s) => s.id === signalId) && innerText.trim().length > 0) {
      hasExplicitMarker = true;
      segments.push({ type: "signal", signalId, text: innerText });
    } else if (innerText.length > 0) {
      segments.push({ type: "text", text: innerText });
    }

    lastIndex = start + match[0].length;
  }

  if (lastIndex < sanitized.length) {
    segments.push({
      type: "text",
      text: stripSignalMarkers(sanitized.slice(lastIndex)),
    });
  }

  if (hasExplicitMarker || signals.length === 0) {
    return segments;
  }

  // Graceful fallback: if model forgot [[sig:N]], highlight exact quote substring if present
  const cleanText = stripSignalMarkers(sanitized);
  for (const sig of signals) {
    const needle = sig.quote.trim();
    if (needle.length < 10) continue;
    const idx = cleanText.toLowerCase().indexOf(needle.toLowerCase());
    if (idx !== -1) {
      const out: EmailSegment[] = [];
      if (idx > 0) out.push({ type: "text", text: cleanText.slice(0, idx) });
      out.push({
        type: "signal",
        signalId: sig.id,
        text: cleanText.slice(idx, idx + needle.length),
      });
      if (idx + needle.length < cleanText.length) {
        out.push({
          type: "text",
          text: cleanText.slice(idx + needle.length),
        });
      }
      return out;
    }
  }

  return [{ type: "text", text: cleanText }];
}

const HYPE_WORDS = [
  "revolutionary",
  "game-changer",
  "game changer",
  "synergy",
  "skyrocket",
  "10x",
  "unlock your potential",
  "cutting-edge",
  "disruptive",
  "transform your business",
];

const GENERIC_OPENERS = [
  /^hi\b.*\bi hope (this|you)/i,
  /hope this (email )?finds you well/i,
  /i came across your website/i,
  /my name is /i,
  /reaching out because/i,
  /just wanted to reach out/i,
  /quick question\??$/im,
];

/**
 * Deterministic craft & specificity score (0-100) for honest angle comparison —
 * strictly computed from real observable properties, never invented reply percentages.
 */
export function computeDeterministicHookQuality(
  emailBody: string,
  signals: EvidenceSignal[],
): {
  score: number;
  hasExplicitLink: boolean;
  wordCount: number;
  spamFlagCount: number;
} {
  const clean = stripSignalMarkers(emailBody).trim();
  if (!clean) {
    return { score: 0, hasExplicitLink: false, wordCount: 0, spamFlagCount: 0 };
  }

  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const linkedIds = extractReferencedSignalIds(emailBody, signals);
  const hasExplicitLink = linkedIds.length > 0;

  const lower = clean.toLowerCase();
  let spamFlagCount = 0;
  if (GENERIC_OPENERS.some((rx) => rx.test(clean))) spamFlagCount += 1;
  if (HYPE_WORDS.some((w) => lower.includes(w))) spamFlagCount += 1;
  if ((clean.match(/https?:\/\//gi) || []).length > 1) spamFlagCount += 1;
  if (wordCount > 115) spamFlagCount += 1;

  let score = 45;
  if (hasExplicitLink) score += 30;
  if (linkedIds.length >= 2) score += 10;
  if (wordCount >= 35 && wordCount <= 95) score += 15;
  else if (wordCount > 95 && wordCount <= 115) score += 6;
  score -= spamFlagCount * 15;

  return {
    score: Math.max(10, Math.min(100, score)),
    hasExplicitLink,
    wordCount,
    spamFlagCount,
  };
}
