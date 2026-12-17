import type {
  AngleId,
  AngleRunSnapshot,
  BatchRowResult,
  BatchVerdict,
} from "./types";

/**
 * Local-only demo workspace store for Salvo's 1-click Demo Founder Profiles.
 *
 * SSR-safe, zero database: everything lives in this browser's localStorage.
 * Saved Weekly Batches are strictly real runs executed in this browser —
 * never seeded, never mocked — and capped at the last MAX_SAVED_BATCHES runs.
 */

export type DemoProfileId = "services" | "saas";

export interface DemoProfile {
  id: DemoProfileId;
  name: string;
  email: string;
  initials: string;
  role: string;
  focus: string;
  presetId: "founder-services" | "founder-saas";
  presetTag: string;
  /** Human-readable list of what selecting this profile pre-loads. */
  preloads: string[];
  defaultOffer: string;
  defaultTargetPersona: string;
}

export const DEMO_PROFILES: DemoProfile[] = [
  {
    id: "services",
    name: "Irham",
    email: "irham@demo.salvo",
    initials: "IR",
    role: "Solo Services Founder",
    focus: "Selling HVAC & Plumbing website + missed-call automation",
    presetId: "founder-services",
    presetTag: "Preset 1 · Services Founder",
    preloads: [
      "Preset 1 · 10 HVAC & plumbing sites (2 natural skips)",
      "Offer pre-filled · buyer: Owner / General Manager",
      "Weekly Plan, Day-3/Day-7 drafts & CSV export ready",
    ],
    defaultOffer:
      "I rebuild local HVAC & plumbing websites with instant online booking, SMS missed-call text-back, and automated estimate follow-ups so owner-operators stop losing $8k+ install jobs to slow callbacks.",
    defaultTargetPersona: "Owner / General Manager",
  },
  {
    id: "saas",
    name: "Alex",
    email: "alex@demo.salvo",
    initials: "AL",
    role: "Solo SaaS Founder",
    focus: "Selling dev-tool docs-to-pipeline intelligence",
    presetId: "founder-saas",
    presetTag: "Preset 2 · SaaS Founder",
    preloads: [
      "Preset 2 · 10 dev-tool sites (2 natural skips)",
      "Offer pre-filled · buyer: Founder or Head of Growth",
      "Weekly Plan, Day-3/Day-7 drafts & CSV export ready",
    ],
    defaultOffer:
      "We help lean dev-tool teams turn high-intent docs and pricing traffic into qualified founder-led demos with sub-5-second account research and technical outreach — no SDR headcount.",
    defaultTargetPersona: "Founder or Head of Growth",
  },
];

export const DEFAULT_DEMO_PROFILE_ID: DemoProfileId = "services";

export function getDemoProfile(profileId: DemoProfileId): DemoProfile {
  return DEMO_PROFILES.find((p) => p.id === profileId) ?? DEMO_PROFILES[0];
}

export function profileIdForPreset(presetId: string | null | undefined): DemoProfileId | null {
  if (presetId === "founder-services") return "services";
  if (presetId === "founder-saas") return "saas";
  return null;
}

export function isDemoProfileId(value: unknown): value is DemoProfileId {
  return value === "services" || value === "saas";
}

/**
 * Only allow post-login redirects into the in-app workspace ("/app" plus an
 * optional query string). Anything else — external URLs, protocol-relative
 * paths, other routes — falls back to "/app".
 */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next) return "/app";
  const trimmed = next.trim();
  if (!trimmed.startsWith("/app")) return "/app";
  if (trimmed.startsWith("//") || trimmed.includes("\\") || trimmed.includes("://")) {
    return "/app";
  }
  if (trimmed.length > 4 && trimmed[4] !== "/" && trimmed[4] !== "?") return "/app";
  return trimmed;
}

export interface ProfileDefaults {
  offer: string;
  targetPersona: string;
}

export interface SavedWeeklyBatch {
  id: string;
  savedAt: string;
  profileId: DemoProfileId;
  presetId: string | null;
  presetTag: string | null;
  offer: string;
  targetPersona: string;
  angle: AngleId;
  domainsInput: string;
  elapsedMs: number;
  totalTokens: number;
  aggregateTokensPerSec: number;
  model: string | null;
  rows: BatchRowResult[];
  verdict: BatchVerdict | null;
  angleSnapshots: Partial<Record<AngleId, AngleRunSnapshot>>;
}

export interface DemoWorkspaceStore {
  version: 1;
  activeProfileId: DemoProfileId;
  profileDefaults: Record<DemoProfileId, ProfileDefaults>;
  savedBatches: SavedWeeklyBatch[];
}

export const DEMO_WORKSPACE_STORAGE_KEY = "salvo_demo_workspace_v1";
export const MAX_SAVED_BATCHES = 8;

function defaultProfileDefaults(): Record<DemoProfileId, ProfileDefaults> {
  return {
    services: {
      offer: getDemoProfile("services").defaultOffer,
      targetPersona: getDemoProfile("services").defaultTargetPersona,
    },
    saas: {
      offer: getDemoProfile("saas").defaultOffer,
      targetPersona: getDemoProfile("saas").defaultTargetPersona,
    },
  };
}

export function createDefaultDemoWorkspace(): DemoWorkspaceStore {
  return {
    version: 1,
    activeProfileId: DEFAULT_DEMO_PROFILE_ID,
    profileDefaults: defaultProfileDefaults(),
    savedBatches: [],
  };
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeDefaults(
  raw: unknown,
  profileId: DemoProfileId,
): ProfileDefaults {
  const fallback = defaultProfileDefaults()[profileId];
  if (!isRecord(raw)) return fallback;
  const offer = typeof raw.offer === "string" && raw.offer.trim() ? raw.offer : fallback.offer;
  const targetPersona =
    typeof raw.targetPersona === "string" && raw.targetPersona.trim()
      ? raw.targetPersona
      : fallback.targetPersona;
  return { offer, targetPersona };
}

function sanitizeBatch(raw: unknown): SavedWeeklyBatch | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id) return null;
  if (typeof raw.savedAt !== "string" || !raw.savedAt) return null;
  if (!Array.isArray(raw.rows)) return null;

  const profileId: DemoProfileId = isDemoProfileId(raw.profileId)
    ? raw.profileId
    : DEFAULT_DEMO_PROFILE_ID;

  return {
    id: raw.id,
    savedAt: raw.savedAt,
    profileId,
    presetId: typeof raw.presetId === "string" ? raw.presetId : null,
    presetTag: typeof raw.presetTag === "string" ? raw.presetTag : null,
    offer: typeof raw.offer === "string" ? raw.offer : "",
    targetPersona: typeof raw.targetPersona === "string" ? raw.targetPersona : "",
    angle: (typeof raw.angle === "string" ? raw.angle : "default") as AngleId,
    domainsInput: typeof raw.domainsInput === "string" ? raw.domainsInput : "",
    elapsedMs: typeof raw.elapsedMs === "number" ? raw.elapsedMs : 0,
    totalTokens: typeof raw.totalTokens === "number" ? raw.totalTokens : 0,
    aggregateTokensPerSec:
      typeof raw.aggregateTokensPerSec === "number" ? raw.aggregateTokensPerSec : 0,
    model: typeof raw.model === "string" ? raw.model : null,
    rows: raw.rows as BatchRowResult[],
    verdict: isRecord(raw.verdict) ? (raw.verdict as unknown as BatchVerdict) : null,
    angleSnapshots: isRecord(raw.angleSnapshots)
      ? (raw.angleSnapshots as Partial<Record<AngleId, AngleRunSnapshot>>)
      : {},
  };
}

function sanitizeStore(raw: unknown): DemoWorkspaceStore {
  const base = createDefaultDemoWorkspace();
  if (!isRecord(raw)) return base;

  const activeProfileId = isDemoProfileId(raw.activeProfileId)
    ? raw.activeProfileId
    : base.activeProfileId;

  const rawDefaults = isRecord(raw.profileDefaults) ? raw.profileDefaults : {};
  const profileDefaults: Record<DemoProfileId, ProfileDefaults> = {
    services: sanitizeDefaults(rawDefaults.services, "services"),
    saas: sanitizeDefaults(rawDefaults.saas, "saas"),
  };

  const savedBatches = Array.isArray(raw.savedBatches)
    ? raw.savedBatches
        .map(sanitizeBatch)
        .filter((b): b is SavedWeeklyBatch => Boolean(b))
        .slice(0, MAX_SAVED_BATCHES)
    : [];

  return {
    version: 1,
    activeProfileId,
    profileDefaults,
    savedBatches,
  };
}

function writeStore(store: DemoWorkspaceStore): DemoWorkspaceStore {
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota / private-mode restrictions cleanly
    }
  }
  return store;
}

export function loadDemoWorkspace(): DemoWorkspaceStore {
  const storage = getStorage();
  if (!storage) return createDefaultDemoWorkspace();
  try {
    const raw = storage.getItem(DEMO_WORKSPACE_STORAGE_KEY);
    if (!raw) return createDefaultDemoWorkspace();
    return sanitizeStore(JSON.parse(raw) as unknown);
  } catch {
    return createDefaultDemoWorkspace();
  }
}

export function switchDemoProfile(profileId: DemoProfileId): DemoWorkspaceStore {
  const store = loadDemoWorkspace();
  const next: DemoWorkspaceStore = {
    ...store,
    activeProfileId: isDemoProfileId(profileId) ? profileId : DEFAULT_DEMO_PROFILE_ID,
  };
  return writeStore(next);
}

export function updateProfileDefaults(
  profileId: DemoProfileId,
  patch: Partial<ProfileDefaults>,
): DemoWorkspaceStore {
  const store = loadDemoWorkspace();
  const fallback = defaultProfileDefaults()[profileId];
  const current = store.profileDefaults[profileId] ?? fallback;
  const offer =
    typeof patch.offer === "string" && patch.offer.trim()
      ? patch.offer.trim()
      : current.offer;
  const targetPersona =
    typeof patch.targetPersona === "string" && patch.targetPersona.trim()
      ? patch.targetPersona.trim()
      : current.targetPersona;

  const next: DemoWorkspaceStore = {
    ...store,
    profileDefaults: {
      ...store.profileDefaults,
      [profileId]: { offer, targetPersona },
    },
  };
  return writeStore(next);
}

let batchSequence = 0;

export function saveBatchToHistory(
  batch: Omit<SavedWeeklyBatch, "id" | "savedAt"> & {
    id?: string;
    savedAt?: string;
  },
): DemoWorkspaceStore {
  const store = loadDemoWorkspace();
  const savedAt = batch.savedAt ?? new Date().toISOString();
  batchSequence += 1;
  const id =
    batch.id ??
    `wk-${Date.now().toString(36)}-${batchSequence.toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

  const entry: SavedWeeklyBatch = {
    ...batch,
    id,
    savedAt,
  };

  const next: DemoWorkspaceStore = {
    ...store,
    savedBatches: [entry, ...store.savedBatches].slice(0, MAX_SAVED_BATCHES),
  };
  return writeStore(next);
}

/**
 * Update a saved batch in place (e.g. after a whole-batch re-angle or a
 * single-row recovery) without duplicating it or changing its position.
 */
export function updateSavedBatch(batch: SavedWeeklyBatch): DemoWorkspaceStore {
  const store = loadDemoWorkspace();
  if (!store.savedBatches.some((b) => b.id === batch.id)) {
    return saveBatchToHistory(batch);
  }
  const next: DemoWorkspaceStore = {
    ...store,
    savedBatches: store.savedBatches.map((b) => (b.id === batch.id ? batch : b)),
  };
  return writeStore(next);
}

export function deleteSavedBatch(batchId: string): DemoWorkspaceStore {
  const store = loadDemoWorkspace();
  const next: DemoWorkspaceStore = {
    ...store,
    savedBatches: store.savedBatches.filter((b) => b.id !== batchId),
  };
  return writeStore(next);
}

export function resetDemoWorkspace(): DemoWorkspaceStore {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return createDefaultDemoWorkspace();
}
