"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";

interface AuthAwareLinkProps {
  /** Destination when the visitor is signed in (also the href attribute). */
  href: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}

/**
 * Link into the workspace that checks the local session on click:
 * signed-in visitors go straight to the destination, everyone else is sent
 * to /login?next=<destination> so they land where they intended after auth.
 * The href attribute stays as the destination so the link still works
 * without JS (the /app guard redirects unauthenticated visitors).
 */
export function AuthAwareLink({ href, className, children, ...rest }: AuthAwareLinkProps) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (!getCurrentUser()) {
          e.preventDefault();
          router.push(`/login?next=${encodeURIComponent(href)}`);
        }
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
