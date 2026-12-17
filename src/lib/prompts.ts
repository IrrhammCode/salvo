import {
  ANGLE_OPTIONS,
  type AngleId,
  type CrawlSourceType,
  type EvidenceSignal,
  type ExplainableScore,
  type RowVerdict,
  type ScoreComponent,
} from "./types";
import type { ChatMessage } from "./fireworks";

export interface RowGenerationInput {
  domain: string;
  companyNameGuess: string;
  offer: string;
  targetPersona?: string;
  angle: AngleId;
  crawledText: string;
  availableSources: CrawlSourceType[];
}

export interface ParsedRowOutput {
  companyName: string;
  verdict: RowVerdict;
  verdictReason: string;
  disqualifyingSignal?: string;
  icpScore: number;
  scoreBreakdown: ExplainableScore;
  signals: EvidenceSignal[];
  emailSubject: string;
  emailBody: string;
  linkedinDm: string;
}

export function getAngleOption(angleId: AngleId) {
  return ANGLE_OPTIONS.find((a) => a.id === angleId) ?? ANGLE_OPTIONS[0];
}

export function buildRowMessages(input: RowGenerationInput): ChatMessage[] {
  const angleObj = getAngleOption(input.angle);
  const personaLine = input.targetPersona?.trim()
    ? `Target buyer persona: ${input.targetPersona.trim()}`
    : "Target buyer persona: Founder, Head of Growth, or Operations Owner";

  const systemPrompt = `You are a disciplined senior B2B GTM strategist evaluating whether a prospect deserves outbound outreach — NOT a spam generator.

Core rules:
1. JUDGMENT OVER VOLUME: Be willing to mark a company "skip" if the crawled site shows wrong segment, massive mismatch, competitor, no buying need, or missing fit. Only mark "contact" for strong grounded fits (score >= 70), "consider" for plausible mid fits (45-69), and "skip" for weak/disqualified fits (< 45).
2. STRICT GROUNDING: Every signal quote MUST be an exact short phrase or concrete fact directly from the crawled site text provided. Tag each signal with its exact source label (${input.availableSources.join(", ")}). Never invent metrics, pricing, customers, or hiring that are not in the text.
3. HONEST SCORING: Score four components objectively:
   - segmentFit (0-30): does their actual business match the offer's ICP?
   - budgetSignal (0-25): commercial scale, paid tiers, team size, or revenue indicators visible on site. If absent, set signalFound=false and score <= 6 with reason "No budget signal found on crawled pages."
   - timingSignal (0-25): active hiring, recent launch, visible funnel gap, or clear trigger on site. If absent, set signalFound=false and score <= 6 with reason "No timing signal found on crawled pages."
   - reachability (0-20): clear contact/booking/team/founder entry path visible on site vs opaque corporate wall. If absent, set signalFound=false and score <= 5 with reason "No public contact/team signal found."
4. HIGH-CRAFT OUTBOUND:
   - Cold email: under 90 words, plain human language, ZERO clichés ("I hope this finds you well", "came across your website", "game-changer", "revolutionize", "synergy", "quick question"), zero emoji, no filler sign-off.
   - Reference at least one extracted signal directly in the cold email.
   - LinkedIn DM: 1-2 conversational sentences, under 40 words, zero pitch-slap.
   - Even if verdict is "skip", still include a brief fallback email/DM (or note why we wouldn't send) so the operator can inspect it.
5. OUTPUT STRICTLY VALID JSON ONLY — no markdown fences, no commentary before or after the JSON object.`;

  const userPrompt = `Offer being pitched:
${input.offer.trim()}

${personaLine}

Outreach angle: ${angleObj.label} — ${angleObj.instruction}

Prospect domain: ${input.domain} (guessed name: ${input.companyNameGuess})

Crawled live website content:
${input.crawledText.slice(0, 4200)}

Return a single JSON object with EXACTLY these keys:
{
  "companyName": "string",
  "verdict": "contact" | "consider" | "skip",
  "verdictReason": "one crisp operator sentence explaining contact/consider/skip",
  "disqualifyingSignal": "string or empty string if not skipped",
  "scoreBreakdown": {
    "segmentFit": { "score": 0-30, "max": 30, "signalFound": true/false, "reason": "short evidence-backed reason" },
    "budgetSignal": { "score": 0-25, "max": 25, "signalFound": true/false, "reason": "short evidence-backed reason or 'No budget signal found'" },
    "timingSignal": { "score": 0-25, "max": 25, "signalFound": true/false, "reason": "short evidence-backed reason or 'No timing signal found'" },
    "reachability": { "score": 0-20, "max": 20, "signalFound": true/false, "reason": "short evidence-backed reason or 'No public contact signal found'" }
  },
  "signals": [
    { "id": 1, "source": "${input.availableSources[0] || "homepage"}", "quote": "exact short phrase/fact pulled from site (max 18 words)", "whyItMatters": "1 short line tying signal to offer" },
    { "id": 2, "source": "${input.availableSources[1] || input.availableSources[0] || "homepage"}", "quote": "second grounded phrase/fact from site", "whyItMatters": "1 short line" }
  ],
  "emailSubject": "short natural subject (3-6 words, lowercase-friendly, no hype)",
  "emailBody": "concise cold email under 90 words referencing signal 1 naturally",
  "linkedinDm": "conversational LinkedIn DM under 40 words"
}`;

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeComponent(
  raw: Partial<ScoreComponent> | undefined,
  max: number,
  fallbackLabel: string,
): ScoreComponent {
  const score = clamp(Number(raw?.score ?? 0), 0, max);
  const reason =
    typeof raw?.reason === "string" && raw.reason.trim().length > 0
      ? raw.reason.trim()
      : `No ${fallbackLabel} found on crawled pages.`;
  const signalFound =
    typeof raw?.signalFound === "boolean"
      ? raw.signalFound
      : !/no .*signal found/i.test(reason) && score > Math.round(max * 0.25);

  return { score, max, signalFound, reason };
}

const VALID_SOURCES = new Set<CrawlSourceType>([
  "homepage",
  "pricing",
  "careers",
  "blog",
  "services",
  "about",
  "manual",
]);

function extractJsonObject(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

export function parseRowJsonOutput(
  rawContent: string,
  fallbackCompanyName: string,
  defaultSource: CrawlSourceType = "homepage",
): ParsedRowOutput {
  const jsonText = extractJsonObject(rawContent);
  const data = JSON.parse(jsonText) as Record<string, unknown>;

  const rawBreakdown = (data.scoreBreakdown ?? {}) as Record<
    string,
    Partial<ScoreComponent>
  >;

  const segmentFit = normalizeComponent(
    rawBreakdown.segmentFit,
    30,
    "segment fit signal",
  );
  const budgetSignal = normalizeComponent(
    rawBreakdown.budgetSignal,
    25,
    "budget signal",
  );
  const timingSignal = normalizeComponent(
    rawBreakdown.timingSignal,
    25,
    "timing signal",
  );
  const reachability = normalizeComponent(
    rawBreakdown.reachability,
    20,
    "contact/reachability signal",
  );

  // Score is strictly the sum of the four visible components — never a disconnected black-box number.
  const total =
    segmentFit.score +
    budgetSignal.score +
    timingSignal.score +
    reachability.score;

  const scoreBreakdown: ExplainableScore = {
    total,
    segmentFit,
    budgetSignal,
    timingSignal,
    reachability,
  };

  let verdict: RowVerdict =
    data.verdict === "contact" ||
    data.verdict === "consider" ||
    data.verdict === "skip"
      ? data.verdict
      : total >= 70
        ? "contact"
        : total >= 45
          ? "consider"
          : "skip";

  // Keep score and verdict aligned if the model drifted significantly
  if (total < 40 && verdict === "contact") {
    verdict = "skip";
  }

  const rawSignals = Array.isArray(data.signals) ? data.signals : [];
  const signals: EvidenceSignal[] = rawSignals
    .slice(0, 3)
    .map((item, idx) => {
      const obj = (item ?? {}) as Record<string, unknown>;
      const rawSource = String(obj.source || defaultSource).toLowerCase() as CrawlSourceType;
      const source = VALID_SOURCES.has(rawSource) ? rawSource : defaultSource;
      return {
        id: idx + 1,
        source,
        quote: String(obj.quote || "").trim(),
        whyItMatters: String(obj.whyItMatters || "").trim(),
      };
    })
    .filter((s) => s.quote.length > 0);

  return {
    companyName:
      typeof data.companyName === "string" && data.companyName.trim().length > 0
        ? data.companyName.trim()
        : fallbackCompanyName,
    verdict,
    verdictReason:
      typeof data.verdictReason === "string" && data.verdictReason.trim().length > 0
        ? data.verdictReason.trim()
        : "Evaluated against crawled site evidence.",
    disqualifyingSignal:
      typeof data.disqualifyingSignal === "string" &&
      data.disqualifyingSignal.trim().length > 0
        ? data.disqualifyingSignal.trim()
        : undefined,
    icpScore: total,
    scoreBreakdown,
    signals,
    emailSubject:
      typeof data.emailSubject === "string" ? data.emailSubject.trim() : "",
    emailBody:
      typeof data.emailBody === "string" ? data.emailBody.trim() : "",
    linkedinDm:
      typeof data.linkedinDm === "string" ? data.linkedinDm.trim() : "",
  };
}
