/**
 * Local conversation threads per prospect domain: outbound emails the founder
 * sent (first touch, follow-ups, replies) and inbound replies with the AI's
 * triage attached. The thread is the memory the reply-triage model reads so
 * multi-turn conversations stay coherent, and the history the founder sees in
 * the account drawer.
 */
import { stripSignalMarkers } from "./evidence-markup.ts";
import type { FounderOutcomeStatus } from "./types.ts";
import type { ReplyClassification, ReplyTriageResult } from "./reply-triage.ts";

export const THREADS_STORAGE_KEY = "salvo_threads_v1";
const MAX_MESSAGES_PER_DOMAIN = 60;

export type ThreadDirection = "out" | "in";
export type ThreadStep = "day0" | "day3" | "day7" | "breakup" | "reply" | "linkedin";

export interface ThreadTriage {
  classification: ReplyClassification;
  label: string;
  summary: string;
  nextStep: string;
  suggestedStatus: FounderOutcomeStatus;
  shouldSuppress: boolean;
  confidence: "high" | "medium" | "low";
  source: "fireworks" | "rules";
  draftReply: string;
}

export interface ThreadMessage {
  id: string;
  direction: ThreadDirection;
  step: ThreadStep;
  at: string;
  body: string;
  subject?: string;
  triage?: ThreadTriage;
  /** Message-ID for inbound replies imported from IMAP — used to dedupe syncs. */
  externalId?: string;
}

export type ThreadStore = Record<string, ThreadMessage[]>;

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function norm(domain: string): string {
  return domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
}

function saveStore(store: ThreadStore): void {
  try {
    storage()?.setItem(THREADS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage failures
  }
}

function notifyThreadChange(domain: string): void {
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("salvo-thread-change", { detail: { domain } }));
    }
  } catch {
    // ignore non-browser environments
  }
}

export function loadThreads(): ThreadStore {
  const s = storage();
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(THREADS_STORAGE_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: ThreadStore = {};
    for (const [domain, list] of Object.entries(raw as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const clean = list.filter(
        (m): m is ThreadMessage =>
          Boolean(m) &&
          typeof m === "object" &&
          typeof (m as ThreadMessage).body === "string" &&
          ((m as ThreadMessage).direction === "in" || (m as ThreadMessage).direction === "out"),
      );
      if (clean.length > 0) out[norm(domain)] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

export function getThread(domain: string): ThreadMessage[] {
  return loadThreads()[norm(domain)] ?? [];
}

function newId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function appendThreadMessage(
  domain: string,
  msg: Omit<ThreadMessage, "id" | "at"> & { at?: string },
): ThreadMessage | null {
  const key = norm(domain);
  const body = (msg.body || "").trim();
  if (!key || !body) return null;
  const store = loadThreads();
  const list = store[key] ?? [];
  const saved: ThreadMessage = {
    ...msg,
    id: newId(),
    at: msg.at ?? new Date().toISOString(),
    body,
  };
  const next = [...list, saved].slice(-MAX_MESSAGES_PER_DOMAIN);
  store[key] = next;
  saveStore(store);
  notifyThreadChange(key);
  return saved;
}

/**
 * Log an outbound email touch into the thread. Signal markers are stripped so
 * the stored copy reads naturally. Day 0/3/7/break-up touches are idempotent
 * (re-marking Contacted never duplicates the first email); replies may repeat.
 */
export function logOutboundEmail(
  domain: string,
  input: { step: ThreadStep; subject?: string; body: string },
): ThreadMessage | null {
  const body = stripSignalMarkers(input.body || "").trim();
  if (!body) return null;
  const existing = getThread(domain);
  if (input.step !== "reply" && input.step !== "linkedin") {
    const already = existing.find((m) => m.direction === "out" && m.step === input.step);
    if (already) return already;
  }
  return appendThreadMessage(domain, {
    direction: "out",
    step: input.step,
    subject: input.subject?.trim() || undefined,
    body,
  });
}

/** Record a prospect's inbound reply (before or after triage attaches). */
export function recordInboundReply(
  domain: string,
  body: string,
  opts?: { at?: string; externalId?: string },
): ThreadMessage | null {
  if (opts?.externalId && hasExternalMessage(domain, opts.externalId)) return null;
  return appendThreadMessage(domain, {
    direction: "in",
    step: "reply",
    body,
    at: opts?.at,
    externalId: opts?.externalId,
  });
}

/** True when a message with this external (IMAP Message-ID) already exists. */
export function hasExternalMessage(domain: string, externalId: string): boolean {
  return getThread(domain).some((m) => m.externalId === externalId);
}

/** Attach the AI triage result to an inbound message. */
export function attachInboundTriage(
  domain: string,
  messageId: string,
  triage: ReplyTriageResult,
): ThreadMessage | null {
  const key = norm(domain);
  const store = loadThreads();
  const list = store[key] ?? [];
  const idx = list.findIndex((m) => m.id === messageId);
  if (idx === -1) return null;
  const t: ThreadTriage = {
    classification: triage.classification,
    label: triage.label,
    summary: triage.summary,
    nextStep: triage.nextStep,
    suggestedStatus: triage.suggestedStatus,
    shouldSuppress: triage.shouldSuppress,
    confidence: triage.confidence,
    source: triage.source,
    draftReply: triage.draftReply,
  };
  const updated: ThreadMessage = { ...list[idx], triage: t };
  list[idx] = updated;
  store[key] = list;
  saveStore(store);
  notifyThreadChange(key);
  return updated;
}

/** Log the founder's sent reply (human-in-the-loop after triage). */
export function logOutboundReply(domain: string, body: string): ThreadMessage | null {
  return appendThreadMessage(domain, { direction: "out", step: "reply", body });
}

export function clearThread(domain: string): void {
  const key = norm(domain);
  const store = loadThreads();
  if (key in store) {
    delete store[key];
    saveStore(store);
    notifyThreadChange(key);
  }
}

/** Recent thread messages for the triage model — oldest first, bounded size. */
export function threadHistoryForPrompt(
  domain: string,
  maxMessages = 6,
): Array<{ direction: ThreadDirection; at: string; body: string }> {
  return getThread(domain)
    .slice(-maxMessages)
    .map((m) => ({
      direction: m.direction,
      at: m.at,
      body: stripSignalMarkers(m.body).slice(0, 900),
    }));
}

export interface ThreadStats {
  total: number;
  inbound: number;
  outbound: number;
  lastAt: string | null;
  lastDirection: ThreadDirection | null;
}

export function threadStats(domain: string): ThreadStats {
  const list = getThread(domain);
  const last = list[list.length - 1] ?? null;
  return {
    total: list.length,
    inbound: list.filter((m) => m.direction === "in").length,
    outbound: list.filter((m) => m.direction === "out").length,
    lastAt: last?.at ?? null,
    lastDirection: last?.direction ?? null,
  };
}

export const THREAD_STEP_LABELS: Record<ThreadStep, string> = {
  day0: "Email 1",
  day3: "Day 3 follow-up",
  day7: "Day 7 follow-up",
  breakup: "Break-up email",
  reply: "Reply",
  linkedin: "LinkedIn DM",
};

// ---------------------------------------------------------------------------
// Inbox-style views + analytics computed from the local threads
// ---------------------------------------------------------------------------

export interface UnansweredReply {
  domain: string;
  message: ThreadMessage;
}

/**
 * Threads whose latest message is an inbound reply that still needs a human
 * answer. Unsubscribe / not-interested replies are excluded because they are
 * handled by suppression, not by a reply.
 */
export function listUnansweredReplies(): UnansweredReply[] {
  const store = loadThreads();
  const out: UnansweredReply[] = [];
  for (const [domain, list] of Object.entries(store)) {
    const last = list[list.length - 1];
    if (!last || last.direction !== "in") continue;
    const cls = last.triage?.classification;
    if (cls === "unsubscribe" || cls === "not_interested") continue;
    out.push({ domain, message: last });
  }
  return out.sort(
    (a, b) => new Date(b.message.at).getTime() - new Date(a.message.at).getTime(),
  );
}

export interface ThreadAnalytics {
  threads: number;
  withReply: number;
  byClass: Record<ReplyClassification, number>;
  /** Which outbound touch immediately preceded the first inbound reply. */
  firstReplyByTouch: { day0: number; day3: number; day7: number; breakup: number; unknown: number };
  medianFirstReplyHours: number | null;
}

export function computeThreadAnalytics(): ThreadAnalytics {
  const store = loadThreads();
  const byClass: Record<ReplyClassification, number> = {
    interested: 0,
    not_now: 0,
    not_interested: 0,
    unsubscribe: 0,
    out_of_office: 0,
    referral: 0,
    unclear: 0,
  };
  const firstReplyByTouch = { day0: 0, day3: 0, day7: 0, breakup: 0, unknown: 0 };
  const replyHours: number[] = [];
  let withReply = 0;

  for (const list of Object.values(store)) {
    if (list.length === 0) continue;
    const firstInboundIdx = list.findIndex((m) => m.direction === "in");
    if (firstInboundIdx === -1) continue;
    withReply += 1;
    const firstInbound = list[firstInboundIdx];
    // Which touch preceded the first reply
    let lastOut: ThreadMessage | null = null;
    for (let i = firstInboundIdx - 1; i >= 0; i--) {
      if (list[i].direction === "out") {
        lastOut = list[i];
        break;
      }
    }
    if (lastOut && (lastOut.step === "day0" || lastOut.step === "day3" || lastOut.step === "day7" || lastOut.step === "breakup")) {
      firstReplyByTouch[lastOut.step] += 1;
    } else {
      firstReplyByTouch.unknown += 1;
    }
    // Time to first reply from the first outbound touch
    const firstOut = list.find((m) => m.direction === "out");
    if (firstOut) {
      const diff = new Date(firstInbound.at).getTime() - new Date(firstOut.at).getTime();
      if (Number.isFinite(diff) && diff >= 0) replyHours.push(diff / 3_600_000);
    }
    // Count every triaged inbound reply by class
    for (const m of list) {
      if (m.direction === "in" && m.triage) byClass[m.triage.classification] += 1;
    }
  }

  replyHours.sort((a, b) => a - b);
  const medianFirstReplyHours =
    replyHours.length === 0
      ? null
      : replyHours.length % 2 === 1
        ? replyHours[(replyHours.length - 1) / 2]
        : (replyHours[replyHours.length / 2 - 1] + replyHours[replyHours.length / 2]) / 2;

  return {
    threads: Object.keys(store).length,
    withReply,
    byClass,
    firstReplyByTouch,
    medianFirstReplyHours,
  };
}

export interface PacingStats {
  today: number;
  last7Days: number;
  perDay: Array<{ date: string; count: number }>;
}

/** Count outbound email touches logged in threads — the local sending pace. */
export function sendPacingStats(now: Date = new Date()): PacingStats {
  const store = loadThreads();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayKeys: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(startOfToday - i * 86_400_000);
    dayKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  }
  const counts = new Map<string, number>(dayKeys.map((k) => [k, 0]));
  let today = 0;
  let last7Days = 0;
  for (const list of Object.values(store)) {
    for (const m of list) {
      if (m.direction !== "out") continue;
      if (m.step === "linkedin") continue;
      const t = new Date(m.at).getTime();
      if (!Number.isFinite(t) || t < startOfToday - 6 * 86_400_000) continue;
      const d = new Date(t);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (!counts.has(key)) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      last7Days += 1;
      if (t >= startOfToday) today += 1;
    }
  }
  return {
    today,
    last7Days,
    perDay: dayKeys.map((date) => ({ date, count: counts.get(date) ?? 0 })),
  };
}
