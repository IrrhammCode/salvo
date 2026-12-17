"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import {
  DEMO_PROFILES,
  switchDemoProfile,
  type DemoProfile,
  type DemoProfileId,
} from "@/lib/demo-workspace";

interface DemoProfileLauncherProps {
  variant?: "cards" | "stack";
}

export function DemoProfileLauncher({ variant = "cards" }: DemoProfileLauncherProps) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<DemoProfileId | null>(null);

  const enter = (profile: DemoProfile) => {
    if (pendingId) return;
    setPendingId(profile.id);
    switchDemoProfile(profile.id);
    router.push("/app");
  };

  if (variant === "stack") {
    return (
      <div className="flex flex-col gap-2.5">
        {DEMO_PROFILES.map((profile) => {
          const pending = pendingId === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => enter(profile)}
              disabled={pendingId !== null}
              className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-canvas px-3.5 py-3 text-left transition hover:border-ink disabled:cursor-wait disabled:opacity-70"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-ink font-mono text-[11px] font-semibold tracking-wide text-canvas">
                  {profile.initials}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">
                    {profile.name} · {profile.role}
                  </span>
                  <span className="block truncate font-mono text-[11px] text-ink-subtle">
                    {profile.email} · {profile.focus}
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
            className="group flex cursor-pointer flex-col rounded-xl border border-border bg-surface p-5 text-left transition hover:border-ink disabled:cursor-wait disabled:opacity-70"
          >
            <div className="flex w-full items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ink font-mono text-xs font-semibold tracking-wide text-canvas">
                  {profile.initials}
                </span>
                <div className="min-w-0">
                  <div className="text-base font-semibold tracking-tight text-ink">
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
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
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
