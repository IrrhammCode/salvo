const NOTES_KEY = "salvo_notes_v1";
const ACTIVITY_KEY = "salvo_activity_v1";

export interface AccountNote {
  id: string;
  text: string;
  at: string;
}

export type ActivityType =
  | "status"
  | "note"
  | "followup"
  | "reangle"
  | "suppress"
  | "contact";

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  label: string;
  at: string;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readMap<T>(key: string): Record<string, T[]> {
  const s = storage();
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(key) ?? "{}");
    return raw && typeof raw === "object" ? (raw as Record<string, T[]>) : {};
  } catch {
    return {};
  }
}

function writeMap<T>(key: string, map: Record<string, T[]>) {
  try {
    storage()?.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadNotes(domain: string): AccountNote[] {
  return readMap<AccountNote>(NOTES_KEY)[domain.toLowerCase()] ?? [];
}

export function addNote(domain: string, text: string): AccountNote[] {
  const key = domain.toLowerCase();
  const map = readMap<AccountNote>(NOTES_KEY);
  const clean = text.trim();
  if (!clean) return map[key] ?? [];
  map[key] = [
    { id: `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, text: clean, at: new Date().toISOString() },
    ...(map[key] ?? []),
  ].slice(0, 50);
  writeMap(NOTES_KEY, map);
  logActivity(domain, "note", `Note added: ${clean.slice(0, 80)}`);
  return map[key];
}

export function deleteNote(domain: string, noteId: string): AccountNote[] {
  const key = domain.toLowerCase();
  const map = readMap<AccountNote>(NOTES_KEY);
  map[key] = (map[key] ?? []).filter((n) => n.id !== noteId);
  writeMap(NOTES_KEY, map);
  return map[key];
}

export function loadActivity(domain: string): ActivityEntry[] {
  return readMap<ActivityEntry>(ACTIVITY_KEY)[domain.toLowerCase()] ?? [];
}

export function logActivity(domain: string, type: ActivityType, label: string): void {
  const key = domain.toLowerCase();
  const map = readMap<ActivityEntry>(ACTIVITY_KEY);
  map[key] = [
    { id: `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, type, label, at: new Date().toISOString() },
    ...(map[key] ?? []),
  ].slice(0, 60);
  writeMap(ACTIVITY_KEY, map);
}
