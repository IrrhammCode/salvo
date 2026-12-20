/**
 * Heuristic quality labels for email addresses found on crawled pages.
 * Nothing here is a deliverability guarantee — it flags the two patterns that
 * silently waste cold outreach: shared inboxes (info@, sales@) that rarely
 * reach the owner, and malformed addresses. Free-mail is common for local
 * owner-operators, so it is labelled as a note rather than a warning.
 */

export type EmailKind = "personal" | "free" | "role" | "invalid";
export type EmailQualitySeverity = "ok" | "info" | "warn";

export interface EmailQuality {
  email: string;
  kind: EmailKind;
  label: string;
  severity: EmailQualitySeverity;
  detail: string;
}

const EMAIL_SYNTAX = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

const ROLE_LOCALS = new Set([
  "info",
  "sales",
  "support",
  "contact",
  "hello",
  "hi",
  "hey",
  "admin",
  "administrator",
  "office",
  "service",
  "services",
  "team",
  "billing",
  "accounts",
  "accounting",
  "marketing",
  "hr",
  "careers",
  "jobs",
  "enquiries",
  "inquiries",
  "help",
  "mail",
  "email",
  "customerservice",
  "customer.service",
  "reception",
  "bookings",
  "booking",
  "dispatch",
  "orders",
  "noreply",
  "no-reply",
  "donotreply",
  "webmaster",
  "postmaster",
  "privacy",
  "legal",
  "press",
  "media",
]);

const FREE_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "ymail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "aol.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "zoho.com",
  "mail.com",
  "comcast.net",
  "att.net",
  "verizon.net",
]);

const RANK: Record<EmailKind, number> = {
  personal: 0,
  free: 1,
  role: 2,
  invalid: 3,
};

export function classifyEmail(raw: string): EmailQuality {
  const email = (raw || "").trim().toLowerCase();
  if (!email || !EMAIL_SYNTAX.test(email) || email.length > 80) {
    return {
      email: raw.trim(),
      kind: "invalid",
      label: "Invalid format",
      severity: "warn",
      detail: "Not a valid email address — check for typos before using it.",
    };
  }
  const [local, domain] = email.split("@");
  if (FREE_DOMAINS.has(domain)) {
    return {
      email,
      kind: "free",
      label: "Free-mail",
      severity: "info",
      detail:
        "Free-mail domain — common for small local owners; confirm it reaches the decision maker.",
    };
  }
  if (ROLE_LOCALS.has(local) || /^(info|sales|support|contact|hello|office|service|admin)[._-]/.test(local)) {
    return {
      email,
      kind: "role",
      label: "Shared inbox",
      severity: "warn",
      detail:
        "Shared inbox (info@/sales@) — may route to staff and never reach the owner; look for a named person on the team/about page.",
    };
  }
  return {
    email,
    kind: "personal",
    label: "Named mailbox",
    severity: "ok",
    detail: "Looks like a named person's mailbox — best chance of reaching the decision maker.",
  };
}

/** Classify and sort hints: named mailbox → free-mail → shared inbox → invalid. */
export function rankContactHints(hints: string[]): EmailQuality[] {
  return hints
    .map(classifyEmail)
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.email.localeCompare(b.email));
}
