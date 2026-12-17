import {
  ANGLE_OPTIONS,
  type AngleId,
  type BatchRowResult,
  type BatchVerdict,
  type CrawlSourceType,
  type EvidenceSignal,
  type ExplainableScore,
  type RowVerdict,
  type ScoreComponent,
} from "./types";
import type { ChatMessage } from "./fireworks";
import { stripSignalMarkers } from "./evidence-markup";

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
  hookSummary?: string;
}

export function getAngleOption(angleId: AngleId) {
  return ANGLE_OPTIONS.find((a) => a.id === angleId) ?? ANGLE_OPTIONS[0];
}

export function buildRowMessages(input: RowGenerationInput): ChatMessage[] {
  const angleObj = getAngleOption(input.angle);
  const personaLine = input.targetPersona?.trim()
    ? `Target buyer persona: ${input.targetPersona.trim()}`
    : "Target buyer persona: Founder, Owner, or Head of Growth";

  const systemPrompt = `You are the outbound researcher for a solo founder doing founder-led sales — NOT a spam generator. The founder only has time to email the right few accounts this week.

Core rules:
1. JUDGMENT OVER VOLUME: Be strict and honest. Mark "skip" if the live site reveals wrong segment, enterprise giant / national franchise mismatch, competitor, already clearly solved in-house, or weak fit (< 48). Mark "contact" only for clear, high-conviction fits (>= 70). Mark "consider" for mid fits (48-69).
2. STRICT EVIDENCE CHAINS: Extract 2 to 3 concrete grounded signals verbatim or near-verbatim from the crawled site text provided. Tag each signal with its exact source label (${input.availableSources.join(", ")}). NEVER invent facts, funding, pricing, or hiring not present in the crawled text.
3. EXPLAINABLE HONEST SCORING: Score four components objectively (total is computed in code as their sum):
   - segmentFit (0-30): does their actual business match the founder's offer?
   - budgetSignal (0-25): commercial scale, paid tiers, multi-location/team size, or clear revenue cues on site. If missing, set signalFound=false, score <= 5, reason="No budget signal found on crawled pages."
   - timingSignal (0-25): hiring, recent launch/blog activity, or visible funnel/conversion gap on site. If missing, set signalFound=false, score <= 5, reason="No timing signal found on crawled pages."
   - reachability (0-20): strictly public contact, booking, founder/team visibility on site (never claim email verification). If missing, set signalFound=false, score <= 4, reason="No public contact/team signal found."
4. FOUNDER-GRADE EMAIL WITH INLINE EVIDENCE LINKS:
   - Cold email: under 90 words, plain founder-to-founder tone, ZERO clichés ("I hope this finds you well", "came across your website", "game-changer", "revolutionize", "synergy", "quick question"), zero emoji, no filler sign-off.
   - CRITICAL: In emailBody, reference at least 1 extracted signal and wrap the exact short phrase referencing signal id N inside [[sig:N]]...[[/sig]] markers (e.g. "Noticed on your pricing page that [[sig:1]]custom enterprise tiers require a sales call[[/sig]]..."). Keep the text natural when markers are stripped.
   - LinkedIn DM: 1-2 conversational sentences, under 40 words, no pitch-slap.
   - Even if verdict is "skip", still fill disqualifyingSignal clearly and provide a short note/draft.
5. OUTPUT STRICTLY VALID JSON ONLY — no markdown fences, no commentary before or after the JSON object.`;

  const userPrompt = `Founder's offer:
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
  "verdictReason": "one sharp founder-readable sentence explaining worth your Tuesday vs skip",
  "disqualifyingSignal": "specific disqualifying signal if verdict is skip, otherwise empty string",
  "scoreBreakdown": {
    "segmentFit": { "score": 0-30, "max": 30, "signalFound": true/false, "reason": "evidence-backed reason" },
    "budgetSignal": { "score": 0-25, "max": 25, "signalFound": true/false, "reason": "evidence-backed reason or 'No budget signal found on crawled pages.'" },
    "timingSignal": { "score": 0-25, "max": 25, "signalFound": true/false, "reason": "evidence-backed reason or 'No timing signal found on crawled pages.'" },
    "reachability": { "score": 0-20, "max": 20, "signalFound": true/false, "reason": "public site contact/team signal or 'No public contact/team signal found.'" }
  },
  "signals": [
    { "id": 1, "source": "${input.availableSources[0] || "homepage"}", "quote": "exact short phrase pulled from crawled page (max 18 words)", "whyItMatters": "1 short line tying signal to offer" },
    { "id": 2, "source": "${input.availableSources[1] || input.availableSources[0] || "homepage"}", "quote": "second exact phrase pulled from site", "whyItMatters": "1 short line" },
    { "id": 3, "source": "${input.availableSources[2] || input.availableSources[0] || "homepage"}", "quote": "third exact phrase if available (omit if none)", "whyItMatters": "1 short line" }
  ],
  "emailSubject": "short natural subject (3-6 words, no hype)",
  "emailBody": "concise founder cold email (<90 words) with [[sig:1]]exact referencing phrase[[/sig]] inline",
  "linkedinDm": "conversational LinkedIn DM (<40 words)",
  "hookSummary": "1 short phrase describing the exact email hook used"
}`;

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

export interface ReangleRowInput {
  domain: string;
  companyName: string;
  offer: string;
  targetPersona?: string;
  angle: AngleId;
  signals: EvidenceSignal[];
  verdict: RowVerdict;
  crawledExcerpt: string;
}

export function buildReangleRowMessages(input: ReangleRowInput): ChatMessage[] {
  const angleObj = getAngleOption(input.angle);
  const signalsBlock = input.signals
    .map((s) => `[sig:${s.id} | ${s.source}] "${s.quote}" (${s.whyItMatters})`)
    .join("\n");

  const systemPrompt = `You rewrite a solo founder's cold email and LinkedIn DM for a specific outreach angle using ONLY the verified website signals provided.
Rules:
1. Keep the email under 85 words, plain founder-to-founder tone, ZERO clichés, zero emoji.
2. Wrap the exact phrase in emailBody referencing signal N with [[sig:N]]...[[/sig]] markers (use at least one signal id from the list).
3. Make the new angle unmistakably distinct from generic outreach — angle the hook, subject, and CTA sharply around "${angleObj.label}".
4. Output ONLY valid JSON with no markdown fences.`;

  const userPrompt = `Company: ${input.companyName} (${input.domain})
Offer: ${input.offer.trim()}
Target buyer: ${input.targetPersona?.trim() || "Founder / Owner / Head of Growth"}
New angle: ${angleObj.label} — ${angleObj.instruction}

Verified site signals:
${signalsBlock || "(Use site excerpt below)"}

Site excerpt:
${input.crawledExcerpt.slice(0, 1400)}

Return JSON only:
{
  "emailSubject": "3-6 words tailored to ${angleObj.label}",
  "emailBody": "under 85 words with [[sig:1]]referencing phrase[[/sig]] inline",
  "linkedinDm": "under 38 words tailored to ${angleObj.label}",
  "hookSummary": "8-14 word summary of the concrete hook under this angle"
}`;

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

export function buildVerdictMessages(params: {
  offer: string;
  angle: AngleId;
  rows: BatchRowResult[];
}): ChatMessage[] {
  const angleObj = getAngleOption(params.angle);
  const compactRows = params.rows.map((r) => ({
    domain: r.domain,
    companyName: r.companyName,
    status: r.status,
    verdict: r.verdict,
    icpScore: r.icpScore,
    verdictReason: r.verdictReason,
    disqualifyingSignal: r.disqualifyingSignal || r.crawlErrorReason || "",
    topSignal: r.signals[0]
      ? `[${r.signals[0].source}] ${r.signals[0].quote}`
      : "",
    subject: r.emailSubject,
    hookPreview: stripSignalMarkers(r.emailBody).slice(0, 120),
  }));

  const systemPrompt = `You are a blunt, high-taste advisor to a solo founder doing founder-led sales.
You just reviewed this week's batch of up to 10 accounts. Deliver an editorial verdict — NOT enterprise CRM jargon and NOT generic praise.
Rules:
1. "contactFirst": pick the top 3 highest-conviction accounts worth the founder's Tuesday, ranked #1 to #3, with one sharp evidence-backed sentence each. Never pick a "skip" or "blocked" account.
2. "skipList": list every account marked "skip" (or clearly disqualified/blocked) with the exact disqualifying signal named concisely (e.g. "National franchise — corporate IT stack, not owner-operated" or "Wrong segment — enterprise payments giant"). If fewer than 2 are marked skip, include the lowest-scoring weak fit if score < 60; otherwise list only genuine skips/blocks.
3. "patternAcrossBatch": ONE crisp editorial insight sentence (max 28 words) naming what these accounts share, where the offer lands hardest, and what angle the site evidence actually supports.
4. "recommendedAngleNote": ONE short sentence evaluating how well the current angle ("${angleObj.label}") fits the evidence found across this batch.
5. Output strictly valid JSON only.`;

  const userPrompt = `Founder's offer: ${params.offer.trim()}
Active angle: ${angleObj.label}

Batch results (${compactRows.length} accounts):
${JSON.stringify(compactRows, null, 2)}

Return JSON only:
{
  "patternAcrossBatch": "one sharp insight sentence across the batch",
  "recommendedAngleNote": "one sentence on how well this angle fits the live evidence",
  "contactFirst": [
    { "domain": "string", "companyName": "string", "icpScore": 85, "reason": "one crisp founder sentence citing real evidence" }
  ],
  "skipList": [
    { "domain": "string", "companyName": "string", "disqualifyingSignal": "named disqualifying signal" }
  ]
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

export function extractJsonObject(raw: string): string {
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
    "public contact/team signal",
  );

  // Score is strictly computed as the exact sum of the 4 visible components — never a black box.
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
        : total >= 48
          ? "consider"
          : "skip";

  if (total < 45 && verdict === "contact") {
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
    hookSummary:
      typeof data.hookSummary === "string" ? data.hookSummary.trim() : undefined,
  };
}

export function buildFallbackVerdict(
  rows: BatchRowResult[],
  angle: AngleId,
): BatchVerdict {
  const completed = rows
    .filter((r) => r.status === "done")
    .sort((a, b) => b.icpScore - a.icpScore);

  const contactFirst = completed
    .filter((r) => r.verdict !== "skip")
    .slice(0, 3)
    .map((r) => ({
      domain: r.domain,
      companyName: r.companyName,
      icpScore: r.icpScore,
      reason: r.verdictReason || `Scored ${r.icpScore}/100 with live site evidence.`,
    }));

  const skipList = rows
    .filter((r) => r.verdict === "skip" || r.status === "blocked")
    .map((r) => ({
      domain: r.domain,
      companyName: r.companyName,
      disqualifyingSignal:
        r.disqualifyingSignal ||
        r.crawlErrorReason ||
        r.verdictReason ||
        `Low fit (${r.icpScore}/100)`,
    }));

  const angleObj = getAngleOption(angle);
  return {
    angle,
    patternAcrossBatch:
      contactFirst.length > 0
        ? `Only ${contactFirst.length} of ${rows.length} accounts clear the bar for personalized founder outreach; skip the rest to protect your week.`
        : `Most accounts in this batch lacked verifiable fit signals for this offer.`,
    recommendedAngleNote: `Drafted with the ${angleObj.label} angle anchored in live crawled pages.`,
    contactFirst,
    skipList,
    elapsedMs: 0,
    tokens: 0,
    source: "fallback",
  };
}
