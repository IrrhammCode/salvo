const SNAPSHOT_KEY = "salvo_site_snapshots_v1";
const CHANGE_KEY = "salvo_site_changes_v1";

interface SiteSnapshot {
  at: string;
  pages: Record<string, string>;
  tokens: string[];
}

export interface SiteChange {
  changed: boolean;
  at: string;
  addedSources: string[];
  removedSources: string[];
  newLines: string[];
  similarity: number;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(key: string, fallback: T): T {
  const s = storage();
  if (!s) return fallback;
  try {
    return (JSON.parse(s.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    storage()?.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function tokenize(text: string): string[] {
  return Array.from(new Set(normalize(text).split(" ").filter((t) => t.length >= 3))).slice(0, 800);
}

/**
 * Record a crawl snapshot and return whether the site changed since the
 * previous crawl (new/removed pages + notable new lines + token similarity).
 */
export function recordCrawlSnapshot(
  domain: string,
  pages: Array<{ source: string; text: string }>,
): SiteChange | null {
  const key = domain.toLowerCase();
  if (!pages || pages.length === 0) return null;
  const pageMap: Record<string, string> = {};
  for (const p of pages) {
    if (p.source && p.text) pageMap[p.source] = normalize(p.text);
  }
  const combined = Object.values(pageMap).join(" ");
  const snapshot: SiteSnapshot = { at: new Date().toISOString(), pages: pageMap, tokens: tokenize(combined) };

  const snapshots = readJson<Record<string, SiteSnapshot>>(SNAPSHOT_KEY, {});
  const changes = readJson<Record<string, SiteChange>>(CHANGE_KEY, {});
  const prev = snapshots[key];
  snapshots[key] = snapshot;
  writeJson(SNAPSHOT_KEY, snapshots);

  if (!prev) {
    changes[key] = { changed: false, at: snapshot.at, addedSources: [], removedSources: [], newLines: [], similarity: 1 };
    writeJson(CHANGE_KEY, changes);
    return changes[key];
  }

  const prevSources = new Set(Object.keys(prev.pages));
  const nextSources = new Set(Object.keys(pageMap));
  const addedSources = [...nextSources].filter((s) => !prevSources.has(s));
  const removedSources = [...prevSources].filter((s) => !nextSources.has(s));

  const prevTokenSet = new Set(prev.tokens);
  const nextTokenSet = new Set(snapshot.tokens);
  let inter = 0;
  for (const t of nextTokenSet) if (prevTokenSet.has(t)) inter += 1;
  const union = prevTokenSet.size + nextTokenSet.size - inter;
  const similarity = union === 0 ? 1 : inter / union;

  const prevLines = new Set(
    Object.values(prev.pages).join("\n").split(/[.\n]/).map((l) => l.trim()).filter((l) => l.length >= 24),
  );
  const newLines: string[] = [];
  for (const rawLine of Object.values(pageMap).join("\n").split(/[.\n]/)) {
    const line = rawLine.trim();
    if (line.length < 24 || line.length > 160) continue;
    if (!prevLines.has(line) && !newLines.includes(line)) newLines.push(line);
    if (newLines.length >= 3) break;
  }

  const changed = addedSources.length > 0 || removedSources.length > 0 || similarity < 0.85;
  const change: SiteChange = {
    changed,
    at: snapshot.at,
    addedSources,
    removedSources,
    newLines: changed ? newLines.slice(0, 3) : [],
    similarity: Math.round(similarity * 100) / 100,
  };
  changes[key] = change;
  writeJson(CHANGE_KEY, changes);
  return change;
}

export function getSiteChange(domain: string): SiteChange | null {
  const changes = readJson<Record<string, SiteChange>>(CHANGE_KEY, {});
  return changes[domain.toLowerCase()] ?? null;
}
