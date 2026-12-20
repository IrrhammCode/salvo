export type CrawlSourceType =
  | "homepage"
  | "pricing"
  | "careers"
  | "blog"
  | "services"
  | "about"
  | "manual";

export type AngleId = "default" | "cost" | "speed" | "trust" | "missed-demand";

export interface AngleOption {
  id: AngleId;
  label: string;
  shortDesc: string;
  instruction: string;
}

export const ANGLE_OPTIONS: AngleOption[] = [
  {
    id: "default",
    label: "Evidence-Led",
    shortDesc: "Lead with the sharpest live signal found on their site",
    instruction:
      "Lead with the single most concrete operational or commercial signal found on their live website. Frame the offer naturally around that exact observation.",
  },
  {
    id: "cost",
    label: "Cost & Margin",
    shortDesc: "Focus on wasted spend, headcount leverage, or margin",
    instruction:
      "Frame the outreach strictly around eliminating wasted spend, manual labor hours, or agency/tool bloat — anchored in a real detail from their site.",
  },
  {
    id: "speed",
    label: "Speed & Capacity",
    shortDesc: "Focus on faster turnaround, pipeline velocity, or response speed",
    instruction:
      "Frame the outreach around speed-to-lead, faster execution, or handling more demand without adding headcount — anchored in a real detail from their site.",
  },
  {
    id: "trust",
    label: "Trust & Compliance",
    shortDesc: "Focus on buyer credibility, reliability, or risk gaps",
    instruction:
      "Frame the outreach around buyer trust, reliability, compliance readiness, or closing a visible credibility gap on their site — respectfully and specifically.",
  },
  {
    id: "missed-demand",
    label: "Missed Demand",
    shortDesc: "Focus on revenue leaking from existing traffic or inquiries",
    instruction:
      "Frame the outreach around capturing high-intent demand they are already attracting on their site but leaking today — anchored directly in what their site shows.",
  },
];

export interface CrawledPage {
  url: string;
  source: CrawlSourceType;
  title: string;
  excerpt: string;
  charCount: number;
}

export interface CrawlResult {
  domain: string;
  normalizedUrl: string;
  status: "ok" | "blocked" | "error";
  httpStatus?: number;
  errorReason?: string;
  companyNameGuess: string;
  pages: CrawledPage[];
  combinedText: string;
  crawlMs: number;
}

export interface EvidenceSignal {
  id: number;
  source: CrawlSourceType;
  quote: string;
  whyItMatters: string;
}

export interface ScoreComponent {
  score: number;
  max: number;
  signalFound: boolean;
  reason: string;
}

export interface ExplainableScore {
  total: number;
  segmentFit: ScoreComponent;
  budgetSignal: ScoreComponent;
  timingSignal: ScoreComponent;
  reachability: ScoreComponent;
}

export type RowVerdict = "contact" | "consider" | "skip";

export type RowRunStatus =
  | "queued"
  | "crawling"
  | "streaming"
  | "done"
  | "blocked"
  | "error";

export type WeeklySlot = "today" | "thursday" | "skip";

export type FounderOutcomeStatus =
  | "none"
  | "contacted"
  | "replied"
  | "meeting"
  | "won"
  | "lost";

export interface BatchRowResult {
  id: string;
  domain: string;
  companyName: string;
  status: RowRunStatus;
  verdict: RowVerdict;
  verdictReason: string;
  disqualifyingSignal?: string;
  icpScore: number;
  scoreBreakdown?: ExplainableScore;
  signals: EvidenceSignal[];
  emailSubject: string;
  /** Optional second subject variant for A/B testing (same rules as emailSubject). */
  emailSubjectAlt?: string;
  emailBody: string;
  followupDay3: string;
  followupDay7: string;
  linkedinDm: string;
  hookSummary?: string;
  angle: AngleId;
  crawledPages: CrawledPage[];
  crawledContextText?: string;
  crawlStatus: "pending" | "ok" | "blocked" | "error" | "manual";
  crawlErrorReason?: string;
  crawlMs: number;
  inferenceMs: number;
  ttftMs: number;
  completionTokens: number;
  tokensPerSec: number;
  rawStreamPreview?: string;
  errorMessage?: string;
}

export interface VerdictTopPick {
  domain: string;
  companyName: string;
  icpScore: number;
  reason: string;
}

export interface VerdictSkipPick {
  domain: string;
  companyName: string;
  disqualifyingSignal: string;
}

export interface BatchVerdict {
  angle: AngleId;
  patternAcrossBatch: string;
  recommendedAngleNote: string;
  contactFirst: VerdictTopPick[];
  skipList: VerdictSkipPick[];
  elapsedMs: number;
  tokens: number;
  source: "fireworks" | "fallback";
}

export interface AngleRunSnapshot {
  angle: AngleId;
  label: string;
  elapsedMs: number;
  tokens: number;
  tokensPerSec: number;
  groundedRowsCount: number;
  totalRowsCount: number;
  avgSpecificity: number;
  strongestDomain: string;
  strongestCompany: string;
  strongestHook: string;
  whyAngleWorks: string;
  rowDrafts: Record<
    string,
    {
      emailSubject: string;
      emailBody: string;
      followupDay3: string;
      followupDay7: string;
      linkedinDm: string;
      hookSummary?: string;
      inferenceMs: number;
      tokensPerSec: number;
      completionTokens: number;
    }
  >;
}

export interface BatchTelemetry {
  running: boolean;
  startedAt: number | null;
  elapsedMs: number;
  totalTokens: number;
  aggregateTokensPerSec: number;
  completedRows: number;
  blockedRows: number;
  totalRows: number;
  model: string | null;
  usedFallback: boolean;
}

export interface PresetBatch {
  id: string;
  name: string;
  situation: string;
  tag: string;
  summary: string;
  offer: string;
  targetPersona: string;
  domains: string[];
}
