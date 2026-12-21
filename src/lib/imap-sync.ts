/**
 * Optional IMAP reply sync: reads recent mail from the founder's own mailbox
 * and returns messages whose sender matches a tracked prospect domain. The
 * client merges them into conversation threads (deduped by Message-ID) and
 * runs the usual AI triage.
 * Configure IMAP_HOST, IMAP_PORT, IMAP_USER, IMAP_PASS (IMAP_SECURE/IMAP_MAILBOX optional).
 */
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

export interface ImapConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  mailbox: string;
}

export interface SyncedReply {
  externalId: string;
  from: string;
  domain: string;
  subject: string;
  text: string;
  date: string;
}

/** Per-request IMAP settings entered by the user in Settings → Integrations. */
export interface ImapOverride {
  host?: string;
  port?: number | string;
  secure?: boolean;
  user?: string;
  pass?: string;
  mailbox?: string;
}

export function resolveImapConfig(override?: ImapOverride | null): ImapConfig | null {
  const o = override && typeof override === "object" ? override : null;
  const host = String(o?.host ?? process.env.IMAP_HOST ?? "").trim().slice(0, 200);
  const user = String(o?.user ?? process.env.IMAP_USER ?? "").trim().slice(0, 160);
  const pass = String(o?.pass ?? process.env.IMAP_PASS ?? "").slice(0, 300);
  if (!host || !user || !pass) return null;
  const portRaw = Number(o?.port ?? process.env.IMAP_PORT ?? 993);
  const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw < 65536 ? Math.round(portRaw) : 993;
  return {
    host,
    port,
    secure:
      typeof o?.secure === "boolean"
        ? o.secure
        : process.env.IMAP_SECURE
          ? process.env.IMAP_SECURE === "true"
          : port === 993,
    user,
    pass,
    mailbox: (String(o?.mailbox ?? process.env.IMAP_MAILBOX ?? "INBOX").trim() || "INBOX").slice(0, 60),
  };
}

export function getImapConfig(): ImapConfig | null {
  return resolveImapConfig(null);
}

export function imapConfigured(override?: ImapOverride | null): boolean {
  return resolveImapConfig(override) !== null;
}

/** Pull the bare email address out of `"Name" <a@b.com>` and return its domain. */
export function extractAddressDomain(from: string): string {
  const addr = extractAddress(from);
  return addr.split("@")[1]?.toLowerCase().replace(/^www\./, "") ?? "";
}

export function extractAddress(from: string): string {
  const m = (from || "").match(/<([^>]+)>/);
  const addr = (m ? m[1] : from || "").trim().toLowerCase();
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(addr) ? addr : "";
}

/** Keep only messages whose sender domain matches a tracked prospect domain (or subdomain). */
export function matchReplies<T extends { from: string }>(messages: T[], domains: string[]): T[] {
  const targets = new Set(
    domains.map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0]),
  );
  return messages.filter((m) => {
    const senderDomain = extractAddressDomain(m.from);
    if (!senderDomain) return false;
    if (targets.has(senderDomain)) return true;
    // allow replies from a subdomain of a tracked domain (mail.acme.com → acme.com)
    for (const t of targets) {
      if (senderDomain.endsWith(`.${t}`)) return true;
    }
    return false;
  });
}

/** Parse raw RFC822 source into a SyncedReply (uses mailparser). */
export async function parseInboundSource(source: Buffer | string): Promise<SyncedReply | null> {
  try {
    const parsed = await simpleParser(source);
    const fromAddr = parsed.from?.value?.[0]?.address ?? "";
    if (!fromAddr) return null;
    const domain = extractAddressDomain(fromAddr);
    if (!domain) return null;
    const text = (parsed.text || "").trim().slice(0, 4000);
    if (!text) return null;
    return {
      externalId: String(parsed.messageId || `${fromAddr}-${parsed.date?.toISOString() ?? Date.now()}`),
      from: fromAddr.toLowerCase(),
      domain,
      subject: String(parsed.subject || "").slice(0, 200),
      text,
      date: (parsed.date ?? new Date()).toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchRecentReplies(input: {
  domains: string[];
  since?: Date;
  maxMessages?: number;
  imap?: ImapOverride | null;
}): Promise<{ replies: SyncedReply[]; scanned: number }> {
  const config = resolveImapConfig(input.imap);
  if (!config) throw new Error("IMAP is not configured.");
  const since = input.since ?? new Date(Date.now() - 7 * 86_400_000);
  const maxMessages = Math.min(Math.max(input.maxMessages ?? 120, 1), 300);

  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  const replies: SyncedReply[] = [];
  let scanned = 0;
  await client.connect();
  const lock = await client.getMailboxLock(config.mailbox);
  try {
    const uidsRaw = await client.search({ since }, { uid: true });
    const uids = Array.isArray(uidsRaw) ? uidsRaw.slice(-maxMessages) : [];
    if (uids.length === 0) return { replies, scanned: 0 };

    // First pass: envelopes only, so we only download bodies for tracked domains.
    const candidates: Array<{ uid: number; fromAddr: string }> = [];
    for await (const msg of client.fetch(uids, { uid: true, envelope: true }, { uid: true })) {
      scanned += 1;
      const fromEntry = msg.envelope?.from?.[0];
      const fromAddr = fromEntry?.address ? `${fromEntry.name || ""} <${fromEntry.address}>` : "";
      const domain = extractAddressDomain(fromAddr);
      if (!domain) continue;
      const tracked = matchReplies([{ from: fromAddr }], input.domains).length > 0;
      if (tracked) candidates.push({ uid: msg.uid, fromAddr });
    }
    if (candidates.length === 0) return { replies, scanned };

    // Second pass: fetch full source for matched messages and parse.
    for (const c of candidates) {
      for await (const msg of client.fetch(
        String(c.uid),
        { uid: true, source: true },
        { uid: true },
      )) {
        if (!msg.source) continue;
        const parsed = await parseInboundSource(msg.source);
        if (parsed) replies.push(parsed);
      }
    }
    replies.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    return { replies, scanned };
  } finally {
    lock.release();
    try {
      await client.logout();
    } catch {
      // ignore logout errors
    }
  }
}
