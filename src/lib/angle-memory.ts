import { getAngleOption } from "./prompts";
import type { AngleId, FounderOutcomeStatus } from "./types";

const STORAGE_KEY = "salvo_angle_memory_v1";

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

export function loadAngleMemory(): AngleMemoryStore {
  if (typeof window === "undefined") return EMPTY_STORE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STORE;
    const parsed = JSON.parse(raw) as Partial<AngleMemoryStore>;
    return {
      outcomes:
        parsed.outcomes && typeof parsed.outcomes === "object"
          ? parsed.outcomes
          : {},
      runsCount: typeof parsed.runsCount === "number" ? parsed.runsCount : 0,
    };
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
    if (entry.status === "replied") {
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
