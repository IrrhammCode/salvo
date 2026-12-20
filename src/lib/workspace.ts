import type {
  AngleId,
  AngleRunSnapshot,
  BatchRowResult,
  BatchVerdict,
} from "./types";

/**
 * Local-only workspace store. Everything lives in this browser's localStorage:
 * saved weekly batches (strictly real runs, capped at MAX_SAVED_BATCHES),
 * workspace defaults (offer + target buyer), and legacy migration support.
 * (Storage keys keep the historical "salvo_demo_workspace_v1" name so existing
 * local data migrates automatically.)
 */

export interface WorkspaceDefaults {
  offer: string;
  targetPersona: string;
}

export interface SavedWeeklyBatch {
  id: string;
  savedAt: string;
  profileId: string;
  presetId: string | null;
  presetTag: string | null;
  offer: string;
  targetPersona: string;
  angle: AngleId;
  domainsInput: string;
  customTone?: string;
  elapsedMs: number;
  totalTokens: number;
  aggregateTokensPerSec: number;
  model: string | null;
  rows: BatchRowResult[];
  verdict: BatchVerdict | null;
  angleSnapshots: Partial<Record<AngleId, AngleRunSnapshot>>;
}

export interface Cadence {
  day3: number;
  day7: number;
  breakup: number;
}

export const DEFAULT_CADENCE: Cadence = { day3: 3, day7: 7, breakup: 14 };

export interface WorkspaceStore {
  version: 2;
  /** User-created workspace name (shown on the canvas Workspace node). */
  name: string;
  /** Follow-up cadence in days (Day 3 / Day 7 / break-up). */
  cadence: Cadence;
  /** CAN-SPAM-ready footer settings appended to copied/exported drafts. */
  compliance: {
    senderName: string;
    companyAddress: string;
    optOutLine: string;
    appendToDrafts: boolean;
    /** Optional booking link appended to copied/exported drafts (e.g. Cal.com). */
    bookingUrl?: string;
    /** Optional unsubscribe URL appended to copied/exported drafts. */
    unsubscribeUrl?: string;
  };
  defaults: WorkspaceDefaults;
  savedBatches: SavedWeeklyBatch[];
}

export const DEMO_WORKSPACE_STORAGE_KEY = "salvo_demo_workspace_v1";
export const MAX_SAVED_BATCHES = 8;

export function createDefaultWorkspace(): WorkspaceStore {
  return {
    version: 2,
    name: "",
    cadence: { ...DEFAULT_CADENCE },
    compliance: {
      senderName: "",
      companyAddress: "",
      optOutLine:
        "If you'd rather not hear from me again, reply \"stop\" and I won't follow up.",
      appendToDrafts: false,
      bookingUrl: "",
      unsubscribeUrl: "",
    },
    defaults: { offer: "", targetPersona: "" },
    savedBatches: [],
  };
}

/** Create or rename the local workspace. */
export function updateWorkspaceName(nameInput: string): WorkspaceStore {
  const store = loadWorkspace();
  const name = nameInput.trim().slice(0, 60);
  const next: WorkspaceStore = { ...store, name };
  return writeStore(next);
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

function sanitizeDefaults(raw: unknown): WorkspaceDefaults {
  if (!isRecord(raw)) return { offer: "", targetPersona: "" };
  return {
    offer: typeof raw.offer === "string" ? raw.offer : "",
    targetPersona: typeof raw.targetPersona === "string" ? raw.targetPersona : "",
  };
}

const VALID_ROW_STATUSES = new Set([
  "queued",
  "crawling",
  "streaming",
  "done",
  "blocked",
  "error",
]);
const VALID_VERDICTS = new Set(["contact", "consider", "skip"]);
const VALID_ANGLES = new Set(["default", "cost", "speed", "trust", "missed-demand"]);
const VALID_SOURCES = new Set([
  "homepage",
  "pricing",
  "careers",
  "blog",
  "services",
  "about",
  "manual",
]);

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** Coerce a persisted row into a safe BatchRowResult so corrupt storage never crashes the UI. */
function sanitizeRow(raw: unknown, index: number): BatchRowResult | null {
  if (!isRecord(raw)) return null;
  const domain = asString(raw.domain).trim();
  if (!domain) return null;
  const id = asString(raw.id).trim() || `row-${index}-${domain}`;
  const signals = Array.isArray(raw.signals)
    ? raw.signals
        .map((sig, sigIndex) => {
          if (!isRecord(sig)) return null;
          return {
            id: asNumber(sig.id, sigIndex + 1),
            source: VALID_SOURCES.has(asString(sig.source))
              ? (asString(sig.source) as BatchRowResult["signals"][number]["source"])
              : "homepage",
            quote: asString(sig.quote),
            whyItMatters: asString(sig.whyItMatters),
          };
        })
        .filter((s): s is BatchRowResult["signals"][number] => Boolean(s))
    : [];
  const crawledPages = Array.isArray(raw.crawledPages)
    ? raw.crawledPages
        .map((page) => {
          if (!isRecord(page)) return null;
          const url = asString(page.url);
          if (!url) return null;
          return {
            url,
            source: VALID_SOURCES.has(asString(page.source))
              ? (asString(page.source) as BatchRowResult["crawledPages"][number]["source"])
              : "homepage",
            title: asString(page.title),
            excerpt: asString(page.excerpt),
            charCount: asNumber(page.charCount, asString(page.excerpt).length),
          };
        })
        .filter((p): p is BatchRowResult["crawledPages"][number] => Boolean(p))
    : [];
  const status = VALID_ROW_STATUSES.has(asString(raw.status))
    ? (asString(raw.status) as BatchRowResult["status"])
    : "error";
  const verdict = VALID_VERDICTS.has(asString(raw.verdict))
    ? (asString(raw.verdict) as BatchRowResult["verdict"])
    : "consider";
  const angle = VALID_ANGLES.has(asString(raw.angle))
    ? (asString(raw.angle) as BatchRowResult["angle"])
    : "default";
  const crawlStatus =
    raw.crawlStatus === "ok" ||
    raw.crawlStatus === "blocked" ||
    raw.crawlStatus === "error" ||
    raw.crawlStatus === "manual" ||
    raw.crawlStatus === "pending"
      ? (raw.crawlStatus as BatchRowResult["crawlStatus"])
      : status === "done"
        ? "ok"
        : status === "blocked"
          ? "blocked"
          : "pending";

  return {
    id,
    domain,
    companyName: asString(raw.companyName, domain),
    status,
    verdict,
    verdictReason: asString(raw.verdictReason),
    ...(typeof raw.disqualifyingSignal === "string"
      ? { disqualifyingSignal: raw.disqualifyingSignal }
      : {}),
    icpScore: Math.max(0, Math.min(100, asNumber(raw.icpScore))),
    ...(isRecord(raw.scoreBreakdown)
      ? { scoreBreakdown: raw.scoreBreakdown as unknown as BatchRowResult["scoreBreakdown"] }
      : {}),
    signals,
    emailSubject: asString(raw.emailSubject),
    ...(typeof raw.emailSubjectAlt === "string" && raw.emailSubjectAlt.trim()
      ? { emailSubjectAlt: raw.emailSubjectAlt.trim() }
      : {}),
    emailBody: asString(raw.emailBody),
    followupDay3: asString(raw.followupDay3),
    followupDay7: asString(raw.followupDay7),
    linkedinDm: asString(raw.linkedinDm),
    ...(typeof raw.hookSummary === "string" ? { hookSummary: raw.hookSummary } : {}),
    angle,
    crawledPages,
    ...(typeof raw.crawledContextText === "string"
      ? { crawledContextText: raw.crawledContextText }
      : {}),
    crawlStatus,
    ...(typeof raw.crawlErrorReason === "string"
      ? { crawlErrorReason: raw.crawlErrorReason }
      : {}),
    crawlMs: asNumber(raw.crawlMs),
    inferenceMs: asNumber(raw.inferenceMs),
    ttftMs: asNumber(raw.ttftMs),
    completionTokens: asNumber(raw.completionTokens),
    tokensPerSec: asNumber(raw.tokensPerSec),
    ...(typeof raw.errorMessage === "string" ? { errorMessage: raw.errorMessage } : {}),
  };
}

function sanitizeVerdict(raw: unknown): BatchVerdict | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.contactFirst) || !Array.isArray(raw.skipList)) return null;
  const contactFirst = raw.contactFirst
    .filter((p): p is Record<string, unknown> => isRecord(p))
    .map((p) => ({
      domain: asString(p.domain),
      companyName: asString(p.companyName, asString(p.domain)),
      icpScore: asNumber(p.icpScore),
      reason: asString(p.reason),
    }))
    .filter((p) => Boolean(p.domain));
  const skipList = raw.skipList
    .filter((p): p is Record<string, unknown> => isRecord(p))
    .map((p) => ({
      domain: asString(p.domain),
      companyName: asString(p.companyName, asString(p.domain)),
      disqualifyingSignal: asString(p.disqualifyingSignal),
    }))
    .filter((p) => Boolean(p.domain));
  return {
    angle: VALID_ANGLES.has(asString(raw.angle))
      ? (asString(raw.angle) as BatchVerdict["angle"])
      : "default",
    patternAcrossBatch: asString(raw.patternAcrossBatch),
    recommendedAngleNote: asString(raw.recommendedAngleNote),
    contactFirst,
    skipList,
    elapsedMs: asNumber(raw.elapsedMs),
    tokens: asNumber(raw.tokens),
    source: raw.source === "fireworks" ? "fireworks" : "fallback",
  };
}

function sanitizeAngleSnapshots(
  raw: unknown,
): Partial<Record<AngleId, AngleRunSnapshot>> {
  if (!isRecord(raw)) return {};
  const result: Partial<Record<AngleId, AngleRunSnapshot>> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!VALID_ANGLES.has(key) || !isRecord(value) || !isRecord(value.rowDrafts)) {
      continue;
    }
    const rowDrafts: AngleRunSnapshot["rowDrafts"] = {};
    for (const [rowId, draft] of Object.entries(value.rowDrafts)) {
      if (!isRecord(draft)) continue;
      rowDrafts[rowId] = {
        emailSubject: asString(draft.emailSubject),
        ...(typeof draft.emailSubjectAlt === "string" && draft.emailSubjectAlt.trim()
          ? { emailSubjectAlt: draft.emailSubjectAlt.trim() }
          : {}),
        emailBody: asString(draft.emailBody),
        followupDay3: asString(draft.followupDay3),
        followupDay7: asString(draft.followupDay7),
        linkedinDm: asString(draft.linkedinDm),
        hookSummary: asString(draft.hookSummary),
        inferenceMs: asNumber(draft.inferenceMs),
        completionTokens: asNumber(draft.completionTokens),
        tokensPerSec: asNumber(draft.tokensPerSec),
      };
    }
    result[key as AngleId] = {
      angle: key as AngleId,
      label: asString(value.label, key),
      elapsedMs: asNumber(value.elapsedMs),
      tokens: asNumber(value.tokens),
      tokensPerSec: asNumber(value.tokensPerSec),
      groundedRowsCount: asNumber(value.groundedRowsCount),
      totalRowsCount: asNumber(value.totalRowsCount),
      avgSpecificity: asNumber(value.avgSpecificity),
      strongestDomain: asString(value.strongestDomain),
      strongestCompany: asString(value.strongestCompany),
      strongestHook: asString(value.strongestHook),
      whyAngleWorks: asString(value.whyAngleWorks),
      rowDrafts,
    };
  }
  return result;
}

function sanitizeBatch(raw: unknown): SavedWeeklyBatch | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id) return null;
  if (typeof raw.savedAt !== "string" || !raw.savedAt) return null;
  if (!Array.isArray(raw.rows)) return null;

  const profileId = typeof raw.profileId === "string" && raw.profileId ? raw.profileId : "local";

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
    customTone: typeof raw.customTone === "string" ? raw.customTone : undefined,
    elapsedMs: typeof raw.elapsedMs === "number" ? raw.elapsedMs : 0,
    totalTokens: typeof raw.totalTokens === "number" ? raw.totalTokens : 0,
    aggregateTokensPerSec:
      typeof raw.aggregateTokensPerSec === "number" ? raw.aggregateTokensPerSec : 0,
    model: typeof raw.model === "string" ? raw.model : null,
    rows: raw.rows
      .map((row, index) => sanitizeRow(row, index))
      .filter((row): row is BatchRowResult => Boolean(row)),
    verdict: sanitizeVerdict(raw.verdict),
    angleSnapshots: sanitizeAngleSnapshots(raw.angleSnapshots),
  };
}

function sanitizeStore(raw: unknown): WorkspaceStore {
  const base = createDefaultWorkspace();
  if (!isRecord(raw)) return base;

  // Accept both the new single-workspace shape and the legacy demo-profile shape.
  let defaults: WorkspaceDefaults = base.defaults;
  if (isRecord(raw.defaults)) {
    defaults = sanitizeDefaults(raw.defaults);
  } else if (isRecord(raw.profileDefaults) && isRecord(raw.profileDefaults.services)) {
    defaults = sanitizeDefaults(raw.profileDefaults.services);
  }

  const savedBatches = Array.isArray(raw.savedBatches)
    ? raw.savedBatches
        .map(sanitizeBatch)
        .filter((b): b is SavedWeeklyBatch => Boolean(b))
        .slice(0, MAX_SAVED_BATCHES)
    : [];

  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 60) : "";
  const rawCadence = isRecord(raw.cadence) ? raw.cadence : {};
  const clampDays = (v: unknown, fallback: number, min: number, max: number) => {
    const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback;
    return Math.min(max, Math.max(min, n));
  };
  const cadence: Cadence = {
    day3: clampDays(rawCadence.day3, DEFAULT_CADENCE.day3, 1, 30),
    day7: clampDays(rawCadence.day7, DEFAULT_CADENCE.day7, 2, 60),
    breakup: clampDays(rawCadence.breakup, DEFAULT_CADENCE.breakup, 3, 90),
  };
  const rawCompliance = isRecord(raw.compliance) ? raw.compliance : {};
  const compliance = {
    senderName: typeof rawCompliance.senderName === "string" ? rawCompliance.senderName.trim().slice(0, 80) : "",
    companyAddress:
      typeof rawCompliance.companyAddress === "string" ? rawCompliance.companyAddress.trim().slice(0, 200) : "",
    optOutLine:
      typeof rawCompliance.optOutLine === "string" && rawCompliance.optOutLine.trim()
        ? rawCompliance.optOutLine.trim().slice(0, 240)
        : "If you'd rather not hear from me again, reply \"stop\" and I won't follow up.",
    appendToDrafts: Boolean(rawCompliance.appendToDrafts),
    bookingUrl:
      typeof rawCompliance.bookingUrl === "string"
        ? sanitizeOptionalUrl(rawCompliance.bookingUrl)
        : "",
    unsubscribeUrl:
      typeof rawCompliance.unsubscribeUrl === "string"
        ? sanitizeOptionalUrl(rawCompliance.unsubscribeUrl)
        : "",
  };
  return { version: 2, name, cadence, compliance, defaults, savedBatches };
}

function writeStore(store: WorkspaceStore): WorkspaceStore {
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

export function loadWorkspace(): WorkspaceStore {
  const storage = getStorage();
  if (!storage) return createDefaultWorkspace();
  try {
    const raw = storage.getItem(DEMO_WORKSPACE_STORAGE_KEY);
    if (!raw) return createDefaultWorkspace();
    return sanitizeStore(JSON.parse(raw) as unknown);
  } catch {
    return createDefaultWorkspace();
  }
}

export function updateWorkspaceDefaults(
  patch: Partial<WorkspaceDefaults>,
): WorkspaceStore {
  const store = loadWorkspace();
  const next: WorkspaceStore = {
    ...store,
    defaults: {
      offer:
        typeof patch.offer === "string" && patch.offer.trim()
          ? patch.offer.trim()
          : store.defaults.offer,
      targetPersona:
        typeof patch.targetPersona === "string" && patch.targetPersona.trim()
          ? patch.targetPersona.trim()
          : store.defaults.targetPersona,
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
): WorkspaceStore {
  const store = loadWorkspace();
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

  const next: WorkspaceStore = {
    ...store,
    savedBatches: [entry, ...store.savedBatches].slice(0, MAX_SAVED_BATCHES),
  };
  return writeStore(next);
}

/**
 * Update a saved batch in place (e.g. after a whole-batch re-angle or a
 * single-row recovery) without duplicating it or changing its position.
 */
export function updateSavedBatch(batch: SavedWeeklyBatch): WorkspaceStore {
  const store = loadWorkspace();
  if (!store.savedBatches.some((b) => b.id === batch.id)) {
    return saveBatchToHistory(batch);
  }
  const next: WorkspaceStore = {
    ...store,
    savedBatches: store.savedBatches.map((b) => (b.id === batch.id ? batch : b)),
  };
  return writeStore(next);
}

/** Put a previously deleted batch back at the top of history (undo). */
export function restoreSavedBatch(batch: SavedWeeklyBatch): WorkspaceStore {
  const store = loadWorkspace();
  if (store.savedBatches.some((b) => b.id === batch.id)) return store;
  const next: WorkspaceStore = {
    ...store,
    savedBatches: [batch, ...store.savedBatches]
      .sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))
      .slice(0, MAX_SAVED_BATCHES),
  };
  return writeStore(next);
}

export function deleteSavedBatch(batchId: string): WorkspaceStore {
  const store = loadWorkspace();
  const next: WorkspaceStore = {
    ...store,
    savedBatches: store.savedBatches.filter((b) => b.id !== batchId),
  };
  return writeStore(next);
}

export function resetWorkspace(): WorkspaceStore {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return createDefaultWorkspace();
}


/**
 * Only allow post-login redirects into the in-app workspace ("/app" plus an
 * optional query string). Anything else falls back to "/app".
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


export function updateWorkspaceCadence(patch: Partial<Cadence>): WorkspaceStore {
  const store = loadWorkspace();
  const next: WorkspaceStore = {
    ...store,
    cadence: {
      day3: Math.min(30, Math.max(1, Math.round(patch.day3 ?? store.cadence.day3))),
      day7: Math.min(60, Math.max(2, Math.round(patch.day7 ?? store.cadence.day7))),
      breakup: Math.min(90, Math.max(3, Math.round(patch.breakup ?? store.cadence.breakup))),
    },
  };
  return writeStore(next);
}


/** Only http(s) URLs survive into the compliance footer; anything else is dropped. */
function sanitizeOptionalUrl(raw: string): string {
  const v = raw.trim().slice(0, 300);
  if (!v) return "";
  if (!/^https?:\/\//i.test(v)) return "";
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch {
    return "";
  }
}

export function updateWorkspaceCompliance(
  patch: Partial<WorkspaceStore["compliance"]>,
): WorkspaceStore {
  const store = loadWorkspace();
  const next: WorkspaceStore = {
    ...store,
    compliance: {
      senderName:
        patch.senderName !== undefined
          ? patch.senderName.trim().slice(0, 80)
          : store.compliance.senderName,
      companyAddress:
        patch.companyAddress !== undefined
          ? patch.companyAddress.trim().slice(0, 200)
          : store.compliance.companyAddress,
      optOutLine:
        patch.optOutLine !== undefined && patch.optOutLine.trim()
          ? patch.optOutLine.trim().slice(0, 240)
          : store.compliance.optOutLine,
      appendToDrafts:
        patch.appendToDrafts !== undefined
          ? patch.appendToDrafts
          : store.compliance.appendToDrafts,
      bookingUrl:
        patch.bookingUrl !== undefined
          ? sanitizeOptionalUrl(patch.bookingUrl)
          : store.compliance.bookingUrl ?? "",
      unsubscribeUrl:
        patch.unsubscribeUrl !== undefined
          ? sanitizeOptionalUrl(patch.unsubscribeUrl)
          : store.compliance.unsubscribeUrl ?? "",
    },
  };
  return writeStore(next);
}
