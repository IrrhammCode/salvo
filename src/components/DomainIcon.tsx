"use client";

import { useState } from "react";

interface DomainIconProps {
  domain: string;
  size?: number;
  className?: string;
}

/**
 * Real favicon for an account domain (fetched from the domain itself via
 * Google's favicon service), with a letter monogram fallback when the site
 * has no favicon or the browser is offline.
 */
export function DomainIcon({ domain, size = 24, className }: DomainIconProps) {
  const [failed, setFailed] = useState(false);
  const clean = domain.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  const letter = (clean[0] ?? "?").toUpperCase();

  if (!clean || failed) {
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.42)) }}
        className={`inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle font-mono font-bold text-ink-muted ${className ?? ""}`}
      >
        {letter}
      </span>
    );
  }

  return (
    <img
      src={`/api/favicon?domain=${encodeURIComponent(clean)}`}
      width={size}
      height={size}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-md border border-border bg-surface object-contain ${className ?? ""}`}
    />
  );
}
