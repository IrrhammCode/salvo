const KEY = "salvo_contacts_v1";

export interface ContactPerson {
  name: string;
  title: string;
  email: string;
  phone: string;
}

const EMPTY: ContactPerson = { name: "", title: "", email: "", phone: "" };

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readAll(): Record<string, ContactPerson> {
  const s = storage();
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(KEY) ?? "{}");
    return raw && typeof raw === "object" ? (raw as Record<string, ContactPerson>) : {};
  } catch {
    return {};
  }
}

export function getContactPerson(domain: string): ContactPerson {
  return { ...EMPTY, ...(readAll()[domain.toLowerCase()] ?? {}) };
}

export function saveContactPerson(domain: string, contact: ContactPerson): ContactPerson {
  const all = readAll();
  const clean: ContactPerson = {
    name: contact.name.trim().slice(0, 80),
    title: contact.title.trim().slice(0, 80),
    email: contact.email.trim().slice(0, 120),
    phone: contact.phone.trim().slice(0, 40),
  };
  all[domain.toLowerCase()] = clean;
  try {
    storage()?.setItem(KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
  return clean;
}
