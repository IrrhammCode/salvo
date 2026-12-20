/** Date helpers for the weekly plan and follow-up reminders (local time). */

/** Upcoming date for a weekday (0=Sun … 6=Sat), including today when it matches. */
export function nextWeekday(weekday: number, from: Date = new Date()): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const diff = (weekday - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  return d;
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export interface FollowupDue {
  days: number;
  day3: boolean;
  day7: boolean;
  label: string | null;
}

/** Is a Day-3 / Day-7 follow-up due based on when the founder marked Contacted/Replied? */
export function followupDue(updatedAtIso: string | undefined, now: Date = new Date()): FollowupDue {
  if (!updatedAtIso) return { days: 0, day3: false, day7: false, label: null };
  const then = new Date(updatedAtIso);
  if (Number.isNaN(then.getTime())) return { days: 0, day3: false, day7: false, label: null };
  const days = Math.floor((now.getTime() - then.getTime()) / 86_400_000);
  if (days >= 7) return { days, day3: true, day7: true, label: "Day 7 due" };
  if (days >= 3) return { days, day3: true, day7: false, label: "Day 3 due" };
  return { days, day3: false, day7: false, label: null };
}
