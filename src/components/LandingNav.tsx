"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AuthAwareLink } from "@/components/AuthAwareLink";

const SECTION_IDS = ["how", "demo", "faq"];

export function LandingNav() {
  const [active, setActive] = useState<string>("");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-40% 0px -50% 0px" },
    );
    for (const id of SECTION_IDS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const linkClass = (id: string, extra = "") =>
    `link-underline rounded-md px-2.5 py-1.5 font-semibold transition-colors ${extra} ${
      active === id ? "text-ink" : "text-ink-muted hover:text-ink"
    }`;

  return (
    <nav className="flex items-center gap-1 text-xs sm:gap-2">
      <a
        href="#how"
        aria-current={active === "how" ? "location" : undefined}
        className={linkClass("how", "hidden md:inline-flex")}
      >
        How it works
      </a>
      <a
        href="#faq"
        aria-current={active === "faq" ? "location" : undefined}
        className={linkClass("faq", "hidden md:inline-flex")}
      >
        FAQ
      </a>
      <Link
        href="/login"
        className="link-underline rounded-md px-2.5 py-1.5 font-semibold text-ink-muted transition-colors hover:text-ink"
      >
        Sign in
      </Link>
      <AuthAwareLink
        href="/app"
        className="group inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hover sm:text-[13px]"
      >
        Open Workspace
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
      </AuthAwareLink>
    </nav>
  );
}

export function ScrollProgress() {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      setPct(max > 0 ? Math.min(100, Math.max(0, (doc.scrollTop / max) * 100)) : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden"
    >
      <div
        className="h-full bg-accent transition-[width] duration-150 ease-out"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
