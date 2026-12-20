/**
 * Local reconnect reminders — for replies like "not right now, circle back
 * next quarter". They stop the follow-up sequence (status is Replied) but
 * resurface in Today on the chosen date so the lead never goes cold.
 */

export const REMINDERS_STORAGE_KEY = "salvo_reminders_v1";

export interface Reminder {
  domain: string;
  companyName: string;
  dueAt: string;
  note: string;
  createdAt: string;
}

export type ReminderStore = Record<string, Reminder>;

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

function save(store: ReminderStore): void {
  try {
    storage()?.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage failures
  }
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("salvo-reminders-change"));
    }
  } catch {
    // ignore non-browser environments
  }
}

export function loadReminders(): ReminderStore {
  const s = storage();
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(REMINDERS_STORAGE_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: ReminderStore = {};
    for (const [domain, value] of Object.entries(raw as Record<string, unknown>)) {
      const r = value as Partial<Reminder> | null;
      if (r && typeof r.dueAt === "string" && !Number.isNaN(new Date(r.dueAt).getTime())) {
        out[norm(domain)] = {
          domain: norm(domain),
          companyName: typeof r.companyName === "string" ? r.companyName : norm(domain),
          dueAt: r.dueAt,
          note: typeof r.note === "string" ? r.note : "",
          createdAt: typeof r.createdAt === "string" ? r.createdAt : new Date().toISOString(),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function getReminder(domain: string): Reminder | null {
  return loadReminders()[norm(domain)] ?? null;
}

export function addReminder(
  domain: string,
  input: { companyName?: string; dueAt: string; note?: string },
): Reminder | null {
  const key = norm(domain);
  const due = new Date(input.dueAt);
  if (!key || Number.isNaN(due.getTime())) return null;
  const store = loadReminders();
  const reminder: Reminder = {
    domain: key,
    companyName: (input.companyName || key).trim(),
    dueAt: due.toISOString(),
    note: (input.note || "").trim().slice(0, 240),
    createdAt: new Date().toISOString(),
  };
  store[key] = reminder;
  save(store);
  return reminder;
}

export function removeReminder(domain: string): void {
  const key = norm(domain);
  const store = loadReminders();
  if (key in store) {
    delete store[key];
    save(store);
  }
}

/** Reminders whose date has arrived (dueAt <= now), most overdue first. */
export function listDueReminders(now: Date = new Date()): Reminder[] {
  return Object.values(loadReminders())
    .filter((r) => new Date(r.dueAt).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
}

/** All reminders sorted by due date (for upcoming hints). */
export function listAllReminders(): Reminder[] {
  return Object.values(loadReminders()).sort(
    (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
  );
}

/** Convenience helper: ISO date N days from now (or quarter start). */
export function daysFromNow(days: number, from: Date = new Date()): string {
  return new Date(from.getTime() + days * 86_400_000).toISOString();
}
