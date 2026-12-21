import { loadWorkspace, saveBatchToHistory, updateSavedBatch, loadWorkspace as _lw } from "./workspace.ts";
import { DEMO_WORKSPACE_STORAGE_KEY } from "./workspace.ts";

/** Every localStorage key that belongs to user data (not accounts/session). */
export const USER_DATA_KEYS = [
  "salvo_demo_workspace_v1",
  "salvo_angle_memory_v1",
  "salvo_offer_library_v1",
  "salvo_suppression_v1",
  "salvo_followup_log_v1",
  "salvo_notes_v1",
  "salvo_activity_v1",
  "salvo_contacts_v1",
  "salvo_site_snapshots_v1",
  "salvo_site_changes_v1",
  "salvo_quality_log_v1",
  "salvo_threads_v1",
  "salvo_reminders_v1",
  "salvo_integrations_v1",
  "salvo_storage_reset_v2",
];

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function read<T>(s: Storage, key: string, fallback: T): T {
  try {
    const raw = s.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(s: Storage, key: string, value: unknown) {
  try {
    s.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export interface PurgeSummary {
  removedRows: number;
  removedBatches: number;
  cleared: string[];
}

/**
 * Right-to-erasure for a single domain: removes the domain's rows from saved
 * batches (dropping empty batches), plus its memory outcome, notes, activity,
 * contact person, crawl snapshots/changes, follow-up log and suppression entry.
 */
export function purgeDomainData(domainInput: string): PurgeSummary {
  const s = storage();
  const domain = domainInput.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  const summary: PurgeSummary = { removedRows: 0, removedBatches: 0, cleared: [] };
  if (!s || !domain) return summary;

  // Workspace rows
  const ws = loadWorkspace();
  const nextBatches = [];
  for (const batch of ws.savedBatches) {
    const kept = batch.rows.filter((r) => r.domain.toLowerCase() !== domain);
    summary.removedRows += batch.rows.length - kept.length;
    if (kept.length === 0) {
      summary.removedBatches += 1;
    } else if (kept.length !== batch.rows.length) {
      nextBatches.push({ ...batch, rows: kept });
    } else {
      nextBatches.push(batch);
    }
  }
  if (summary.removedRows > 0) {
    write(s, DEMO_WORKSPACE_STORAGE_KEY, { ...ws, savedBatches: nextBatches });
    summary.cleared.push("saved batches");
  }

  // Angle memory nests outcomes under { outcomes: Record<domain, entry> }
  const mem = read<{ outcomes?: Record<string, unknown> }>(s, "salvo_angle_memory_v1", {});
  if (mem && typeof mem === "object" && mem.outcomes && domain in mem.outcomes) {
    delete mem.outcomes[domain];
    write(s, "salvo_angle_memory_v1", mem);
    summary.cleared.push("outcome mark");
  }

  const maps: Array<[string, string]> = [
    ["salvo_notes_v1", "notes"],
    ["salvo_activity_v1", "activity"],
    ["salvo_contacts_v1", "contact person"],
    ["salvo_site_snapshots_v1", "crawl snapshot"],
    ["salvo_site_changes_v1", "site change"],
    ["salvo_followup_log_v1", "follow-up log"],
    ["salvo_threads_v1", "conversation thread"],
    ["salvo_reminders_v1", "reconnect reminder"],
  ];
  for (const [key, label] of maps) {
    const raw = read<Record<string, unknown>>(s, key, {});
    if (raw && typeof raw === "object" && domain in raw) {
      delete raw[domain];
      write(s, key, raw);
      summary.cleared.push(label);
    }
  }
  // Suppression is an array of { domain }
  const suppressed = read<Array<{ domain?: string }>>(s, "salvo_suppression_v1", []);
  if (Array.isArray(suppressed) && suppressed.some((x) => x.domain?.toLowerCase() === domain)) {
    write(s, "salvo_suppression_v1", suppressed.filter((x) => x.domain?.toLowerCase() !== domain));
    summary.cleared.push("suppression");
  }
  // Quality log entries for this domain
  const qlog = read<Array<{ domain?: string }>>(s, "salvo_quality_log_v1", []);
  if (Array.isArray(qlog) && qlog.some((x) => x.domain?.toLowerCase() === domain)) {
    write(s, "salvo_quality_log_v1", qlog.filter((x) => x.domain?.toLowerCase() !== domain));
    summary.cleared.push("quality trace");
  }
  return summary;
}

export interface RetentionSummary {
  purgedSnapshots: number;
  purgedChanges: number;
  purgedNotes: number;
  purgedActivity: number;
  purgedFollowups: number;
  purgedQuality: number;
  purgedThreads: number;
  purgedReminders: number;
}

/** Purge auxiliary local data older than `days` (keeps saved batches intact). */
export function purgeOlderThan(days: number, now: Date = new Date()): RetentionSummary {
  const s = storage();
  const summary: RetentionSummary = {
    purgedSnapshots: 0, purgedChanges: 0, purgedNotes: 0, purgedActivity: 0, purgedFollowups: 0, purgedQuality: 0, purgedThreads: 0, purgedReminders: 0,
  };
  if (!s || days <= 0) return summary;
  const cutoff = now.getTime() - days * 86_400_000;
  const older = (iso: unknown) => typeof iso === "string" && !Number.isNaN(new Date(iso).getTime()) && new Date(iso).getTime() < cutoff;

  const snapshots = read<Record<string, { at?: string }>>(s, "salvo_site_snapshots_v1", {});
  for (const [k, v] of Object.entries(snapshots)) if (older(v?.at)) { delete snapshots[k]; summary.purgedSnapshots += 1; }
  write(s, "salvo_site_snapshots_v1", snapshots);

  const changes = read<Record<string, { at?: string }>>(s, "salvo_site_changes_v1", {});
  for (const [k, v] of Object.entries(changes)) if (older(v?.at)) { delete changes[k]; summary.purgedChanges += 1; }
  write(s, "salvo_site_changes_v1", changes);

  const notes = read<Record<string, Array<{ at?: string }>>>(s, "salvo_notes_v1", {});
  for (const [k, list] of Object.entries(notes)) {
    const kept = Array.isArray(list) ? list.filter((n) => !older(n?.at)) : [];
    summary.purgedNotes += (Array.isArray(list) ? list.length : 0) - kept.length;
    notes[k] = kept;
  }
  write(s, "salvo_notes_v1", notes);

  const activity = read<Record<string, Array<{ at?: string }>>>(s, "salvo_activity_v1", {});
  for (const [k, list] of Object.entries(activity)) {
    const kept = Array.isArray(list) ? list.filter((n) => !older(n?.at)) : [];
    summary.purgedActivity += (Array.isArray(list) ? list.length : 0) - kept.length;
    activity[k] = kept;
  }
  write(s, "salvo_activity_v1", activity);

  const followups = read<Record<string, { day3SentAt?: string; day7SentAt?: string; breakupSentAt?: string; snoozedUntil?: string }>>(s, "salvo_followup_log_v1", {});
  for (const [k, entry] of Object.entries(followups)) {
    if (
      older(entry?.day3SentAt) || older(entry?.day7SentAt) || older(entry?.breakupSentAt) || older(entry?.snoozedUntil)
    ) {
      delete followups[k];
      summary.purgedFollowups += 1;
    }
  }
  write(s, "salvo_followup_log_v1", followups);

  const qlog = read<Array<{ at?: string }>>(s, "salvo_quality_log_v1", []);
  const keptQ = qlog.filter((e) => !older(e?.at));
  summary.purgedQuality = qlog.length - keptQ.length;
  write(s, "salvo_quality_log_v1", keptQ);

  const threads = read<Record<string, Array<{ at?: string }>>>(s, "salvo_threads_v1", {});
  for (const [k, list] of Object.entries(threads)) {
    const kept = Array.isArray(list) ? list.filter((m) => !older(m?.at)) : [];
    summary.purgedThreads += (Array.isArray(list) ? list.length : 0) - kept.length;
    if (kept.length > 0) threads[k] = kept;
    else delete threads[k];
  }
  write(s, "salvo_threads_v1", threads);

  const reminders = read<Record<string, { createdAt?: string }>>(s, "salvo_reminders_v1", {});
  for (const [k, r] of Object.entries(reminders)) {
    if (older(r?.createdAt)) {
      delete reminders[k];
      summary.purgedReminders += 1;
    }
  }
  write(s, "salvo_reminders_v1", reminders);
  return summary;
}

export function loadRetentionDays(): number {
  const s = storage();
  if (!s) return 0;
  const n = Number(s.getItem("salvo_retention_days_v1") ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

export function saveRetentionDays(days: number): void {
  const s = storage();
  if (!s) return;
  const n = Math.max(0, Math.round(days));
  try {
    s.setItem("salvo_retention_days_v1", String(n));
  } catch {
    // ignore
  }
}

export function eraseAuxiliaryData(): void {
  const s = storage();
  if (!s) return;
  for (const key of USER_DATA_KEYS) {
    if (key === "salvo_demo_workspace_v1" || key === "salvo_storage_reset_v2") continue;
    try {
      s.removeItem(key);
    } catch {
      // ignore
    }
  }
}
