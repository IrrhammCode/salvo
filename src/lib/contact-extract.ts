import type { BatchRowResult } from "./types.ts";

const EMAIL_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const IGNORE_LOCAL = /^(noreply|no-reply|donotreply|example|test|user|email|name|your|sentry|support@example)/i;
const IGNORE_FILE = /\.(png|jpe?g|gif|svg|webp|css|js)$/i;

/** Public emails literally present on crawled pages — not verified, just extracted. */
export function extractContactHints(row: BatchRowResult): string[] {
  const chunks: string[] = [];
  if (row.crawledContextText) chunks.push(row.crawledContextText);
  for (const page of row.crawledPages ?? []) {
    if (page.excerpt) chunks.push(page.excerpt);
    if (page.title) chunks.push(page.title);
  }
  if (chunks.length === 0) return [];
  const text = chunks.join("\n");
  const found = new Set<string>();
  for (const match of text.matchAll(EMAIL_REGEX)) {
    const email = match[0].toLowerCase();
    if (IGNORE_LOCAL.test(email) || IGNORE_FILE.test(email)) continue;
    if (email.length > 80) continue;
    found.add(email);
    if (found.size >= 5) break;
  }
  return [...found];
}

const PHONE_REGEX = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g;
const SOCIAL_REGEX =
  /https?:\/\/(?:www\.)?(linkedin\.com\/(?:company|in|school)\/[A-Za-z0-9_%.-]+|instagram\.com\/[A-Za-z0-9_.]+|facebook\.com\/[A-Za-z0-9_.-]+|(?:twitter|x)\.com\/[A-Za-z0-9_]+|tiktok\.com\/@[A-Za-z0-9_.]+|youtube\.com\/(?:@|c\/|channel\/)[A-Za-z0-9_-]+)/gi;

function rowText(row: BatchRowResult): string {
  const chunks: string[] = [];
  if (row.crawledContextText) chunks.push(row.crawledContextText);
  for (const page of row.crawledPages ?? []) {
    if (page.excerpt) chunks.push(page.excerpt);
  }
  return chunks.join("\n");
}

/** Public phone numbers found on crawled pages (tel: links + common formats). */
export function extractPhoneHints(row: BatchRowResult): string[] {
  const text = rowText(row);
  if (!text) return [];
  const found = new Set<string>();
  for (const m of text.matchAll(PHONE_REGEX)) {
    const p = m[0].trim().replace(/\s+/g, " ");
    if (p.replace(/\D/g, "").length < 10) continue;
    found.add(p);
    if (found.size >= 3) break;
  }
  return [...found];
}

/** Public social profile links found on crawled pages. */
export function extractSocialLinks(row: BatchRowResult): string[] {
  const text = rowText(row);
  if (!text) return [];
  const found = new Set<string>();
  for (const m of text.matchAll(SOCIAL_REGEX)) {
    found.add(m[0].replace(/\/$/, "").replace(/^http:/, "https:"));
    if (found.size >= 5) break;
  }
  return [...found];
}
