/**
 * Per-browser integration credentials entered in Settings → Integrations.
 * Stored only in this browser's localStorage and sent to Salvo's own API
 * routes per request (never persisted server-side). Server env vars remain a
 * fallback when nothing is saved here.
 */
export const INTEGRATIONS_STORAGE_KEY = "salvo_integrations_v1";

export interface SmtpUserConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  fromName: string;
}

export interface ImapUserConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  mailbox: string;
}

export interface CrmUserConfig {
  token: string;
}

export interface UserIntegrations {
  smtp?: SmtpUserConfig;
  imap?: ImapUserConfig;
  crm?: CrmUserConfig;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function portOf(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n < 65536 ? Math.round(n) : fallback;
}

function notify(): void {
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("salvo-integrations-change"));
    }
  } catch {
    // ignore non-browser environments
  }
}

export function loadIntegrations(): UserIntegrations {
  const s = storage();
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(INTEGRATIONS_STORAGE_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: UserIntegrations = {};
    const r = raw as Record<string, unknown>;
    const smtp = r.smtp as Record<string, unknown> | undefined;
    if (smtp && typeof smtp === "object") {
      const host = str(smtp.host, 200);
      const from = str(smtp.from, 160);
      if (host && from) {
        const port = portOf(smtp.port, 587);
        out.smtp = {
          host,
          port,
          secure: typeof smtp.secure === "boolean" ? smtp.secure : port === 465,
          user: str(smtp.user, 160),
          pass: typeof smtp.pass === "string" ? smtp.pass.slice(0, 300) : "",
          from,
          fromName: str(smtp.fromName, 80),
        };
      }
    }
    const imap = r.imap as Record<string, unknown> | undefined;
    if (imap && typeof imap === "object") {
      const host = str(imap.host, 200);
      const user = str(imap.user, 160);
      const pass = typeof imap.pass === "string" ? imap.pass.slice(0, 300) : "";
      if (host && user && pass) {
        const port = portOf(imap.port, 993);
        out.imap = {
          host,
          port,
          secure: typeof imap.secure === "boolean" ? imap.secure : port === 993,
          user,
          pass,
          mailbox: str(imap.mailbox, 60) || "INBOX",
        };
      }
    }
    const crm = r.crm as Record<string, unknown> | undefined;
    if (crm && typeof crm === "object") {
      const token = str(crm.token, 300);
      if (token) out.crm = { token };
    }
    return out;
  } catch {
    return {};
  }
}

function saveAll(next: UserIntegrations): void {
  try {
    storage()?.setItem(INTEGRATIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures
  }
  notify();
}

export function saveSmtpConfig(cfg: Omit<SmtpUserConfig, "port" | "secure"> & { port?: number | string; secure?: boolean } | null): UserIntegrations {
  const cur = loadIntegrations();
  if (!cfg) {
    delete cur.smtp;
  } else {
    const port = portOf(cfg.port, 587);
    cur.smtp = {
      host: str(cfg.host, 200),
      port,
      secure: typeof cfg.secure === "boolean" ? cfg.secure : port === 465,
      user: str(cfg.user, 160),
      pass: typeof cfg.pass === "string" ? cfg.pass.slice(0, 300) : "",
      from: str(cfg.from, 160),
      fromName: str(cfg.fromName, 80),
    };
  }
  saveAll(cur);
  return cur;
}

export function saveImapConfig(cfg: Omit<ImapUserConfig, "port" | "secure" | "mailbox"> & { port?: number | string; secure?: boolean; mailbox?: string } | null): UserIntegrations {
  const cur = loadIntegrations();
  if (!cfg) {
    delete cur.imap;
  } else {
    const port = portOf(cfg.port, 993);
    cur.imap = {
      host: str(cfg.host, 200),
      port,
      secure: typeof cfg.secure === "boolean" ? cfg.secure : port === 993,
      user: str(cfg.user, 160),
      pass: typeof cfg.pass === "string" ? cfg.pass.slice(0, 300) : "",
      mailbox: str(cfg.mailbox, 60) || "INBOX",
    };
  }
  saveAll(cur);
  return cur;
}

export function saveCrmConfig(cfg: { token: string } | null): UserIntegrations {
  const cur = loadIntegrations();
  if (!cfg || !str(cfg.token, 300)) delete cur.crm;
  else cur.crm = { token: str(cfg.token, 300) };
  saveAll(cur);
  return cur;
}

export function clearAllIntegrations(): void {
  saveAll({});
}

/** Payloads sent to Salvo API routes (undefined when nothing is saved). */
export function smtpPayload(): SmtpUserConfig | undefined {
  return loadIntegrations().smtp;
}
export function imapPayload(): ImapUserConfig | undefined {
  return loadIntegrations().imap;
}
export function crmPayload(): CrmUserConfig | undefined {
  return loadIntegrations().crm;
}
