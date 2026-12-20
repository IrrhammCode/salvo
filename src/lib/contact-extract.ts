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
