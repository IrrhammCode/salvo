const STORAGE_KEY = "salvo_suppression_v1";

export interface SuppressedDomain {
  domain: string;
  label?: string;
  addedAt: string;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSuppressed(): SuppressedDomain[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((e): e is SuppressedDomain => !!e && typeof e === "object" && typeof e.domain === "string")
      .map((e) => ({
        domain: e.domain.toLowerCase(),
        label: typeof e.label === "string" ? e.label : undefined,
        addedAt: typeof e.addedAt === "string" ? e.addedAt : new Date().toISOString(),
      }))
      .slice(0, 500);
  } catch {
    return [];
  }
}

export function suppressDomain(domain: string, label?: string): SuppressedDomain[] {
  const s = storage();
  const key = domain.trim().toLowerCase();
  if (!s || !key) return loadSuppressed();
  const next = [
    { domain: key, label, addedAt: new Date().toISOString() },
    ...loadSuppressed().filter((e) => e.domain !== key),
  ];
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function unsuppressDomain(domain: string): SuppressedDomain[] {
  const s = storage();
  const key = domain.trim().toLowerCase();
  const next = loadSuppressed().filter((e) => e.domain !== key);
  try {
    s?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
