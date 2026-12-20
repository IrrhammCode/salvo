import { normalizeDomainInput, parseDomainList } from "./domains.ts";
import type { CrawledPage, CrawlResult, CrawlSourceType } from "./types.ts";

export { normalizeDomainInput, parseDomainList };

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const HOMEPAGE_TIMEOUT_MS = 2000;
const SUBPAGE_TIMEOUT_MS = 1600;
const TOTAL_CRAWL_BUDGET_MS = 3000;
const MIN_SUBPAGE_BUDGET_MS = 500;
const MAX_SUBPAGES = 2;

const BLOCK_SIGNATURES = [
  /just a moment\.\.\./i,
  /attention required!\s*\|\s*cloudflare/i,
  /cf-browser-verification/i,
  /checking your browser before accessing/i,
  /verify you are human/i,
  /access denied\s*\|/i,
  /enable javascript and cookies to continue/i,
  /datadome/i,
  /perimeterx/i,
  /incapsula incident id/i,
];

export function guessCompanyName(domain: string, pageTitle?: string): string {
  if (pageTitle) {
    const cleaned = pageTitle.split(/[|\-–—·:]/)[0]?.trim();
    if (cleaned && cleaned.length >= 2 && cleaned.length <= 42) {
      return cleaned;
    }
  }
  const stem = domain.split(".")[0] || domain;
  return stem
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code >= 32 && code < 127
        ? String.fromCharCode(code)
        : " ";
    })
    .replace(/&[a-z]+;/gi, " ");
}

export function extractTitleAndMeta(html: string): { title: string; description: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = titleMatch
    ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim()
    : "";

  const ogTitleMatch = html.match(
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i,
  );
  if (!title && ogTitleMatch) {
    const ogTitle = decodeHtmlEntities(ogTitleMatch[1]).replace(/\s+/g, " ").trim();
    if (ogTitle) title = ogTitle;
  }

  const descMatch =
    html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i,
    ) ||
    html.match(
      /<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["'][^>]*>/i,
    ) ||
    html.match(
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i,
    );

  const description = descMatch
    ? decodeHtmlEntities(descMatch[1]).replace(/\s+/g, " ").trim()
    : "";

  return { title, description };
}

/**
 * Pull public contact signals out of raw HTML: social profile links and phone
 * numbers (tel: links + common US formats). Returned as compact lines so the
 * model and the contact card can use them without sending raw HTML around.
 */
export function extractContactLines(html: string): string[] {
  const lines: string[] = [];
  const socials = new Set<string>();
  const socialRe =
    /https?:\/\/(?:www\.)?(linkedin\.com\/(?:company|in|school)\/[A-Za-z0-9_%.-]+|instagram\.com\/[A-Za-z0-9_.]+|facebook\.com\/[A-Za-z0-9_.-]+|(?:twitter|x)\.com\/[A-Za-z0-9_]+|tiktok\.com\/@[A-Za-z0-9_.]+|tiktok\.com\/@[A-Za-z0-9_.]+|youtube\.com\/(?:@|c\/|channel\/)[A-Za-z0-9_-]+)/gi;
  for (const m of html.matchAll(socialRe)) {
    socials.add(m[0].replace(/\/$/, "").replace(/^http:/, "https:"));
    if (socials.size >= 6) break;
  }
  if (socials.size > 0) lines.push(`Social: ${Array.from(socials).join(" · ")}`);

  const phones = new Set<string>();
  for (const m of html.matchAll(/href=["']tel:([+0-9().\-\s]{7,20})["']/gi)) {
    const p = m[1].trim().replace(/\s+/g, " ");
    if (p.replace(/\D/g, "").length >= 7) phones.add(p);
  }
  if (phones.size === 0) {
    const visible = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ");
    for (const m of visible.matchAll(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g)) {
      phones.add(m[0].trim());
      if (phones.size >= 3) break;
    }
  }
  if (phones.size > 0) lines.push(`Phone: ${Array.from(phones).slice(0, 3).join(" · ")}`);
  return lines;
}

export function htmlToCleanText(html: string, maxChars: number): string {
  const { title, description } = extractTitleAndMeta(html);

  const headings: string[] = [];
  const headingRegex = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let match: RegExpExecArray | null;
  while ((match = headingRegex.exec(html)) !== null && headings.length < 14) {
    const clean = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length >= 4 && clean.length <= 160 && !headings.includes(clean)) {
      headings.push(clean);
    }
  }

  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, " ")
    .replace(/<(header|footer|nav)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|tr|section|article|h[1-6]|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const bodyLines = decodeHtmlEntities(stripped)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 18)
    .slice(0, 60);

  const parts: string[] = [];
  if (title) parts.push(`Title: ${title}`);
  if (description) parts.push(`Meta: ${description}`);
  for (const line of extractContactLines(html)) parts.push(line);

  // Structured data (JSON-LD): surface business name, description, contact, address, offers.
  try {
    const ldRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    const ldFacts: string[] = [];
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null && ldFacts.length < 12) {
      try {
        const parsed = JSON.parse(ldMatch[1].trim()) as unknown;
        const queue: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
        while (queue.length > 0 && ldFacts.length < 12) {
          const node = queue.shift();
          if (!node || typeof node !== "object") continue;
          const rec = node as Record<string, unknown>;
          if (Array.isArray(rec["@graph"])) queue.push(...rec["@graph"]);
          for (const key of ["name", "description", "telephone", "email"]) {
            const v = rec[key];
            if (typeof v === "string" && v.trim().length >= 3 && v.trim().length <= 140) {
              ldFacts.push(`${key}: ${v.trim()}`);
            }
          }
          const addr = rec.address;
          if (addr && typeof addr === "object") {
            const a = addr as Record<string, unknown>;
            const partsAddr = ["streetAddress", "addressLocality", "addressRegion", "postalCode"]
              .map((k) => (typeof a[k] === "string" ? a[k] : ""))
              .filter(Boolean);
            if (partsAddr.length > 0) ldFacts.push(`address: ${partsAddr.join(", ")}`);
          }
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }
    if (ldFacts.length > 0) {
      parts.push(`Structured data: ${Array.from(new Set(ldFacts)).join(" · ").slice(0, 400)}`);
    }
  } catch {
    // Ignore structured data errors
  }

  if (headings.length > 0) parts.push(`Headings: ${headings.join(" | ")}`);
  if (bodyLines.length > 0) parts.push(`Body:\n${bodyLines.join("\n")}`);

  const joined = parts.join("\n").trim();
  if (joined.length <= maxChars) return joined;
  // Cut at a word/line boundary so excerpts (and quotes the model copies from
  // them) never end mid-word.
  const cut = joined.slice(0, maxChars);
  const lastBreak = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" "));
  return (lastBreak > maxChars * 0.6 ? cut.slice(0, lastBreak) : cut).trim();
}

interface CandidateSubpage {
  url: string;
  source: CrawlSourceType;
  priority: number;
}

export function discoverSubpages(html: string, baseUrl: string): CandidateSubpage[] {
  let origin: string;
  let baseHost: string;
  try {
    const parsed = new URL(baseUrl);
    origin = parsed.origin;
    baseHost = parsed.hostname.replace(/^www\./, "");
  } catch {
    return [];
  }

  const hrefRegex = /href=["']([^"'#]+)["']/gi;
  const found = new Map<CrawlSourceType, CandidateSubpage>();
  let match: RegExpExecArray | null;

  while ((match = hrefRegex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    if (
      !rawHref ||
      rawHref.startsWith("mailto:") ||
      rawHref.startsWith("tel:") ||
      rawHref.startsWith("javascript:")
    ) {
      continue;
    }

    let resolved: URL;
    try {
      resolved = new URL(rawHref, origin);
    } catch {
      continue;
    }

    const host = resolved.hostname.replace(/^www\./, "");
    if (host !== baseHost) continue;

    const pathname = resolved.pathname.toLowerCase();
    if (pathname === "/" || pathname.length > 70) continue;
    if (/\.(pdf|png|jpg|jpeg|svg|webp|zip|xml|json|css|js)$/i.test(pathname)) {
      continue;
    }

    let source: CrawlSourceType | null = null;
    let priority = 0;

    if (/^\/(pricing|plans|packages)\b/.test(pathname)) {
      source = "pricing";
      priority = 100;
    } else if (/^\/(careers|jobs|hiring|join-us)\b/.test(pathname)) {
      source = "careers";
      priority = 90;
    } else if (/^\/(services|commercial|residential|solutions|products)\b/.test(pathname)) {
      source = "services";
      priority = 85;
    } else if (/^\/(blog|changelog|news|updates|customers)\b/.test(pathname)) {
      source = "blog";
      priority = 70;
    } else if (/^\/(about|about-us|company|team|contact)\b/.test(pathname)) {
      source = "about";
      priority = 60;
    }

    if (source && !found.has(source)) {
      found.set(source, {
        url: `${resolved.origin}${resolved.pathname}`,
        source,
        priority,
      });
    }
  }

  return Array.from(found.values())
    .sort((a, b) => b.priority - a.priority)
    .slice(0, MAX_SUBPAGES);
}

async function fetchHtml(
  url: string,
  timeoutMs: number,
): Promise<{
  ok: boolean;
  status: number;
  finalUrl: string;
  html: string;
  blockedReason?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
    });

    // Re-validate final redirect destination against SSRF guard
    const finalUrl = res.url || url;
    if (!normalizeDomainInput(finalUrl)) {
      return {
        ok: false,
        status: res.status,
        finalUrl,
        html: "",
        blockedReason: "Redirected to a disallowed host",
      };
    }

    const contentType = res.headers.get("content-type") || "";
    if (res.status === 403 || res.status === 429 || res.status === 401) {
      return {
        ok: false,
        status: res.status,
        finalUrl,
        html: "",
        blockedReason: `Bot protection or access denied (HTTP ${res.status})`,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        finalUrl,
        html: "",
        blockedReason: `Site returned HTTP ${res.status}`,
      };
    }

    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return {
        ok: false,
        status: res.status,
        finalUrl,
        html: "",
        blockedReason: `Non-HTML response (${contentType || "unknown"})`,
      };
    }

    const reader = res.body?.getReader();
    if (!reader) {
      const html = await res.text();
      return { ok: true, status: res.status, finalUrl, html };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    const maxBytes = 220_000;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        chunks.push(value);
        totalBytes += value.byteLength;
        if (totalBytes >= maxBytes) {
          controller.abort();
          break;
        }
      }
    } catch {
      // Truncating intentionally after maxBytes is expected
    } finally {
      reader.releaseLock();
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    let charset = "utf-8";
    const headerCharset = contentType.match(/charset=["']?([a-z0-9_-]+)/i);
    if (headerCharset) charset = headerCharset[1].toLowerCase();
    else {
      const head = new TextDecoder("latin1").decode(merged.slice(0, 2048));
      const metaCharset =
        head.match(/<meta[^>]+charset=["']?([a-z0-9_-]+)/i) ||
        head.match(/<meta[^>]+content=["'][^"']*charset=([a-z0-9_-]+)/i);
      if (metaCharset) charset = metaCharset[1].toLowerCase();
    }
    let html: string;
    try {
      html = new TextDecoder(charset, { fatal: false }).decode(merged);
    } catch {
      html = new TextDecoder("utf-8", { fatal: false }).decode(merged);
    }

    if (BLOCK_SIGNATURES.some((rx) => rx.test(html.slice(0, 12_000)))) {
      return {
        ok: false,
        status: res.status,
        finalUrl,
        html: "",
        blockedReason: "Blocked by bot/challenge wall (Cloudflare/WAF)",
      };
    }

    return {
      ok: true,
      status: res.status,
      finalUrl,
      html,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      status: 0,
      finalUrl: url,
      html: "",
      blockedReason: isAbort
        ? `Timed out after ${(timeoutMs / 1000).toFixed(1)}s`
        : err instanceof Error
          ? `Connection failed (${err.message.slice(0, 70)})`
          : "Network fetch failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

const WWW_HEDGE_MS = 900;

type HomeFetchResult = Awaited<ReturnType<typeof fetchHtml>>;

async function fetchHomepageResilient(
  domain: string,
  startedAt: number,
): Promise<HomeFetchResult> {
  if (domain.startsWith("www.")) {
    return fetchHtml(`https://${domain}`, HOMEPAGE_TIMEOUT_MS);
  }
  const apexUrl = `https://${domain}`;
  const wwwUrl = `https://www.${domain}`;

  return new Promise<HomeFetchResult>((resolve) => {
    let settled = false;
    let wwwStarted = false;
    let apexResult: HomeFetchResult | null = null;
    let wwwResult: HomeFetchResult | null = null;
    let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (r: HomeFetchResult) => {
      if (settled) return;
      settled = true;
      if (hedgeTimer) clearTimeout(hedgeTimer);
      resolve(r);
    };

    const maybeFinishBothFailed = () => {
      // Prefer the apex failure reason (more representative of the domain itself)
      if (apexFailed() && wwwResult && !wwwResult.ok) {
        finish(apexResult ?? wwwResult);
      }
    };
    const apexFailed = () => Boolean(apexResult && !apexResult.ok);

    const startWww = () => {
      if (wwwStarted || settled) return;
      wwwStarted = true;
      const remaining = Math.max(
        800,
        TOTAL_CRAWL_BUDGET_MS - Math.round(performance.now() - startedAt),
      );
      const wwwTimeout = Math.min(HOMEPAGE_TIMEOUT_MS + 400, remaining);
      fetchHtml(wwwUrl, wwwTimeout).then((r) => {
        wwwResult = r;
        if (r.ok) finish(r);
        else maybeFinishBothFailed();
      });
    };

    hedgeTimer = setTimeout(startWww, WWW_HEDGE_MS);

    fetchHtml(apexUrl, HOMEPAGE_TIMEOUT_MS).then((r) => {
      apexResult = r;
      if (r.ok) {
        finish(r);
        return;
      }
      // Immediate failure (DNS/TLS/HTTP error): try www right away
      if (!wwwStarted) {
        if (hedgeTimer) clearTimeout(hedgeTimer);
        startWww();
      } else {
        maybeFinishBothFailed();
      }
    });
  });
}

export async function crawlDomain(rawDomain: string): Promise<CrawlResult> {
  const startedAt = performance.now();
  const domain = normalizeDomainInput(rawDomain);

  if (!domain) {
    return {
      domain: rawDomain.trim(),
      normalizedUrl: "",
      status: "error",
      errorReason: "Invalid or disallowed domain",
      companyNameGuess: rawDomain.trim(),
      pages: [],
      combinedText: "",
      crawlMs: 0,
    };
  }

  const normalizedUrl = `https://${domain}`;

  // Fetch the homepage with a hedged apex/www race: start https://domain; if it
  // fails immediately (DNS/TLS) start https://www.domain right away, and if the
  // apex is still hanging after WWW_HEDGE_MS (e.g. slow 308 apex→www redirect)
  // start the www variant in parallel and take whichever succeeds first.
  const homeFetch = await fetchHomepageResilient(domain, startedAt);

  if (!homeFetch.ok) {
    const crawlMs = Math.round(performance.now() - startedAt);
    const isBlocked =
      homeFetch.status === 403 ||
      homeFetch.status === 429 ||
      /bot|cloudflare|waf|denied|challenge/i.test(homeFetch.blockedReason || "");

    return {
      domain,
      normalizedUrl,
      status: isBlocked ? "blocked" : "error",
      httpStatus: homeFetch.status,
      errorReason: homeFetch.blockedReason || "Unable to fetch website",
      companyNameGuess: guessCompanyName(domain),
      pages: [],
      combinedText: "",
      crawlMs,
    };
  }

  const { title: homeTitle } = extractTitleAndMeta(homeFetch.html);
  const homeText = htmlToCleanText(homeFetch.html, 2200);

  if (homeText.length < 90) {
    return {
      domain,
      normalizedUrl: homeFetch.finalUrl,
      status: "blocked",
      httpStatus: homeFetch.status,
      errorReason: "Empty or JS-only shell returned (<90 chars extracted)",
      companyNameGuess: guessCompanyName(domain, homeTitle),
      pages: [],
      combinedText: "",
      crawlMs: Math.round(performance.now() - startedAt),
    };
  }

  const pages: CrawledPage[] = [
    {
      url: homeFetch.finalUrl,
      source: "homepage",
      title: homeTitle || domain,
      excerpt: homeText,
      charCount: homeText.length,
    },
  ];

  // Respect strict total crawl budget so slow domains never stall the 5-second batch demo
  const elapsedAfterHome = Math.round(performance.now() - startedAt);
  const subpageBudget = Math.min(
    SUBPAGE_TIMEOUT_MS,
    TOTAL_CRAWL_BUDGET_MS - elapsedAfterHome,
  );

  if (subpageBudget >= MIN_SUBPAGE_BUDGET_MS) {
    const candidates = discoverSubpages(homeFetch.html, homeFetch.finalUrl);
    if (candidates.length === 0) {
      // No discoverable anchors: probe the two most useful common paths.
      try {
        const origin = new URL(homeFetch.finalUrl).origin;
        candidates.push(
          { url: `${origin}/pricing`, source: "pricing", priority: 50 },
          { url: `${origin}/about`, source: "about", priority: 40 },
        );
      } catch {
        // ignore malformed URL
      }
    }
    if (candidates.length > 0) {
      const subResults = await Promise.allSettled(
        candidates.map(async (sub) => {
          const res = await fetchHtml(sub.url, subpageBudget);
          if (!res.ok) return null;
          const { title } = extractTitleAndMeta(res.html);
          const text = htmlToCleanText(res.html, 1050);
          if (text.length < 70) return null;
          return {
            url: res.finalUrl,
            source: sub.source,
            title: title || sub.source,
            excerpt: text,
            charCount: text.length,
          } satisfies CrawledPage;
        }),
      );

      for (const item of subResults) {
        if (item.status === "fulfilled" && item.value) {
          pages.push(item.value);
        }
      }
    }
  }

  const combinedText = pages
    .map(
      (page) =>
        `=== SOURCE: ${page.source.toUpperCase()} (${page.url}) ===\n${page.excerpt}`,
    )
    .join("\n\n");

  return {
    domain,
    normalizedUrl: homeFetch.finalUrl,
    status: "ok",
    httpStatus: homeFetch.status,
    companyNameGuess: guessCompanyName(domain, homeTitle),
    pages,
    combinedText,
    crawlMs: Math.round(performance.now() - startedAt),
  };
}


// Short-lived in-memory crawl cache (5 min) so retries / repeated runs reuse a
// recent crawl instead of hammering the same site again.
// Store the cache on globalThis so separate Next route bundles in the same
// Node process (batch + row + precheck) share it.
type CrawlCacheMap = Map<string, { at: number; result: CrawlResult }>;
const globalCache = globalThis as unknown as { __salvoCrawlCache?: CrawlCacheMap };
const crawlCache: CrawlCacheMap =
  globalCache.__salvoCrawlCache ??
  (globalCache.__salvoCrawlCache = new Map());
const CRAWL_CACHE_TTL_MS = 5 * 60 * 1000;
const CRAWL_CACHE_MAX = 100;

export async function crawlDomainCached(domain: string, opts?: { fresh?: boolean }): Promise<CrawlResult> {
  const key = domain.trim().toLowerCase();
  const now = Date.now();
  if (!opts?.fresh) {
    const hit = crawlCache.get(key);
    if (hit && now - hit.at < CRAWL_CACHE_TTL_MS) {
      // Report 0ms crawl time for cache hits so telemetry stays honest.
      return { ...hit.result, crawlMs: 0 };
    }
  }
  const result = await crawlDomain(domain);
  if (result.status === "ok") {
    crawlCache.set(key, { at: now, result });
    if (crawlCache.size > CRAWL_CACHE_MAX) {
      const oldest = crawlCache.keys().next().value;
      if (oldest) crawlCache.delete(oldest);
    }
  }
  return result;
}
