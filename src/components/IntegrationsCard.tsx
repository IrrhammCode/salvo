"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { SendViaSmtpButton } from "@/components/SendViaSmtpButton";
import {
  loadIntegrations,
  saveCrmConfig,
  saveImapConfig,
  saveSmtpConfig,
  type UserIntegrations,
} from "@/lib/integrations-store";

interface EnvStatus {
  smtp: { configured: boolean; from: string | null };
  imap: { configured: boolean };
  crm: { configured: boolean };
}

function Badge({ state }: { state: "browser" | "server" | "none" }) {
  const cls =
    state === "none"
      ? "border-border bg-surface text-ink-muted"
      : "border-emerald-300 bg-emerald-50 text-emerald-900";
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${cls}`}>
      {state === "browser" ? "Connected · this browser" : state === "server" ? "Connected · server env" : "Not connected"}
    </span>
  );
}

const inputCls =
  "w-full rounded-md border border-border bg-surface px-2 py-1.5 font-mono text-[11px] text-ink outline-none focus:border-ink";
const labelCls = "mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle";

export function IntegrationsCard() {
  const [env, setEnv] = useState<EnvStatus | null>(null);
  const [saved, setSaved] = useState<UserIntegrations>(() => loadIntegrations());
  const [notice, setNotice] = useState<string | null>(null);
  const [testTo, setTestTo] = useState("");

  // SMTP form
  const [sHost, setSHost] = useState("");
  const [sPort, setSPort] = useState("587");
  const [sUser, setSUser] = useState("");
  const [sPass, setSPass] = useState("");
  const [sFrom, setSFrom] = useState("");
  const [sFromName, setSFromName] = useState("");
  // IMAP form
  const [iHost, setIHost] = useState("");
  const [iPort, setIPort] = useState("993");
  const [iUser, setIUser] = useState("");
  const [iPass, setIPass] = useState("");
  const [iMailbox, setIMailbox] = useState("INBOX");
  // HubSpot form
  const [crmToken, setCrmToken] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/send-email").then((r) => r.json()),
      fetch("/api/sync-replies").then((r) => r.json()),
      fetch("/api/crm-sync").then((r) => r.json()),
    ])
      .then(([smtp, imap, crm]) => {
        if (cancelled) return;
        setEnv({
          smtp: { configured: Boolean(smtp.configured), from: smtp.from ?? null },
          imap: { configured: Boolean(imap.configured) },
          crm: { configured: Boolean(crm.configured) },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setEnv({ smtp: { configured: false, from: null }, imap: { configured: false }, crm: { configured: false } });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Hydrate form fields from the saved browser config (passwords stay in password inputs)
  useEffect(() => {
    const cur = saved;
    if (cur.smtp) {
      setSHost(cur.smtp.host);
      setSPort(String(cur.smtp.port));
      setSUser(cur.smtp.user);
      setSPass(cur.smtp.pass);
      setSFrom(cur.smtp.from);
      setSFromName(cur.smtp.fromName);
    }
    if (cur.imap) {
      setIHost(cur.imap.host);
      setIPort(String(cur.imap.port));
      setIUser(cur.imap.user);
      setIPass(cur.imap.pass);
      setIMailbox(cur.imap.mailbox);
    }
    if (cur.crm) setCrmToken(cur.crm.token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), 2200);
  };

  const smtpState = saved.smtp ? "browser" : env?.smtp.configured ? "server" : "none";
  const imapState = saved.imap ? "browser" : env?.imap.configured ? "server" : "none";
  const crmState = saved.crm ? "browser" : env?.crm.configured ? "server" : "none";

  const saveSmtp = () => {
    const next = saveSmtpConfig({
      host: sHost,
      port: Number(sPort) || 587,
      user: sUser,
      pass: sPass,
      from: sFrom,
      fromName: sFromName,
    });
    setSaved(next);
    flash(next.smtp ? "SMTP saved in this browser." : "Add host and From to connect SMTP.");
  };
  const clearSmtp = () => {
    setSaved(saveSmtpConfig(null));
    setSHost(""); setSPort("587"); setSUser(""); setSPass(""); setSFrom(""); setSFromName("");
    flash("SMTP disconnected.");
  };
  const saveImap = () => {
    const next = saveImapConfig({
      host: iHost,
      port: Number(iPort) || 993,
      user: iUser,
      pass: iPass,
      mailbox: iMailbox || "INBOX",
    });
    setSaved(next);
    flash(next.imap ? "IMAP saved in this browser." : "Fill host, user and password to connect IMAP.");
  };
  const clearImap = () => {
    setSaved(saveImapConfig(null));
    setIHost(""); setIPort("993"); setIUser(""); setIPass(""); setIMailbox("INBOX");
    flash("IMAP disconnected.");
  };
  const saveCrm = () => {
    const next = saveCrmConfig({ token: crmToken });
    setSaved(next);
    flash(next.crm ? "HubSpot token saved in this browser." : "Paste a HubSpot private app token first.");
  };
  const clearCrm = () => {
    setSaved(saveCrmConfig(null));
    setCrmToken("");
    flash("HubSpot disconnected.");
  };

  return (
    <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-bold tracking-tight text-ink">Integrations</h2>
      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
        Connect your own mailbox and CRM here — no server setup needed. Credentials are saved only in
        this browser and sent to Salvo&apos;s own API when you click send / sync / push; they are never
        stored server-side. Server env vars (if any) still work as a fallback.
      </p>
      {notice && <p className="mt-2 font-mono text-[11px] font-bold text-emerald-700">{notice}</p>}

      <div className="mt-3 space-y-3">
        {/* ---------------- SMTP ---------------- */}
        <div className="rounded-lg border border-border bg-canvas px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {smtpState === "none" ? (
              <CircleDashed className="h-3.5 w-3.5 text-ink-subtle" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
            )}
            <span className="text-xs font-bold text-ink">Email sending (SMTP)</span>
            <Badge state={smtpState} />
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            Send Email 1 and replies straight from your own mailbox. Gmail: <code className="font-mono">smtp.gmail.com</code> port <code className="font-mono">465</code> with an App Password. Titan: <code className="font-mono">smtp.titan.email</code> port <code className="font-mono">465</code>.
            {env?.smtp.configured && !saved.smtp && env.smtp.from ? ` Server env is sending as ${env.smtp.from}.` : ""}
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <label htmlFor="int-smtp-host" className={labelCls}>SMTP host</label>
              <input id="int-smtp-host" value={sHost} onChange={(e) => setSHost(e.target.value)} placeholder="smtp.gmail.com" className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-smtp-port" className={labelCls}>Port</label>
              <input id="int-smtp-port" value={sPort} onChange={(e) => setSPort(e.target.value)} placeholder="465 / 587" className={inputCls} inputMode="numeric" autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-smtp-user" className={labelCls}>Username</label>
              <input id="int-smtp-user" value={sUser} onChange={(e) => setSUser(e.target.value)} placeholder="you@yourdomain.com" className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-smtp-pass" className={labelCls}>Password / app password</label>
              <input id="int-smtp-pass" type="password" value={sPass} onChange={(e) => setSPass(e.target.value)} placeholder="••••••••" className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-smtp-from" className={labelCls}>From address</label>
              <input id="int-smtp-from" value={sFrom} onChange={(e) => setSFrom(e.target.value)} placeholder="you@yourdomain.com" className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-smtp-name" className={labelCls}>From name (optional)</label>
              <input id="int-smtp-name" value={sFromName} onChange={(e) => setSFromName(e.target.value)} placeholder="Alex" className={inputCls} autoComplete="off" />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={saveSmtp} className="cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90">
              Save SMTP
            </button>
            {saved.smtp && (
              <button type="button" onClick={clearSmtp} className="cursor-pointer rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink">
                Disconnect
              </button>
            )}
          </div>
          {smtpState !== "none" && (
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
              <input
                aria-label="SMTP test recipient"
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="you@yourdomain.com"
                className="w-56 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[11px] text-ink outline-none focus:border-ink"
              />
              <SendViaSmtpButton
                to={testTo.trim() || undefined}
                subject="Salvo SMTP test"
                body="This is a test email sent from Salvo through your SMTP mailbox. If you received it, sending is configured correctly."
                label="Send test email"
                onSent={() => {}}
              />
            </div>
          )}
        </div>

        {/* ---------------- IMAP ---------------- */}
        <div className="rounded-lg border border-border bg-canvas px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {imapState === "none" ? (
              <CircleDashed className="h-3.5 w-3.5 text-ink-subtle" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
            )}
            <span className="text-xs font-bold text-ink">Reply sync (IMAP)</span>
            <Badge state={imapState} />
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            Pull prospect replies from your mailbox into conversation threads (auto-triaged). Gmail: <code className="font-mono">imap.gmail.com</code> port <code className="font-mono">993</code> · Titan: <code className="font-mono">imap.titan.email</code> port <code className="font-mono">993</code>.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <label htmlFor="int-imap-host" className={labelCls}>IMAP host</label>
              <input id="int-imap-host" value={iHost} onChange={(e) => setIHost(e.target.value)} placeholder="imap.gmail.com" className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-imap-port" className={labelCls}>Port</label>
              <input id="int-imap-port" value={iPort} onChange={(e) => setIPort(e.target.value)} placeholder="993" className={inputCls} inputMode="numeric" autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-imap-user" className={labelCls}>Username</label>
              <input id="int-imap-user" value={iUser} onChange={(e) => setIUser(e.target.value)} placeholder="you@yourdomain.com" className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-imap-pass" className={labelCls}>Password / app password</label>
              <input id="int-imap-pass" type="password" value={iPass} onChange={(e) => setIPass(e.target.value)} placeholder="••••••••" className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="int-imap-mailbox" className={labelCls}>Mailbox (optional)</label>
              <input id="int-imap-mailbox" value={iMailbox} onChange={(e) => setIMailbox(e.target.value)} placeholder="INBOX" className={inputCls} autoComplete="off" />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={saveImap} className="cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90">
              Save IMAP
            </button>
            {saved.imap && (
              <button type="button" onClick={clearImap} className="cursor-pointer rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink">
                Disconnect
              </button>
            )}
          </div>
        </div>

        {/* ---------------- HubSpot ---------------- */}
        <div className="rounded-lg border border-border bg-canvas px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {crmState === "none" ? (
              <CircleDashed className="h-3.5 w-3.5 text-ink-subtle" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
            )}
            <span className="text-xs font-bold text-ink">CRM sync (HubSpot)</span>
            <Badge state={crmState} />
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            HubSpot → Settings → Integrations → Private Apps → create an app with scopes{" "}
            <code className="font-mono">crm.objects.contacts.read</code> and{" "}
            <code className="font-mono">crm.objects.contacts.write</code>, then paste its access token here.
          </p>
          <div className="mt-2">
            <label htmlFor="int-crm-token" className={labelCls}>HubSpot private app token</label>
            <input id="int-crm-token" type="password" value={crmToken} onChange={(e) => setCrmToken(e.target.value)} placeholder="pat-na1-…" className={inputCls} autoComplete="off" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={saveCrm} className="cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90">
              Save HubSpot
            </button>
            {saved.crm && (
              <button type="button" onClick={clearCrm} className="cursor-pointer rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink">
                Disconnect
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
