import { getAngleOption } from "./prompts.ts";
import type { AngleId, FounderOutcomeStatus } from "./types";

export const ANGLE_MEMORY_STORAGE_KEY = "salvo_angle_memory_v1";
const STORAGE_KEY = ANGLE_MEMORY_STORAGE_KEY;

export interface OutcomeEntry {
  domain: string;
  companyName: string;
  angle: AngleId;
  status: Exclude<FounderOutcomeStatus, "none">;
  updatedAt: string;
}

export interface AngleMemoryStore {
  outcomes: Record<string, OutcomeEntry>; // keyed by domain.toLowerCase()
  runsCount: number;
}

export interface AngleMemorySummary {
  hasData: boolean;
  totalContacted: number;
  totalReplied: number;
  runsCount: number;
  recommendedAngle: AngleId | null;
  recommendedAngleLabel: string | null;
  bannerText: string | null;
  verdictMemoryNote: string | null;
  byAngle: Array<{
    angle: AngleId;
    label: string;
    contacted: number;
    replied: number;
  }>;
}

const EMPTY_STORE: AngleMemoryStore = {
  outcomes: {},
  runsCount: 0,
};

const VALID_ANGLES = new Set<AngleId>([
  "default",
  "cost",
  "speed",
  "trust",
  "missed-demand",
]);

function sanitizeOutcome(raw: unknown): OutcomeEntry | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const domain = typeof rec.domain === "string" ? rec.domain.trim().toLowerCase() : "";
  if (!domain) return null;
  if (
    rec.status !== "contacted" &&
    rec.status !== "replied" &&
    rec.status !== "meeting" &&
    rec.status !== "won" &&
    rec.status !== "lost"
  ) {
    return null;
  }
  const angle =
    typeof rec.angle === "string" && VALID_ANGLES.has(rec.angle as AngleId)
      ? (rec.angle as AngleId)
      : "default";
  return {
    domain,
    companyName:
      typeof rec.companyName === "string" && rec.companyName.trim()
        ? rec.companyName.trim()
        : domain,
    angle,
    status: rec.status,
    updatedAt:
      typeof rec.updatedAt === "string" && rec.updatedAt
        ? rec.updatedAt
        : new Date(0).toISOString(),
  };
}

export function loadAngleMemory(): AngleMemoryStore {
  if (typeof window === "undefined") return EMPTY_STORE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STORE;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return EMPTY_STORE;
    }
    const record = parsed as Record<string, unknown>;
    const outcomes: Record<string, OutcomeEntry> = {};
    if (
      record.outcomes &&
      typeof record.outcomes === "object" &&
      !Array.isArray(record.outcomes)
    ) {
      for (const entry of Object.values(record.outcomes as Record<string, unknown>)) {
        const clean = sanitizeOutcome(entry);
        if (clean) outcomes[clean.domain] = clean;
      }
    }
    const runsCount =
      typeof record.runsCount === "number" &&
      Number.isFinite(record.runsCount) &&
      record.runsCount > 0
        ? Math.floor(record.runsCount)
        : 0;
    return { outcomes, runsCount };
  } catch {
    return EMPTY_STORE;
  }
}

export function saveAngleMemory(store: AngleMemoryStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private-mode restrictions cleanly
  }
}

export function clearAngleMemory(): AngleMemoryStore {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return { ...EMPTY_STORE, outcomes: {} };
}

export function setDomainOutcome(
  store: AngleMemoryStore,
  params: {
    domain: string;
    companyName: string;
    angle: AngleId;
    status: FounderOutcomeStatus;
  },
): AngleMemoryStore {
  const key = params.domain.toLowerCase();
  const nextOutcomes = { ...store.outcomes };

  if (params.status === "none") {
    delete nextOutcomes[key];
  } else {
    nextOutcomes[key] = {
      domain: key,
      companyName: params.companyName,
      angle: params.angle,
      status: params.status,
      updatedAt: new Date().toISOString(),
    };
  }

  const next: AngleMemoryStore = {
    ...store,
    outcomes: nextOutcomes,
  };
  saveAngleMemory(next);
  return next;
}

export function incrementBatchRunCount(store: AngleMemoryStore): AngleMemoryStore {
  const next: AngleMemoryStore = {
    ...store,
    runsCount: store.runsCount + 1,
  };
  saveAngleMemory(next);
  return next;
}

export function summarizeAngleMemory(store: AngleMemoryStore): AngleMemorySummary {
  const entries = Object.values(store.outcomes);
  if (entries.length === 0) {
    return {
      hasData: false,
      totalContacted: 0,
      totalReplied: 0,
      runsCount: store.runsCount,
      recommendedAngle: null,
      recommendedAngleLabel: null,
      bannerText: null,
      verdictMemoryNote: null,
      byAngle: [],
    };
  }

  const map = new Map<AngleId, { contacted: number; replied: number }>();
  let totalContacted = 0;
  let totalReplied = 0;

  for (const entry of entries) {
    const bucket = map.get(entry.angle) ?? { contacted: 0, replied: 0 };
    // A replied account was also contacted
    bucket.contacted += 1;
    totalContacted += 1;
    if (entry.status === "replied" || entry.status === "meeting" || entry.status === "won") {
      bucket.replied += 1;
      totalReplied += 1;
    }
    map.set(entry.angle, bucket);
  }

  const byAngle = Array.from(map.entries())
    .map(([angle, stats]) => ({
      angle,
      label: getAngleOption(angle).label,
      contacted: stats.contacted,
      replied: stats.replied,
    }))
    .sort((a, b) => {
      if (b.replied !== a.replied) return b.replied - a.replied;
      return b.contacted - a.contacted;
    });

  const top = byAngle[0] ?? null;
  let recommendedAngle: AngleId | null = null;
  let recommendedAngleLabel: string | null = null;
  let bannerText: string | null = null;
  let verdictMemoryNote: string | null = null;

  if (top && top.replied > 0) {
    recommendedAngle = top.angle;
    recommendedAngleLabel = top.label;
    bannerText = `Local memory: ${top.label} produced ${top.replied} marked ${
      top.replied === 1 ? "reply" : "replies"
    } (${top.contacted} contacted) in your past marks — leading with it here.`;
    verdictMemoryNote = `Founder's local browser log shows ${top.replied} reply(s) from the ${top.label} angle across ${top.contacted} marked contacts.`;
  } else if (top) {
    bannerText = `Local memory: ${totalContacted} ${
      totalContacted === 1 ? "account" : "accounts"
    } marked contacted (most under ${top.label}). Mark replies as they land so Salvo learns what works.`;
  }

  return {
    hasData: true,
    totalContacted,
    totalReplied,
    runsCount: store.runsCount,
    recommendedAngle,
    recommendedAngleLabel,
    bannerText,
    verdictMemoryNote,
    byAngle,
  };
}
