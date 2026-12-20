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
export function recordInboundReply(domain: string, body: string): ThreadMessage | null {
  return appendThreadMessage(domain, { direction: "in", step: "reply", body });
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
