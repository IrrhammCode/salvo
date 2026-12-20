import { loadWorkspace, DEFAULT_CADENCE, type Cadence } from "./workspace.ts";
import { loadAngleMemory } from "./angle-memory.ts";
import { loadSuppressed } from "./suppression.ts";
import { stripSignalMarkers } from "./evidence-markup.ts";
import type { SavedWeeklyBatch } from "./workspace.ts";
import type { BatchRowResult, FounderOutcomeStatus } from "./types.ts";

const LOG_KEY = "salvo_followup_log_v1";

export interface FollowupLogEntry {
  day3SentAt?: string;
  day7SentAt?: string;
  breakupSentAt?: string;
  snoozedUntil?: string;
}

export type FollowupLog = Record<string, FollowupLogEntry>;

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadFollowupLog(): FollowupLog {
  const s = storage();
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(LOG_KEY) ?? "{}");
    return raw && typeof raw === "object" ? (raw as FollowupLog) : {};
  } catch {
    return {};
  }
}

function saveFollowupLog(log: FollowupLog) {
  try {
    storage()?.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    // ignore
  }
}

export function markFollowupSent(domain: string, step: "day3" | "day7" | "breakup"): FollowupLog {
  const log = loadFollowupLog();
  const key = domain.toLowerCase();
  const entry = { ...(log[key] ?? {}) };
  const now = new Date().toISOString();
  if (step === "day3") entry.day3SentAt = now;
  if (step === "day7") entry.day7SentAt = now;
  if (step === "breakup") entry.breakupSentAt = now;
  delete entry.snoozedUntil;
  log[key] = entry;
  saveFollowupLog(log);
  return log;
}

export function snoozeFollowup(domain: string, days = 2): FollowupLog {
  const log = loadFollowupLog();
  const key = domain.toLowerCase();
  const until = new Date();
  until.setDate(until.getDate() + days);
  log[key] = { ...(log[key] ?? {}), snoozedUntil: until.toISOString() };
  saveFollowupLog(log);
  return log;
}

export function clearFollowupLog(): void {
  try {
    storage()?.removeItem(LOG_KEY);
  } catch {
    // ignore
  }
}

export interface DueFollowup {
  domain: string;
  companyName: string;
  batchId: string;
  batchSavedAt: string;
  step: "day3" | "day7" | "breakup";
  label: string;
  daysSince: number;
  overdueDays: number;
  subject: string;
  body: string;
  row: BatchRowResult;
}

export function buildBreakupCopy(row: BatchRowResult, offer: string): { subject: string; body: string } {
  const signal = row.signals[0]?.quote?.trim();
  const first = stripSignalMarkers(row.emailBody).split(/(?<=[.!?])\s+/)[0] ?? "";
  const hook = signal || first || "what I noticed on your site";
  return {
    subject: `Closing the loop${row.companyName ? ` — ${row.companyName}` : ""}`,
    body: `Hi,\n\nNo worries if the timing isn't right — I'll close the loop here. ${offer ? `If ${offer.replace(/\.$/, "").toLowerCase()} becomes a priority,` : "If this becomes a priority,"} just reply to this thread and I'll pick it back up.\n\nEither way, good luck with the quarter.\n\n— Sent from Salvo`,
  };
}

/**
 * Follow-ups due across saved batches: only accounts marked Contacted (not
 * Replied/Meeting/Won/Lost), not suppressed, not snoozed, with cadence steps
 * not yet marked sent. Uses the most recent batch containing each domain.
 */
export type { Cadence };
export { DEFAULT_CADENCE };

export function computeDueFollowups(
  batches?: SavedWeeklyBatch[],
  now: Date = new Date(),
): DueFollowup[] {
  const workspace = batches ? null : loadWorkspace();
  const list = batches ?? workspace?.savedBatches ?? [];
  const cadence = workspace?.cadence ?? DEFAULT_CADENCE;
  const memory = loadAngleMemory();
  const suppressed = new Set(loadSuppressed().map((s) => s.domain.toLowerCase()));
  const log = loadFollowupLog();

  const seen = new Set<string>();
  const due: DueFollowup[] = [];

  for (const batch of list) {
    for (const row of batch.rows) {
      if (row.status !== "done" || row.verdict === "skip") continue;
      const key = row.domain.toLowerCase();
      if (seen.has(key)) continue;
      const outcome = memory.outcomes[key];
      if (!outcome || outcome.status !== "contacted") continue;
      if (suppressed.has(key)) continue;
      seen.add(key);

      const entry = log[key];
      if (entry?.snoozedUntil && new Date(entry.snoozedUntil) > now) continue;
      const updated = new Date(outcome.updatedAt);
      if (Number.isNaN(updated.getTime())) continue;
      const days = Math.floor((now.getTime() - updated.getTime()) / 86_400_000);

      let step: "day3" | "day7" | "breakup" | null = null;
      if (!entry?.breakupSentAt && days >= cadence.breakup) step = "breakup";
      else if (!entry?.day7SentAt && days >= cadence.day7) step = "day7";
      else if (!entry?.day3SentAt && days >= cadence.day3) step = "day3";
      if (!step) continue;

      const threshold = step === "day3" ? cadence.day3 : step === "day7" ? cadence.day7 : cadence.breakup;
      const copy =
        step === "breakup"
          ? buildBreakupCopy(row, batch.offer)
          : {
              subject: row.emailSubject,
              body: stripSignalMarkers(step === "day3" ? row.followupDay3 : row.followupDay7),
            };
      due.push({
        domain: row.domain,
        companyName: row.companyName,
        batchId: batch.id,
        batchSavedAt: batch.savedAt,
        step,
        label: step === "day3" ? "Day 3" : step === "day7" ? "Day 7" : "Break-up",
        daysSince: days,
        overdueDays: Math.max(0, days - threshold),
        subject: copy.subject,
        body: copy.body,
        row,
      });
    }
  }
  return due.sort((a, b) => b.overdueDays - a.overdueDays);
}

export function isFollowupEligible(status: FounderOutcomeStatus): boolean {
  return status === "contacted";
}
