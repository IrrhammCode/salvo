const STORAGE_KEY = "salvo_offer_library_v1";

export interface SavedOffer {
  id: string;
  label: string;
  offer: string;
  targetPersona: string;
  savedAt: string;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadOffers(): SavedOffer[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (o): o is SavedOffer =>
          !!o &&
          typeof o === "object" &&
          typeof o.offer === "string" &&
          o.offer.trim().length >= 10,
      )
      .map((o) => ({
        id: typeof o.id === "string" ? o.id : `offer-${Math.random().toString(36).slice(2)}`,
        label: typeof o.label === "string" && o.label.trim() ? o.label.trim() : o.offer.slice(0, 40),
        offer: o.offer.trim(),
        targetPersona: typeof o.targetPersona === "string" ? o.targetPersona.trim() : "",
        savedAt: typeof o.savedAt === "string" ? o.savedAt : new Date().toISOString(),
      }))
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveOffer(input: { label?: string; offer: string; targetPersona: string }): SavedOffer[] {
  const s = storage();
  const offers = loadOffers();
  const offer = input.offer.trim();
  if (!s || offer.length < 10) return offers;
  const entry: SavedOffer = {
    id: `offer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label: (input.label?.trim() || offer.slice(0, 40)).slice(0, 60),
    offer,
    targetPersona: input.targetPersona.trim(),
    savedAt: new Date().toISOString(),
  };
  const next = [entry, ...offers.filter((o) => o.offer !== offer)].slice(0, 12);
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function deleteOffer(id: string): SavedOffer[] {
  const s = storage();
  const next = loadOffers().filter((o) => o.id !== id);
  try {
    s?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
