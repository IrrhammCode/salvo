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
    label: "Cost & Efficiency",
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
    label: "Trust & Risk",
    shortDesc: "Focus on credibility gaps, reliability, or missed conversion trust",
    instruction:
      "Frame the outreach around buyer trust, avoiding dropped leads/churn, or closing a visible credibility gap on their site — respectfully and specifically.",
  },
  {
    id: "missed-demand",
    label: "Missed Demand",
    shortDesc: "Focus on revenue leaking from existing traffic or prospects",
    instruction:
      "Frame the outreach around capturing high-intent demand they are already attracting but leaking today — anchored directly in what their site shows.",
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
  emailBody: string;
  linkedinDm: string;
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
  tag: string;
  summary: string;
  offer: string;
  targetPersona: string;
  domains: string[];
}
