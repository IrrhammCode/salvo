/**
 * Real email sending through the founder's own SMTP mailbox.
 * Optional: Salvo stays fully usable without it (copy/export + log to thread).
 * Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM in .env.local.
 */
import nodemailer from "nodemailer";
import { stripSignalMarkers } from "./evidence-markup.ts";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  fromName: string;
}

const EMAIL_SYNTAX = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

export function getSmtpConfig(): SmtpConfig | null {
  const host = (process.env.SMTP_HOST || "").trim();
  const from = (process.env.SMTP_FROM || process.env.SMTP_USER || "").trim();
  if (!host || !from || !EMAIL_SYNTAX.test(from)) return null;
  const portRaw = Number(process.env.SMTP_PORT || 587);
  const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw < 65536 ? portRaw : 587;
  return {
    host,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
    user: (process.env.SMTP_USER || "").trim(),
    pass: process.env.SMTP_PASS || "",
    from,
    fromName: (process.env.SMTP_FROM_NAME || "").trim(),
  };
}

export function smtpConfigured(): boolean {
  return getSmtpConfig() !== null;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  body: string;
  replyTo?: string;
}

export type SendEmailResult =
  | { ok: true; messageId: string; accepted: string[]; to: string; subject: string }
  | { ok: false; error: string; code?: "invalid" | "unconfigured" | "smtp" };

/** Validate + clean an outbound email before it touches SMTP. */
export function validateOutboundEmail(input: SendEmailInput): { ok: true; to: string; subject: string; body: string } | { ok: false; error: string } {
  const to = (input.to || "").trim().toLowerCase();
  if (!EMAIL_SYNTAX.test(to) || to.length > 120) return { ok: false, error: "Recipient email is not valid." };
  const subject = (input.subject || "").trim().replace(/\s+/g, " ");
  if (!subject) return { ok: false, error: "Subject is required." };
  if (subject.length > 200) return { ok: false, error: "Subject is too long (max 200 chars)." };
  const body = stripSignalMarkers(input.body || "").trim();
  if (!body) return { ok: false, error: "Email body is empty." };
  if (body.length > 20_000) return { ok: false, error: "Email body is too long (max 20,000 chars)." };
  if (/\[\s*(?:your|founder)?\s*name\s*\]/i.test(body)) {
    return { ok: false, error: 'Template placeholder like "[Your Name]" left in the email.' };
  }
  return { ok: true, to, subject, body };
}

export async function sendEmailViaSmtp(input: SendEmailInput): Promise<SendEmailResult> {
  const config = getSmtpConfig();
  if (!config) {
    return {
      ok: false,
      code: "unconfigured",
      error: "SMTP is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM to .env.local and restart.",
    };
  }
  const clean = validateOutboundEmail(input);
  if (!clean.ok) return { ok: false, code: "invalid", error: clean.error };

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
  });
  try {
    const fromHeader = config.fromName ? `"${config.fromName.replace(/"/g, "")}" <${config.from}>` : config.from;
    const info = await transporter.sendMail({
      from: fromHeader,
      to: clean.to,
      subject: clean.subject,
      text: clean.body,
      replyTo: input.replyTo?.trim() || undefined,
    });
    const accepted = Array.isArray(info.accepted) ? info.accepted.map(String) : [];
    if (accepted.length === 0) {
      return { ok: false, code: "smtp", error: "SMTP server did not accept the recipient." };
    }
    return {
      ok: true,
      messageId: String(info.messageId || ""),
      accepted,
      to: clean.to,
      subject: clean.subject,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP send failed.";
    return { ok: false, code: "smtp", error: msg.slice(0, 200) };
  } finally {
    transporter.close();
  }
}
