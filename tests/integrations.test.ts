import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import http from "node:http";

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}
const storage = makeStorage();
// @ts-expect-error minimal localStorage shim for node tests
globalThis.window = { localStorage: storage };

const { validateOutboundEmail, sendEmailViaSmtp, smtpConfigured } = await import("../src/lib/email-send.ts");
const {
  mapOutcomeToLeadStatus,
  buildContactProperties,
  pushContactToHubSpot,
  crmConfigured,
} = await import("../src/lib/crm-sync.ts");
const { extractAddressDomain, matchReplies, parseInboundSource } = await import("../src/lib/imap-sync.ts");
const { extractContactLines } = await import("../src/lib/crawler.ts");
const { extractPhoneHints, extractSocialLinks } = await import("../src/lib/contact-extract.ts");
const threads = await import("../src/lib/threads.ts");

// ---------------- email validation ----------------

test("outbound email validation rejects bad input and strips signal markers", () => {
  assert.equal(validateOutboundEmail({ to: "nope", subject: "Hi", body: "x" }).ok, false);
  assert.equal(validateOutboundEmail({ to: "a@b.com", subject: " ", body: "x" }).ok, false);
  assert.equal(validateOutboundEmail({ to: "a@b.com", subject: "Hi", body: "   " }).ok, false);
  assert.equal(
    validateOutboundEmail({ to: "a@b.com", subject: "Hi", body: "Hi [Your Name], quick note" }).ok,
    false,
  );
  const ok = validateOutboundEmail({
    to: "Dana@Acme.com",
    subject: "  Your   estimate   flow ",
    body: "Hi — saw [[sig:1]]call 480.460.7417[[/sig]] for estimates.",
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.to, "dana@acme.com");
    assert.equal(ok.subject, "Your estimate flow");
    assert.equal(ok.body.includes("[[sig:"), false);
    assert.ok(ok.body.includes("call 480.460.7417"));
  }
});

// ---------------- SMTP send against a local mock SMTP server ----------------

test("sendEmailViaSmtp delivers through a real SMTP conversation (mock server)", async () => {
  const received: string[] = [];
  const server = net.createServer((socket) => {
    let inData = false;
    let buffer = "";
    let data = "";
    socket.write("220 localhost ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let idx: number;
      while ((idx = buffer.indexOf("\r\n")) !== -1) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            received.push(data);
            data = "";
            socket.write("250 OK queued\r\n");
          } else {
            data += line + "\r\n";
          }
          continue;
        }
        const cmd = line.toUpperCase();
        if (cmd.startsWith("EHLO") || cmd.startsWith("HELO")) {
          socket.write("250-localhost\r\n250 OK\r\n");
        } else if (cmd.startsWith("MAIL FROM") || cmd.startsWith("RCPT TO")) {
          socket.write("250 OK\r\n");
        } else if (cmd.startsWith("DATA")) {
          inData = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (cmd.startsWith("QUIT")) {
          socket.write("221 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 OK\r\n");
        }
      }
    });
  });
  await new Promise<void>((res) => server.listen(0, "127.0.0.1", res));
  const port = (server.address() as net.AddressInfo).port;

  delete process.env.SMTP_HOST;
  assert.equal(smtpConfigured(), false);
  const unconfigured = await sendEmailViaSmtp({ to: "dana@acme.com", subject: "Hi", body: "Hello" });
  assert.equal(unconfigured.ok, false);
  if (!unconfigured.ok) assert.equal(unconfigured.code, "unconfigured");

  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(port);
  process.env.SMTP_FROM = "founder@salvo.test";
  process.env.SMTP_FROM_NAME = "Alex";
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  assert.equal(smtpConfigured(), true);

  const res = await sendEmailViaSmtp({
    to: "dana@acme.com",
    subject: "Your estimate request flow",
    body: "Hi — saw [[sig:1]]call 480.460.7417[[/sig]] for estimates. Worth a look?",
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(received.length, 1);
  assert.ok(received[0].includes("To: dana@acme.com") || received[0].includes("dana@acme.com"));
  assert.ok(received[0].includes("Your estimate request flow"));
  assert.ok(!received[0].includes("[[sig:"));
  assert.ok(received[0].includes("call 480.460.7417"));

  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_FROM;
  delete process.env.SMTP_FROM_NAME;
  await new Promise<void>((res) => server.close(() => res()));
});

// ---------------- CRM sync (HubSpot) against a mock HubSpot API ----------------

test("HubSpot mapping: outcome → lead status and contact properties", () => {
  assert.equal(mapOutcomeToLeadStatus("contacted"), "ATTEMPTED_TO_CONTACT");
  assert.equal(mapOutcomeToLeadStatus("replied"), "CONNECTED");
  assert.equal(mapOutcomeToLeadStatus("meeting"), "IN_PROGRESS");
  assert.equal(mapOutcomeToLeadStatus("won"), "OPEN_DEAL");
  assert.equal(mapOutcomeToLeadStatus("lost"), "UNQUALIFIED");
  assert.equal(mapOutcomeToLeadStatus("none"), "NEW");

  const props = buildContactProperties({
    contact: {
      domain: "acme.com",
      companyName: "Acme Plumbing",
      email: "Dana@Acme.com",
      name: "Dana Ruiz",
      title: "Owner",
      phone: "480-460-7417",
    },
    outcome: "replied",
    angle: "default",
    icpScore: 82,
    verdict: "contact",
    note: "Estimate flow gap",
  });
  assert.equal(props.email, "dana@acme.com");
  assert.equal(props.firstname, "Dana");
  assert.equal(props.lastname, "Ruiz");
  assert.equal(props.company, "Acme Plumbing");
  assert.equal(props.website, "https://acme.com");
  assert.equal(props.hs_lead_status, "CONNECTED");
  assert.ok(props.description.includes("score: 82/100"));
  assert.ok(props.description.includes("outcome: replied"));
});

test("pushContactToHubSpot creates then updates via a mock HubSpot API", async () => {
  const calls: Array<{ method: string; url: string; body: string }> = [];
  let existingId: string | null = null;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls.push({ method: req.method || "", url: req.url || "", body });
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/crm/v3/objects/contacts/search") {
        res.end(JSON.stringify({ results: existingId ? [{ id: existingId }] : [] }));
      } else if (req.url === "/crm/v3/objects/contacts" && req.method === "POST") {
        existingId = "hub-1";
        res.end(JSON.stringify({ id: "hub-1" }));
      } else if (req.url === "/crm/v3/objects/contacts" && req.method === "POST") {
        existingId = "hub-1";
        res.end(JSON.stringify({ id: "hub-1" }));
      } else if (req.url === "/crm/v3/objects/contacts/hub-1" && req.method === "PATCH") {
        res.end(JSON.stringify({ id: "hub-1" }));
      } else {
        res.statusCode = 404;
        res.end(JSON.stringify({ message: "not found" }));
      }
    });
  });
  await new Promise<void>((res) => server.listen(0, "127.0.0.1", res));
  const port = (server.address() as net.AddressInfo).port;

  delete process.env.HUBSPOT_ACCESS_TOKEN;
  assert.equal(crmConfigured(), false);
  const unconf = await pushContactToHubSpot({
    contact: { domain: "acme.com", companyName: "Acme", email: "dana@acme.com" },
    outcome: "contacted",
  });
  assert.equal(unconf.ok, false);
  if (!unconf.ok) assert.equal(unconf.code, "unconfigured");

  process.env.HUBSPOT_ACCESS_TOKEN = "pat-test";
  process.env.HUBSPOT_API_BASE = `http://127.0.0.1:${port}`;
  const created = await pushContactToHubSpot({
    contact: { domain: "acme.com", companyName: "Acme", email: "dana@acme.com" },
    outcome: "contacted",
  });
  assert.equal(created.ok, true, JSON.stringify(created));
  if (created.ok) {
    assert.equal(created.action, "created");
    assert.equal(created.contactId, "hub-1");
  }
  const updated = await pushContactToHubSpot({
    contact: { domain: "acme.com", companyName: "Acme", email: "dana@acme.com" },
    outcome: "replied",
  });
  assert.equal(updated.ok, true);
  if (updated.ok) assert.equal(updated.action, "updated");
  assert.ok(calls.some((c) => c.method === "POST" && c.url === "/crm/v3/objects/contacts"));
  assert.ok(calls.some((c) => c.method === "PATCH" && c.url === "/crm/v3/objects/contacts/hub-1"));

  delete process.env.HUBSPOT_ACCESS_TOKEN;
  delete process.env.HUBSPOT_API_BASE;
  await new Promise<void>((res) => server.close(() => res()));
});

// ---------------- IMAP reply matching + parsing ----------------

test("IMAP helpers match sender domains (incl. subdomains) and parse raw messages", async () => {
  assert.equal(extractAddressDomain("Dana Ruiz <dana@acme.com>"), "acme.com");
  assert.equal(extractAddressDomain("mailer@mail.acme.com"), "mail.acme.com");
  assert.equal(extractAddressDomain("not an address"), "");

  const msgs = [
    { from: "dana@acme.com", id: 1 },
    { from: "someone@mail.acme.com", id: 2 },
    { from: "random@other.com", id: 3 },
    { from: "x@notacme.com", id: 4 },
  ];
  const matched = matchReplies(msgs, ["acme.com"]).map((m) => m.id);
  assert.deepEqual(matched, [1, 2]);

  const raw = [
    "From: Dana Ruiz <dana@acme.com>",
    "To: founder@salvo.test",
    "Subject: Re: Your estimate request flow",
    "Message-ID: <abc123@acme.com>",
    "Date: Mon, 21 Dec 2026 09:00:00 +0000",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Interested — how much does it cost?",
  ].join("\r\n");
  const parsed = await parseInboundSource(raw);
  assert.ok(parsed);
  assert.equal(parsed?.externalId, "<abc123@acme.com>");
  assert.equal(parsed?.domain, "acme.com");
  assert.equal(parsed?.from, "dana@acme.com");
  assert.equal(parsed?.subject, "Re: Your estimate request flow");
  assert.ok(parsed?.text.includes("Interested — how much does it cost?"));
});

test("recordInboundReply dedupes by externalId (IMAP Message-ID)", () => {
  storage.clear();
  const first = threads.recordInboundReply("acme.com", "Hello there", { externalId: "<m1@acme.com>" });
  assert.ok(first);
  assert.equal(first?.externalId, "<m1@acme.com>");
  const dup = threads.recordInboundReply("acme.com", "Hello there", { externalId: "<m1@acme.com>" });
  assert.equal(dup, null);
  const other = threads.recordInboundReply("acme.com", "Second message", { externalId: "<m2@acme.com>" });
  assert.ok(other);
  assert.equal(threads.getThread("acme.com").length, 2);
});

// ---------------- site enrichment: socials + phones ----------------

test("crawler extracts social links and phones; client hints extract them from crawled text", () => {
  const html = `
    <html><body>
      <a href="tel:+14804607417">Call us</a>
      <a href="https://www.linkedin.com/company/cooper-climate-control/">LinkedIn</a>
      <a href="https://instagram.com/cooperclimate/">IG</a>
      <a href="https://www.linkedin.com/company/cooper-climate-control">dupe</a>
      <p>Office: (623) 738-0693</p>
    </body></html>`;
  const lines = extractContactLines(html);
  assert.ok(lines.some((l) => l.startsWith("Social:") && l.includes("linkedin.com/company/cooper-climate-control") && l.includes("instagram.com/cooperclimate")));
  assert.ok(lines.some((l) => l.startsWith("Phone:") && l.includes("+14804607417")));
  // duplicate social link collapsed
  const socialLine = lines.find((l) => l.startsWith("Social:")) ?? "";
  assert.equal(socialLine.split("linkedin.com/company/cooper-climate-control").length - 1, 1);

  const row = {
    id: "r1",
    domain: "acme.com",
    companyName: "Acme",
    crawledContextText:
      "Call (480) 460-7417 or +1 623-738-0693. Social: https://www.linkedin.com/company/acme-hvac · https://instagram.com/acmehvac",
  } as never;
  const phones = extractPhoneHints(row);
  assert.ok(phones.includes("(480) 460-7417"));
  assert.ok(phones.some((p) => p.includes("623-738-0693")));
  const socials = extractSocialLinks(row);
  assert.deepEqual(socials, ["https://www.linkedin.com/company/acme-hvac", "https://instagram.com/acmehvac"]);
});

// ---------------- per-request credential overrides (Settings → Integrations) ----------------

test("resolveSmtpConfig / resolveImapConfig / resolveCrmToken: browser override beats env, env is fallback", async () => {
  const { resolveSmtpConfig } = await import("../src/lib/email-send.ts");
  const { resolveImapConfig } = await import("../src/lib/imap-sync.ts");
  const { resolveCrmToken } = await import("../src/lib/crm-sync.ts");

  // clear env
  for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_FROM", "SMTP_USER", "SMTP_PASS", "SMTP_FROM_NAME", "IMAP_HOST", "IMAP_USER", "IMAP_PASS", "HUBSPOT_ACCESS_TOKEN"]) delete process.env[k];

  // override only
  const smtp = resolveSmtpConfig({ host: "smtp.gmail.com", port: "465", user: "me@gmail.com", pass: "app-pass", from: "me@gmail.com", fromName: "Irham" });
  assert.equal(smtp?.host, "smtp.gmail.com");
  assert.equal(smtp?.port, 465);
  assert.equal(smtp?.secure, true);
  assert.equal(smtp?.fromName, "Irham");
  assert.equal(resolveSmtpConfig({ host: "smtp.x.com" }), null, "from is required");
  assert.equal(resolveSmtpConfig({ host: "smtp.x.com", from: "not-an-email" }), null);

  // env fallback + override precedence
  process.env.SMTP_HOST = "env.smtp.test";
  process.env.SMTP_FROM = "env@test.dev";
  assert.equal(resolveSmtpConfig(null)?.host, "env.smtp.test");
  assert.equal(resolveSmtpConfig({ host: "user.smtp.test", from: "user@test.dev" })?.host, "user.smtp.test");
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_FROM;

  // imap
  const imap = resolveImapConfig({ host: "imap.gmail.com", port: 993, user: "me@gmail.com", pass: "p", mailbox: "" });
  assert.equal(imap?.host, "imap.gmail.com");
  assert.equal(imap?.mailbox, "INBOX");
  assert.equal(resolveImapConfig({ host: "imap.x.com", user: "u" }), null, "password required");
  process.env.IMAP_HOST = "env.imap.test";
  process.env.IMAP_USER = "env-user";
  process.env.IMAP_PASS = "env-pass";
  assert.equal(resolveImapConfig(null)?.host, "env.imap.test");
  assert.equal(resolveImapConfig({ host: "user.imap.test", user: "u", pass: "p" })?.host, "user.imap.test");
  delete process.env.IMAP_HOST; delete process.env.IMAP_USER; delete process.env.IMAP_PASS;

  // crm token
  assert.equal(resolveCrmToken(null), "");
  assert.equal(resolveCrmToken({ token: " pat-user " }), "pat-user");
  process.env.HUBSPOT_ACCESS_TOKEN = "pat-env";
  assert.equal(resolveCrmToken(null), "pat-env");
  assert.equal(resolveCrmToken({ token: "pat-user" }), "pat-user");
  delete process.env.HUBSPOT_ACCESS_TOKEN;
});

test("integrations store saves, sanitizes, and clears browser credentials", async () => {
  storage.clear();
  const store = await import("../src/lib/integrations-store.ts");
  assert.deepEqual(store.loadIntegrations(), {});

  store.saveSmtpConfig({ host: " smtp.gmail.com ", port: "465", user: "me@gmail.com", pass: "pw", from: "me@gmail.com", fromName: " Irham " });
  store.saveImapConfig({ host: "imap.gmail.com", port: 993, user: "me@gmail.com", pass: "pw", mailbox: "" });
  store.saveCrmConfig({ token: "pat-123" });
  const loaded = store.loadIntegrations();
  assert.equal(loaded.smtp?.host, "smtp.gmail.com");
  assert.equal(loaded.smtp?.port, 465);
  assert.equal(loaded.smtp?.secure, true);
  assert.equal(loaded.smtp?.fromName, "Irham");
  assert.equal(loaded.imap?.mailbox, "INBOX");
  assert.equal(loaded.crm?.token, "pat-123");
  assert.equal(store.smtpPayload()?.host, "smtp.gmail.com");
  assert.equal(store.imapPayload()?.host, "imap.gmail.com");
  assert.equal(store.crmPayload()?.token, "pat-123");

  // missing required fields are dropped on load
  storage.setItem(store.INTEGRATIONS_STORAGE_KEY, JSON.stringify({ smtp: { host: "x" }, imap: { host: "y", user: "u" }, crm: { token: "  " } }));
  assert.deepEqual(store.loadIntegrations(), {});

  store.saveSmtpConfig(null);
  assert.equal(store.smtpPayload(), undefined);
  store.clearAllIntegrations();
  assert.deepEqual(store.loadIntegrations(), {});
});
