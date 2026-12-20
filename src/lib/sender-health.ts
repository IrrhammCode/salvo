/**
 * Sender-domain health: checks MX, SPF, DKIM and DMARC via DNS-over-HTTPS and
 * turns the records into a plain-language readiness checklist. Based on Google
 * & Yahoo sender guidelines (SPF/DKIM/DMARC, <0.3% spam complaints) and 2026
 * cold-email benchmarks (bounce <2%, warmup ramp, daily caps).
 */

export interface DnsAnswer {
  name: string;
  type: number;
  TTL?: number;
  data: string;
}

export interface DohResponse {
  Status: number;
  Answer?: DnsAnswer[];
}

export interface SenderHealthCheck {
  id: "mx" | "spf" | "dkim" | "dmarc";
  label: string;
  passed: boolean;
  detail: string;
}

export interface SenderHealthResult {
  domain: string;
  mx: string[];
  spf: { found: boolean; record: string | null; softfail: boolean };
  dkim: { found: boolean; selector: string | null; checkedSelectors: string[] };
  dmarc: { found: boolean; record: string | null; policy: "none" | "quarantine" | "reject" | null };
  checks: SenderHealthCheck[];
  verdict: "ready" | "needs-work";
  recommendations: string[];
}

export const WARMUP_GUIDE: string[] = [
  "Warmup ramp: 10–15 cold emails/day in week 1 on a new mailbox, 20–25 in week 2, then 30–40/day max.",
  "Send Tue–Thu, 10am–2pm the prospect's local time — skip weekends and Friday afternoon.",
  "Keep hard bounces under 2% — pause and re-check addresses if the rate climbs.",
  "Keep spam complaints under 0.3% (aim under 0.1%) — Gmail enforces this threshold.",
  "Send from a separate subdomain (e.g. outbound.yourdomain.com) so cold outreach never risks your main domain.",
  "Honor every opt-out immediately — Salvo suppresses the domain so it is never drafted again.",
];

const COMMON_DKIM_SELECTORS = [
  "google",
  "selector1",
  "selector2",
  "s1",
  "s2",
  "zoho",
  "titan",
  "resend",
  "sendgrid",
  "default",
  "mail",
  "dkim",
  "k1",
];

/** Strip the surrounding quotes DoH wraps around TXT data and join split segments. */
export function parseDohTxtRecords(json: DohResponse): string[] {
  const answers = Array.isArray(json?.Answer) ? json.Answer : [];
  const out: string[] = [];
  for (const a of answers) {
    if (a.type !== 16 || typeof a.data !== "string") continue;
    const text = a.data
      .replace(/^"|"$/g, "")
      .replace(/"\s+"/g, "")
      .trim();
    if (text) out.push(text);
  }
  return out;
}

/** Extract MX hostnames sorted by priority (lower number first). */
export function parseDohMxRecords(json: DohResponse): string[] {
  const answers = Array.isArray(json?.Answer) ? json.Answer : [];
  const parsed: Array<{ priority: number; host: string }> = [];
  for (const a of answers) {
    if (a.type !== 15 || typeof a.data !== "string") continue;
    const match = a.data.trim().match(/^(\d+)\s+(.+?)\.?$/);
    if (!match) continue;
    parsed.push({ priority: Number(match[1]), host: match[2].toLowerCase() });
  }
  return parsed.sort((a, b) => a.priority - b.priority).map((p) => p.host);
}

export function evaluateSenderDns(input: {
  domain: string;
  spfRecords: string[];
  dmarcRecords: string[];
  mxHosts: string[];
  dkimSelectors: string[];
  checkedSelectors: string[];
}): SenderHealthResult {
  const domain = input.domain.toLowerCase();
  const spfRecord = input.spfRecords.find((r) => /^v=spf1\b/i.test(r)) ?? null;
  const spfSoftfail = Boolean(spfRecord && /~all\s*$/i.test(spfRecord));
  const dmarcRecord = input.dmarcRecords.find((r) => /^v=DMARC1\b/i.test(r)) ?? null;
  const policyMatch = dmarcRecord?.match(/\bp\s*=\s*(none|quarantine|reject)\b/i);
  const policy = policyMatch
    ? (policyMatch[1].toLowerCase() as "none" | "quarantine" | "reject")
    : null;
  const selector = input.dkimSelectors[0] ?? null;

  const checks: SenderHealthCheck[] = [
    {
      id: "mx",
      label: "MX records",
      passed: input.mxHosts.length > 0,
      detail:
        input.mxHosts.length > 0
          ? `Mail is accepted via ${input.mxHosts.slice(0, 2).join(", ")}${input.mxHosts.length > 2 ? ` (+${input.mxHosts.length - 2})` : ""}`
          : "No MX records — this domain cannot receive replies. Check the domain spelling.",
    },
    {
      id: "spf",
      label: "SPF",
      passed: Boolean(spfRecord),
      detail: spfRecord
        ? `Found: ${spfRecord.slice(0, 80)}${spfRecord.length > 80 ? "…" : ""}${spfSoftfail ? " (softfail ~all — consider -all once verified)" : ""}`
        : "No v=spf1 TXT record — add one that includes your sending tool, ending in -all.",
    },
    {
      id: "dkim",
      label: "DKIM",
      passed: Boolean(selector),
      detail: selector
        ? `Signing key found at ${selector}._domainkey.${domain}`
        : `No key at common selectors (${input.checkedSelectors.join(", ") || "none"}) — copy the selector from your email provider and re-check.`,
    },
    {
      id: "dmarc",
      label: "DMARC",
      passed: Boolean(dmarcRecord),
      detail: dmarcRecord
        ? `Found with policy p=${policy ?? "unknown"}${policy === "none" ? " — tighten to quarantine/reject after monitoring" : ""}`
        : `No TXT record at _dmarc.${domain} — start with "v=DMARC1; p=none; rua=mailto:you@${domain}" and tighten later.`,
    },
  ];

  const recommendations: string[] = [];
  if (!checks[0].passed) recommendations.push("Fix MX first — replies cannot reach a domain with no mail server.");
  if (!spfRecord) recommendations.push("Add an SPF TXT record at the root domain (v=spf1 include:… -all).");
  else if (spfSoftfail) recommendations.push("Once SPF is confirmed working, tighten ~all to -all.");
  if (!selector) recommendations.push("DKIM: open your mail provider's DNS settings, find the DKIM selector (Google Workspace: google, Microsoft 365: selector1) and re-check.");
  if (!dmarcRecord) recommendations.push("Add DMARC reporting (v=DMARC1; p=none) so Gmail/Yahoo see a policy.");
  else if (policy === "none") recommendations.push("After 1–2 weeks of DMARC reports, move the policy to p=quarantine or p=reject.");

  const verdict = checks.every((c) => c.passed) ? "ready" : "needs-work";
  return {
    domain,
    mx: input.mxHosts,
    spf: { found: Boolean(spfRecord), record: spfRecord, softfail: spfSoftfail },
    dkim: { found: Boolean(selector), selector, checkedSelectors: input.checkedSelectors },
    dmarc: { found: Boolean(dmarcRecord), record: dmarcRecord, policy },
    checks,
    verdict,
    recommendations,
  };
}

async function dohQuery(name: string, type: "TXT" | "MX"): Promise<DohResponse | null> {
  const endpoints = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
  ];
  for (const url of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(url, {
        headers: { accept: "application/dns-json" },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as DohResponse;
      if (json && typeof json.Status === "number") return json;
    } catch {
      // try next resolver
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function checkSenderDomain(domain: string, selector?: string): Promise<SenderHealthResult> {
  const cleanDomain = domain.toLowerCase().replace(/^www\./, "");
  const explicit = (selector || "").trim().toLowerCase();
  const selectors = explicit ? [explicit] : COMMON_DKIM_SELECTORS;

  const [mxJson, spfJson, dmarcJson, ...dkimJsons] = await Promise.all([
    dohQuery(cleanDomain, "MX"),
    dohQuery(cleanDomain, "TXT"),
    dohQuery(`_dmarc.${cleanDomain}`, "TXT"),
    ...selectors.map((sel) => dohQuery(`${sel}._domainkey.${cleanDomain}`, "TXT")),
  ]);

  const mxHosts = mxJson ? parseDohMxRecords(mxJson) : [];
  const spfRecords = spfJson ? parseDohTxtRecords(spfJson) : [];
  const dmarcRecords = dmarcJson ? parseDohTxtRecords(dmarcJson) : [];
  const dkimSelectors: string[] = [];
  dkimJsons.forEach((json, i) => {
    if (!json) return;
    const txt = parseDohTxtRecords(json);
    if (txt.some((t) => /v=DKIM1|(^|;)\s*p=/i.test(t))) {
      dkimSelectors.push(selectors[i]);
    }
  });

  return evaluateSenderDns({
    domain: cleanDomain,
    spfRecords,
    dmarcRecords,
    mxHosts,
    dkimSelectors,
    checkedSelectors: selectors,
  });
}

/** Look up MX hosts for a domain (used by the contact-email bounce pre-check). */
export async function lookupMx(domain: string): Promise<{ mxHosts: string[]; reachable: boolean }> {
  const clean = domain.toLowerCase().replace(/^www\./, "").trim();
  if (!clean) return { mxHosts: [], reachable: false };
  const json = await dohQuery(clean, "MX");
  if (!json) return { mxHosts: [], reachable: false };
  return { mxHosts: parseDohMxRecords(json), reachable: true };
}
