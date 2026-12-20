"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import {
  DEMO_PROFILES,
  loadDemoWorkspace,
  sanitizeNextPath,
  switchDemoProfile,
  type DemoProfile,
  type DemoProfileId,
} from "@/lib/demo-workspace";

interface DemoProfileLauncherProps {
  variant?: "cards" | "stack";
  /** Optional post-login destination (only in-app "/app..." paths are honored). */
  next?: string | null;
}

export function DemoProfileLauncher({
  variant = "cards",
  next,
}: DemoProfileLauncherProps) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<DemoProfileId | null>(null);
  const [activeId, setActiveId] = useState<DemoProfileId | null>(null);

  useEffect(() => {
    setActiveId(loadDemoWorkspace().activeProfileId);
  }, []);

  const enter = (profile: DemoProfile) => {
    if (pendingId) return;
    setPendingId(profile.id);
    switchDemoProfile(profile.id);
    router.push(sanitizeNextPath(next));
  };

  if (variant === "stack") {
    return (
      <div className="flex flex-col gap-3">
        {DEMO_PROFILES.map((profile) => {
          const pending = pendingId === profile.id;
          const isActive = activeId === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => enter(profile)}
              disabled={pendingId !== null}
              aria-label={`Continue as ${profile.name}, ${profile.role}`}
              className="card-lift group flex w-full cursor-pointer flex-col gap-3 rounded-xl border border-border bg-canvas p-4 text-left hover:border-ink hover:bg-surface focus-visible:border-ink disabled:cursor-wait disabled:opacity-70"
            >
              <span className="flex w-full items-start justify-between gap-3">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ink font-mono text-[11px] font-bold tracking-wide text-canvas">
                    {profile.initials}
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-bold tracking-tight text-ink">
                        {profile.name}
                      </span>
                      <span className="text-xs text-ink-muted">{profile.role}</span>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                          Active now
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                      {profile.focus}
                    </span>
                    <span className="mt-0.5 block font-mono text-[10px] text-ink-subtle">
                      {profile.email}
                    </span>
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] font-medium text-ink-muted transition group-hover:border-ink group-hover:text-ink">
                  {pending ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Entering
                    </>
                  ) : (
                    <>
                      Enter
                      <ArrowRight className="h-3 w-3" />
                    </>
                  )}
                </span>
              </span>

              <span className="block w-full border-t border-border pt-3">
                <span className="block font-mono text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                  Pre-loads on entry
                </span>
                <span className="mt-1.5 flex flex-col gap-1">
                  {profile.preloads.map((item) => (
                    <span
                      key={item}
                      className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted"
                    >
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
                      <span className="min-w-0">{item}</span>
                    </span>
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {DEMO_PROFILES.map((profile) => {
        const pending = pendingId === profile.id;
        return (
          <button
            key={profile.id}
            type="button"
            onClick={() => enter(profile)}
            disabled={pendingId !== null}
            className="card-lift group flex cursor-pointer flex-col rounded-xl border border-border bg-surface p-5 text-left hover:border-ink focus-visible:border-ink disabled:cursor-wait disabled:opacity-70"
          >
            <div className="flex w-full items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ink font-mono text-xs font-bold tracking-wide text-canvas">
                  {profile.initials}
                </span>
                <div className="min-w-0">
                  <div className="text-base font-bold tracking-tight text-ink">
                    {profile.name}
                  </div>
                  <div className="text-xs text-ink-muted">{profile.role}</div>
                </div>
              </div>
              <span className="shrink-0 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-accent">
                {profile.presetTag}
              </span>
            </div>

            <p className="mt-3 text-sm text-ink">{profile.focus}</p>
            <p className="mt-1 font-mono text-[11px] text-ink-subtle">
              {profile.email} · linked to {profile.presetId}
            </p>

            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
              <span className="text-ink-muted">No password · local demo session</span>
              <span className="inline-flex items-center gap-1 font-medium text-accent">
                {pending ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Opening workspace
                  </>
                ) : (
                  <>
                    Enter as {profile.name}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </>
                )}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
