const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc/i,
  /^\[?fd/i,
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
];

const RAW_IPV4_REGEX = /^\d{1,3}(\.\d{1,3}){3}$/;
const RAW_IPV6_REGEX = /^\[?[0-9a-f:]+\]?$/i;
const VALID_DOMAIN_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/**
 * Isomorphic public-domain normalizer & SSRF guard used by both client UI and server crawler.
 * Rejects private hosts, localhost, raw IP literals, and non-HTTP(S) schemes.
 */
export function normalizeDomainInput(raw: string): string | null {
  const trimmed = raw.trim().replace(/^['"`\s]+|['"`\s,]+$/g, "");
  if (!trimmed) return null;

  // Reject explicit non-http schemes immediately (javascript:, file:, data:, etc.)
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!hostname || hostname.length < 3 || hostname.length > 253) {
      return null;
    }
    if (RAW_IPV4_REGEX.test(hostname) || RAW_IPV6_REGEX.test(hostname)) {
      return null;
    }
    if (PRIVATE_HOST_PATTERNS.some((rx) => rx.test(hostname))) {
      return null;
    }
    if (!VALID_DOMAIN_REGEX.test(hostname)) {
      return null;
    }

    // Require an alphabetic TLD of at least 2 chars
    const tld = hostname.split(".").pop() || "";
    if (!/^[a-z]{2,24}$/.test(tld)) {
      return null;
    }

    return hostname;
  } catch {
    return null;
  }
}

export interface ParsedDomainListResult {
  domains: string[];
  overflowCount: number;
  invalidCount: number;
}

export function parseDomainListWithMeta(
  input: string,
  maxDomains = 10,
): ParsedDomainListResult {
  const tokens = input
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const unique: string[] = [];
  const seen = new Set<string>();
  let overflowCount = 0;
  let invalidCount = 0;

  for (const token of tokens) {
    const normalized = normalizeDomainInput(token);
    if (!normalized) {
      invalidCount += 1;
      continue;
    }
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    if (unique.length < maxDomains) {
      unique.push(normalized);
    } else {
      overflowCount += 1;
    }
  }

  return {
    domains: unique,
    overflowCount,
    invalidCount,
  };
}

export function parseDomainList(input: string, maxDomains = 10): string[] {
  return parseDomainListWithMeta(input, maxDomains).domains;
}
