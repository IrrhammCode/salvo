"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CircleHelp,
  LayoutDashboard,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
  Zap,
} from "lucide-react";
import {
  SalvoWorkspace,
  type LoadedBatchRequest,
  type PresetRunRequest,
} from "@/components/SalvoWorkspace";
import { WeeklyPlanBoard } from "@/components/WeeklyPlanBoard";
import {
  clearAngleMemory,
  loadAngleMemory,
  setDomainOutcome,
  summarizeAngleMemory,
  type AngleMemoryStore,
} from "@/lib/angle-memory";
import {
  DEMO_PROFILES,
  createDefaultDemoWorkspace,
  deleteSavedBatch,
  getDemoProfile,
  loadDemoWorkspace,
  profileIdForPreset,
  resetDemoWorkspace,
  switchDemoProfile,
  updateProfileDefaults,
  type DemoProfileId,
  type DemoWorkspaceStore,
  type SavedWeeklyBatch,
} from "@/lib/demo-workspace";
import { assignWeeklySlots } from "@/lib/csv";
import { FOUNDER_PRESETS } from "@/lib/presets";
import type { BatchRowResult, FounderOutcomeStatus } from "@/lib/types";

type AppTab = "dashboard" | "researcher" | "weekly" | "profile";

interface HealthState {
  ok: boolean;
  fireworksConfigured: boolean;
  defaultModel: string;
  defaultModelShort: string;
  timestamp?: string;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { id: "researcher", label: "Researcher", shortLabel: "Research", icon: Search },
  { id: "weekly", label: "Weekly Plan", shortLabel: "Plan", icon: CalendarDays },
  { id: "profile", label: "Demo Profile", shortLabel: "Profile", icon: UserRound },
];

function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SalvoMark() {
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-canvas">
      <Zap className="h-3.5 w-3.5 fill-accent text-accent" />
    </span>
  );
}

function batchShortLabel(batch: SavedWeeklyBatch): string {
  if (batch.presetId === "founder-services") return "Services · HVAC";
  if (batch.presetId === "founder-saas") return "SaaS · Dev tools";
  return "Custom batch";
}

export function AppShell() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [store, setStore] = useState<DemoWorkspaceStore>(() =>
    createDefaultDemoWorkspace(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<AppTab>("dashboard");
  const [activeBatch, setActiveBatch] = useState<SavedWeeklyBatch | null>(null);
  const [presetRequest, setPresetRequest] = useState<PresetRunRequest | null>(null);
  const [loadedBatchRequest, setLoadedBatchRequest] =
    useState<LoadedBatchRequest | null>(null);
  const [workspaceNonce, setWorkspaceNonce] = useState(0);
  const [memoryStore, setMemoryStore] = useState<AngleMemoryStore>({
    outcomes: {},
    runsCount: 0,
  });
  const [howOpen, setHowOpen] = useState(false);
  const [health, setHealth] = useState<HealthState | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [offerDraft, setOfferDraft] = useState("");
  const [personaDraft, setPersonaDraft] = useState("");
  const [defaultsSaved, setDefaultsSaved] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pingRunning, setPingRunning] = useState(false);
  const [pingError, setPingError] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<{
    model: string;
    ttftMs: number;
    tokensPerSec: number;
    completionTokens: number;
    elapsedMs: number;
    preview: string;
  } | null>(null);

  const nonceRef = useRef(0);
  const nextNonce = () => {
    nonceRef.current += 1;
    return nonceRef.current;
  };
  const presetParamHandledRef = useRef(false);

  const refreshMemory = useCallback(() => {
    setMemoryStore(loadAngleMemory());
  }, []);

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = (await res.json()) as HealthState;
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  // 1-second live Fireworks Nexus ping via /api/stream-test (real routed model, TTFT, tok/s)
  const handleNexusPing = useCallback(async () => {
    if (pingRunning) return;
    setPingRunning(true);
    setPingError(null);
    setPingResult(null);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch("/api/stream-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt:
            "In one short sentence, name the fastest way to judge a B2B account from its website.",
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`Ping failed (HTTP ${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let preview = "";
      let model = "";
      let doneMetrics: {
        ttftMs?: number;
        tokensPerSec?: number;
        completionTokens?: number;
        elapsedMs?: number;
      } | null = null;

      while (true) {
        const { done: streamDone, value } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const eventLine = frame
            .split("\n")
            .find((line) => line.startsWith("event:"));
          const eventName = eventLine ? eventLine.slice(6).trim() : "";
          const dataLine = frame
            .split("\n")
            .find((line) => line.startsWith("data:"));
          if (!dataLine) continue;
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
          } catch {
            continue;
          }
          if (eventName === "error") {
            throw new Error(
              typeof payload.message === "string" ? payload.message : "Ping failed.",
            );
          }
          if (typeof payload.model === "string" && payload.model) {
            model = payload.model;
          }
          if (eventName === "token" && typeof payload.text === "string") {
            preview += payload.text;
          }
          if (eventName === "done") {
            doneMetrics = {
              ttftMs:
                typeof payload.ttftMs === "number" ? payload.ttftMs : undefined,
              tokensPerSec:
                typeof payload.tokensPerSec === "number"
                  ? payload.tokensPerSec
                  : undefined,
              completionTokens:
                typeof payload.completionTokens === "number"
                  ? payload.completionTokens
                  : undefined,
              elapsedMs:
                typeof payload.elapsedMs === "number"
                  ? payload.elapsedMs
                  : undefined,
            };
          }
        }
      }

      if (!doneMetrics) {
        throw new Error("Ping ended without a completion event.");
      }
      setPingResult({
        model: model || health?.defaultModel || "nexus",
        ttftMs: doneMetrics.ttftMs ?? 0,
        tokensPerSec: doneMetrics.tokensPerSec ?? 0,
        completionTokens: doneMetrics.completionTokens ?? 0,
        elapsedMs: doneMetrics.elapsedMs ?? 0,
        preview: preview.trim().slice(0, 200),
      });
      void fetchHealth();
    } catch (err) {
      setPingError(
        err instanceof Error
          ? err.name === "AbortError"
            ? "Ping timed out after 15s."
            : err.message
          : "Ping failed.",
      );
    } finally {
      clearTimeout(timeout);
      setPingRunning(false);
    }
  }, [pingRunning, health?.defaultModel, fetchHealth]);

  // Hydrate local demo workspace (SSR-safe: defaults render on server, localStorage after mount)
  useEffect(() => {
    const loaded = loadDemoWorkspace();
    setStore(loaded);
    setMemoryStore(loadAngleMemory());
    const latest =
      loaded.savedBatches.find((b) => b.profileId === loaded.activeProfileId) ?? null;
    setActiveBatch(latest);
    setHydrated(true);
    void fetchHealth();
  }, [fetchHealth]);

  // ?preset=founder-services|founder-saas&autorun=1 — open Researcher and stream immediately
  useEffect(() => {
    if (presetParamHandledRef.current) return;
    const presetId = searchParams.get("preset");
    if (!presetId) return;
    presetParamHandledRef.current = true;
    const autorun = searchParams.get("autorun") === "1";

    const matchedProfile = profileIdForPreset(presetId);
    if (matchedProfile) {
      const next = switchDemoProfile(matchedProfile);
      setStore(next);
      setActiveBatch(
        next.savedBatches.find((b) => b.profileId === matchedProfile) ?? null,
      );
    }
    setTab("researcher");
    setPresetRequest({ presetId, autoRun: autorun, nonce: nextNonce() });
    router.replace("/app", { scroll: false });
  }, [router, searchParams]);

  const activeProfile = getDemoProfile(store.activeProfileId);
  const profileDefaults = store.profileDefaults[activeProfile.id];
  const profileBatches = useMemo(
    () => store.savedBatches.filter((b) => b.profileId === activeProfile.id),
    [store.savedBatches, activeProfile.id],
  );
  const memorySummary = useMemo(
    () => summarizeAngleMemory(memoryStore),
    [memoryStore],
  );

  const draftProfileRef = useRef<DemoProfileId | null>(null);
  useEffect(() => {
    const profileChanged = draftProfileRef.current !== activeProfile.id;
    draftProfileRef.current = activeProfile.id;
    setOfferDraft(profileDefaults.offer);
    setPersonaDraft(profileDefaults.targetPersona);
    if (profileChanged) setDefaultsSaved(false);
  }, [activeProfile.id, profileDefaults.offer, profileDefaults.targetPersona]);

  // Close the How-it-works dialog on Esc
  useEffect(() => {
    if (!howOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHowOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [howOpen]);

  const selectTab = useCallback(
    (next: AppTab) => {
      setTab(next);
      if (next !== "researcher") refreshMemory();
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    },
    [refreshMemory],
  );

  const handleBatchSaved = useCallback((batch: SavedWeeklyBatch) => {
    setStore(loadDemoWorkspace());
    setActiveBatch(batch);
  }, []);

  const handleActiveBatchChange = useCallback((batch: SavedWeeklyBatch) => {
    setActiveBatch(batch);
  }, []);

  const handleSetOutcome = useCallback(
    (row: BatchRowResult, status: FounderOutcomeStatus) => {
      setMemoryStore((prev) =>
        setDomainOutcome(prev, {
          domain: row.domain,
          companyName: row.companyName,
          angle: row.angle,
          status,
        }),
      );
    },
    [],
  );

  const handleQuickLaunch = useCallback((presetId: string) => {
    setPresetRequest({ presetId, autoRun: true, nonce: nextNonce() });
    setTab("researcher");
  }, []);

  const handleOpenSavedBatch = useCallback((batch: SavedWeeklyBatch) => {
    setLoadedBatchRequest({ batch, nonce: nextNonce() });
    setActiveBatch(batch);
    setTab("researcher");
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }, []);

  const handleOpenWeeklyPlan = useCallback((batch: SavedWeeklyBatch) => {
    setActiveBatch(batch);
    refreshMemory();
    setTab("weekly");
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }, [refreshMemory]);

  const handleDeleteSavedBatch = useCallback(
    (batchId: string) => {
      const next = deleteSavedBatch(batchId);
      setStore(next);
      setActiveBatch((prev) => {
        if (prev && prev.id === batchId) {
          return next.savedBatches.find((b) => b.profileId === next.activeProfileId) ?? null;
        }
        return prev;
      });
    },
    [],
  );

  const handleSwitchProfile = useCallback((profileId: DemoProfileId) => {
    const next = switchDemoProfile(profileId);
    setStore(next);
    setActiveBatch(
      next.savedBatches.find((b) => b.profileId === profileId) ?? null,
    );
    setPresetRequest(null);
    setLoadedBatchRequest(null);
    setWorkspaceNonce((n) => n + 1);
    setClearedNotice(false);
    setConfirmClear(false);
  }, []);

  const handleSaveDefaults = useCallback(() => {
    const next = updateProfileDefaults(activeProfile.id, {
      offer: offerDraft,
      targetPersona: personaDraft,
    });
    setStore(next);
    setDefaultsSaved(true);
    setPresetRequest(null);
    setLoadedBatchRequest(null);
    setWorkspaceNonce((n) => n + 1);
  }, [activeProfile.id, offerDraft, personaDraft]);

  const handleClearAllLocalData = useCallback(() => {
    clearAngleMemory();
    const next = resetDemoWorkspace();
    setStore(next);
    setMemoryStore(loadAngleMemory());
    setActiveBatch(null);
    setPresetRequest(null);
    setLoadedBatchRequest(null);
    setWorkspaceNonce((n) => n + 1);
    setConfirmClear(false);
    setClearedNotice(true);
  }, []);

  const kpis = useMemo(() => {
    let accountsJudged = 0;
    let worthTuesday = 0;
    for (const batch of profileBatches) {
      for (const row of batch.rows) {
        if (row.status === "done") {
          accountsJudged += 1;
          if (row.verdict === "contact") worthTuesday += 1;
        }
      }
    }
    return {
      batchesRun: profileBatches.length,
      accountsJudged,
      worthTuesday,
      contacted: memorySummary.totalContacted,
      replied: memorySummary.totalReplied,
    };
  }, [profileBatches, memorySummary.totalContacted, memorySummary.totalReplied]);

  const presetForProfile = FOUNDER_PRESETS.find(
    (p) => p.id === activeProfile.presetId,
  );
  const initialDomains = presetForProfile ? presetForProfile.domains.join("\n") : "";

  const weeklyBatch = activeBatch ?? profileBatches[0] ?? null;
  const currentNav = NAV_ITEMS.find((item) => item.id === tab) ?? NAV_ITEMS[0];
  const weeklySlotStats = useMemo(() => {
    if (!weeklyBatch) return { today: 0, thursday: 0, skip: 0 };
    const slots = assignWeeklySlots(weeklyBatch.rows);
    let today = 0;
    let thursday = 0;
    let skip = 0;
    for (const row of weeklyBatch.rows) {
      const slot = slots[row.id] ?? "skip";
      if (slot === "today") today += 1;
      else if (slot === "thursday") thursday += 1;
      else skip += 1;
    }
    return { today, thursday, skip };
  }, [weeklyBatch]);
  const weeklyTueCount = weeklySlotStats.today;
  const recentSidebarBatches = profileBatches.slice(0, 3);
  const nexusStatus = health
    ? health.fireworksConfigured
      ? "ready"
      : "key pending"
    : healthLoading
      ? "checking"
      : "offline";
  const nexusDotClass = health
    ? health.fireworksConfigured
      ? "bg-emerald-500"
      : "bg-amber-500"
    : "bg-stone-400";

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-canvas">
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:hidden"
            >
              <SalvoMark />
              <span className="hidden text-[15px] font-semibold tracking-tight text-ink sm:inline">
                Salvo
              </span>
            </Link>
            <span className="truncate text-[13px] font-semibold tracking-tight text-ink sm:text-sm lg:hidden">
              {currentNav.label}
            </span>
            <span className="hidden items-center gap-2 lg:flex">
              <span className="text-sm font-semibold tracking-tight text-ink">
                {currentNav.label}
              </span>
              <span className="font-mono text-[10px] text-ink-subtle">
                / {activeProfile.name} · local demo
              </span>
            </span>
            <span
              title={`${activeProfile.email} · local demo session`}
              className="hidden items-center gap-1.5 rounded-md border border-accent-border bg-accent-soft px-2 py-1 font-mono text-[11px] font-medium text-accent sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              <span className="max-w-[92px] truncate sm:max-w-none">
                {activeProfile.name} · Demo
              </span>
            </span>
            <span
              title={`${activeProfile.name} · Demo founder`}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-accent-border bg-accent-soft font-mono text-[10px] font-semibold text-accent sm:hidden"
            >
              {activeProfile.initials}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => selectTab("profile")}
              title={`Fireworks Nexus: ${nexusStatus}${
                health ? ` · model ${health.defaultModel}` : ""
              }`}
              aria-label={`Fireworks Nexus status: ${nexusStatus}. Open Demo Profile`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-1.5 font-mono text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink sm:px-2 sm:py-1"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${nexusDotClass}`} />
              <span className="hidden sm:inline">
                Nexus<span className="hidden md:inline"> · {nexusStatus}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setHowOpen(true)}
              aria-label="How it works"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <CircleHelp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">How it works</span>
            </button>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink"
            >
              Switch demo
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile compact tab bar (375px) */}
      <nav
        aria-label="Workspace tabs"
        className="grid grid-cols-4 border-b border-border bg-surface lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-12 cursor-pointer flex-col items-center justify-center gap-0.5 border-b-2 px-1 py-2 text-[11px] font-medium transition ${
                active
                  ? "border-accent text-ink"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              <span className="relative">
                <Icon className={`h-4 w-4 ${active ? "text-accent" : ""}`} />
                {item.id === "weekly" && weeklyTueCount > 0 && (
                  <span className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-accent" />
                )}
              </span>
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex min-w-0 flex-1">
        {/* Slim persistent left sidebar (desktop) */}
        <aside className="hidden w-[236px] shrink-0 border-r border-border bg-canvas lg:sticky lg:top-14 lg:flex lg:h-[calc(100vh-3.5rem)] lg:flex-col lg:overflow-y-auto">
          <div className="flex h-12 shrink-0 items-center border-b border-border/70 px-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <SalvoMark />
              <span className="text-[15px] font-semibold tracking-tight text-ink">
                Salvo
              </span>
            </Link>
          </div>

          <nav
            aria-label="Workspace navigation"
            className="flex shrink-0 flex-col gap-0.5 p-3"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${
                    active
                      ? "bg-ink text-canvas"
                      : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? "text-accent" : ""}`}
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.id === "weekly" && weeklyTueCount > 0 && (
                    <span
                      title={`${weeklyTueCount} Tuesday shots in the active batch`}
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                        active
                          ? "bg-canvas/15 text-canvas"
                          : "border border-accent-border bg-accent-soft text-accent"
                      }`}
                    >
                      {weeklyTueCount} Tue
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Recent saved batches — last 3, 1-click jump */}
          <div className="shrink-0 border-t border-border px-3 py-3">
            <div className="flex items-center justify-between px-1.5">
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                Recent batches
              </span>
              {profileBatches.length > 0 && (
                <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
                  {profileBatches.length}
                </span>
              )}
            </div>
            {recentSidebarBatches.length === 0 ? (
              <p className="mt-1.5 px-1.5 text-[11px] leading-relaxed text-ink-subtle">
                Completed runs appear here for 1-click reopening.
              </p>
            ) : (
              <div className="mt-1.5 flex flex-col gap-0.5">
                {recentSidebarBatches.map((batch) => {
                  const worth = batch.rows.filter(
                    (r) => r.status === "done" && r.verdict === "contact",
                  ).length;
                  const isCurrent = activeBatch?.id === batch.id;
                  return (
                    <button
                      key={batch.id}
                      type="button"
                      onClick={() => handleOpenSavedBatch(batch)}
                      title={`Open saved batch · ${batch.offer}`}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-1.5 text-left transition ${
                        isCurrent
                          ? "bg-surface-subtle text-ink"
                          : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-medium">
                          {batchShortLabel(batch)}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-ink-subtle">
                          {formatSavedAt(batch.savedAt)}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-emerald-700">
                        {worth} Tue
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active demo founder profile pill */}
          <div className="mt-auto shrink-0 border-t border-border p-3">
            <button
              type="button"
              onClick={() => selectTab("profile")}
              title={`${activeProfile.email} · manage demo profile`}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface p-2.5 text-left transition hover:border-ink"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-ink font-mono text-[10px] font-semibold text-canvas">
                {activeProfile.initials}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-ink">
                    {activeProfile.name}
                  </span>
                  <span className="shrink-0 rounded border border-accent-border bg-accent-soft px-1 py-0.5 font-mono text-[9px] font-medium uppercase tracking-wide text-accent">
                    Demo
                  </span>
                </span>
                <span
                  title={activeProfile.role}
                  className="block truncate font-mono text-[10px] text-ink-subtle"
                >
                  {activeProfile.role.replace(/^Solo\s+/, "")}
                </span>
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 text-ink-subtle" />
            </button>
            <p className="mt-2 px-1 font-mono text-[10px] leading-relaxed text-ink-subtle">
              Local-only demo · no database · drafts end at export.
            </p>
          </div>
        </aside>

        {/* Tab content */}
        <div className="min-w-0 flex-1">
          {tab === "dashboard" && (
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-5 sm:px-6">
              {/* Greeting */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-accent">
                    {activeProfile.role} · {activeProfile.presetTag}
                  </p>
                  <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                    Welcome back, {activeProfile.name}
                  </h1>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">
                    {activeProfile.focus}. Everything on this dashboard is computed
                    from real runs and outcome marks saved in this browser.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectTab("researcher")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-xs font-semibold text-canvas transition hover:bg-ink/90"
                >
                  Open Researcher
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {!hydrated ? (
                <div className="rounded-xl border border-border bg-surface px-4 py-10 text-center text-xs text-ink-subtle">
                  Loading local workspace…
                </div>
              ) : profileBatches.length === 0 ? (
                <div className="flex flex-col gap-5">
                  {/* Founder Quick-Start Guide */}
                  <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent">
                          Founder quick-start
                        </p>
                        <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
                          Your first 10 accounts in about 5 seconds
                        </h2>
                      </div>
                      <span className="font-mono text-[10px] text-ink-subtle">
                        No setup · no login · no database
                      </span>
                    </div>
                    <ol className="mt-4 grid gap-3 md:grid-cols-3">
                      {[
                        {
                          title: "Launch a batch",
                          body: "Pick Services (HVAC/plumbing) or SaaS (dev tools) below — offer and buyer are pre-filled. Or paste your own 10 domains.",
                        },
                        {
                          title: "Watch live judgment (~5s)",
                          body: "Salvo crawls 10 sites in parallel, then ranks Worth Your Tuesday vs Skip with cited site evidence.",
                        },
                        {
                          title: "Work the week",
                          body: "Open the Tuesday/Thursday plan, copy 3-touch drafts, and mark Contacted / Replied to build local angle memory.",
                        },
                      ].map((step, idx) => (
                        <li
                          key={step.title}
                          className="flex items-start gap-2.5 rounded-lg border border-border bg-canvas p-3"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-ink font-mono text-[10px] font-semibold tabular-nums text-canvas">
                            {idx + 1}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-ink">
                              {step.title}
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-muted">
                              {step.body}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>

                  {/* Prominent 1-click launch cards */}
                  <section>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold tracking-tight text-ink">
                        Launch your first weekly batch
                      </h2>
                      <span className="font-mono text-[11px] text-ink-subtle">
                        1 click · streams 10 live accounts (~5s)
                      </span>
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {FOUNDER_PRESETS.map((preset) => {
                        const isServices = preset.id === "founder-services";
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleQuickLaunch(preset.id)}
                            className="group flex cursor-pointer flex-col items-start rounded-xl border border-border bg-surface p-5 text-left transition hover:border-ink"
                          >
                            <span className="flex w-full items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent">
                                {preset.tag}
                              </span>
                              <span className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                {preset.domains.length} domains
                              </span>
                            </span>
                            <span className="mt-2 block text-base font-semibold tracking-tight text-ink">
                              {isServices
                                ? "Launch Services Batch"
                                : "Launch SaaS Batch"}
                            </span>
                            <span className="mt-0.5 block text-xs font-medium text-ink-muted">
                              {isServices
                                ? "10 HVAC & plumbing sites · 2 natural skips"
                                : "10 dev-tool sites · 2 natural skips"}
                            </span>
                            <span className="mt-2 block text-xs leading-relaxed text-ink-muted">
                              {preset.situation}
                            </span>
                            <span className="mb-4 mt-3 flex flex-wrap gap-1.5">
                              {preset.domains.slice(0, 4).map((d) => (
                                <span
                                  key={d}
                                  className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                                >
                                  {d}
                                </span>
                              ))}
                              <span className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle">
                                +{preset.domains.length - 4} more
                              </span>
                            </span>
                            <span className="mt-auto inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition group-hover:bg-accent-hover">
                              <Play className="h-2.5 w-2.5 fill-current" />
                              Launch 10 Accounts Live (~5s)
                              <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border-strong bg-surface px-4 py-3">
                      <p className="text-xs text-ink-muted">
                        Already have a list of 10 accounts you want researched?
                      </p>
                      <button
                        type="button"
                        onClick={() => selectTab("researcher")}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink"
                      >
                        Or paste your own 10 domains
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </section>
                </div>
              ) : (
                <>
              {/* 4 honest local KPI cards */}
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Batches Run
                  </div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                    {kpis.batchesRun}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    real batches saved locally
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Accounts Judged
                  </div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                    {kpis.accountsJudged}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    across your saved batches
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Worth Tuesday
                  </div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                    {kpis.worthTuesday}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    Contact verdicts in saved batches
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-surface px-4 py-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Contacted / Replied
                  </div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                    {kpis.contacted}
                    <span className="text-ink-subtle"> / </span>
                    <span className="text-emerald-700">{kpis.replied}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    from your local outcome marks
                  </div>
                </div>
              </section>

              {/* Continue This Week's Batch banner */}
              {weeklyBatch && (
                <section className="rounded-xl bg-ink p-4 text-canvas sm:p-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent">
                        Continue this week&apos;s batch
                      </p>
                      <h2 className="mt-1 truncate text-base font-semibold tracking-tight text-canvas">
                        {weeklyBatch.presetTag ?? "Custom batch"}
                      </h2>
                      <p className="mt-0.5 line-clamp-1 max-w-xl text-xs text-canvas/70">
                        {weeklyBatch.offer}
                      </p>
                      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-canvas/75">
                        <span className="text-canvas">
                          {weeklySlotStats.today} worth Tuesday
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{weeklySlotStats.thursday} Thursday</span>
                        <span aria-hidden="true">·</span>
                        <span>{weeklySlotStats.skip} skip</span>
                        <span aria-hidden="true">·</span>
                        <span>{(weeklyBatch.elapsedMs / 1000).toFixed(2)}s</span>
                        <span aria-hidden="true">·</span>
                        <span>saved {formatSavedAt(weeklyBatch.savedAt)}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenWeeklyPlan(weeklyBatch)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-accent-hover"
                      >
                        Open Weekly Plan
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenSavedBatch(weeklyBatch)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-canvas/25 px-3.5 py-2 text-xs font-semibold text-canvas transition hover:border-canvas"
                      >
                        Open in Researcher
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Local Angle Performance — strictly real local outcome marks */}
              {memorySummary.hasData && (
                <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold tracking-tight text-ink">
                        Local Angle Performance
                      </h2>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        From Contacted / Replied marks you logged in this browser —
                        local memory only, no server.
                      </p>
                    </div>
                    <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
                      {memorySummary.totalContacted} contacted ·{" "}
                      {memorySummary.totalReplied} replied
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {memorySummary.byAngle.map((entry) => {
                      const maxContacted = Math.max(
                        ...memorySummary.byAngle.map((a) => a.contacted),
                        1,
                      );
                      return (
                        <div
                          key={entry.angle}
                          className="rounded-lg border border-border bg-canvas p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-ink">
                              {entry.label}
                            </span>
                            {memorySummary.recommendedAngle === entry.angle && (
                              <span className="shrink-0 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                                Leading
                              </span>
                            )}
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className="h-full rounded-full bg-ink"
                              style={{
                                width: `${Math.round((entry.contacted / maxContacted) * 100)}%`,
                              }}
                            />
                          </div>
                          <div className="mt-1.5 font-mono text-[10px] tabular-nums text-ink-muted">
                            {entry.contacted} contacted ·{" "}
                            <span className="text-emerald-700">
                              {entry.replied} replied
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {memorySummary.bannerText && (
                    <p className="mt-3 font-mono text-[10px] leading-relaxed text-ink-subtle">
                      {memorySummary.bannerText}
                    </p>
                  )}
                </section>
              )}

              {/* Quick-Launch Presets */}
              <section>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold tracking-tight text-ink">
                    Quick-launch a weekly batch
                  </h2>
                  <span className="font-mono text-[11px] text-ink-subtle">
                    1 click · jumps to Researcher &amp; runs live (~5s)
                  </span>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {FOUNDER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleQuickLaunch(preset.id)}
                      className="group flex cursor-pointer flex-col items-start rounded-xl border border-border bg-surface p-4 text-left transition hover:border-ink"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent">
                          {preset.tag}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted group-hover:text-ink">
                          <Play className="h-2.5 w-2.5 fill-current" />
                          Run 10 live
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <div className="mt-1.5 text-sm font-semibold text-ink">
                        {preset.name}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                        {preset.situation}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {preset.domains.slice(0, 4).map((d) => (
                          <span
                            key={d}
                            className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                          >
                            {d}
                          </span>
                        ))}
                        <span className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle">
                          +{preset.domains.length - 4} more
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Recent Weekly Batches */}
              <section className="overflow-hidden rounded-xl border border-border bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold tracking-tight text-ink">
                      Recent Weekly Batches
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Strictly real runs from this browser — newest first, capped at the
                      last 8. Click any row to reopen it in 0ms.
                    </p>
                  </div>
                  <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                    {profileBatches.length} saved · {activeProfile.name}
                  </span>
                </div>

                {!hydrated ? (
                  <div className="px-4 py-8 text-center text-xs text-ink-subtle">
                    Loading local history…
                  </div>
                ) : profileBatches.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <p className="text-xs font-medium text-ink">
                      No weekly batches yet for {activeProfile.name}.
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-ink-muted">
                      Run a preset above and the finished batch — verdicts, matrix,
                      weekly plan, and drafts — lands here automatically.
                    </p>
                  </div>
                ) : (
                  <>
                  {/* Mobile stacked rows (375px): zero horizontal scroll */}
                  <div className="divide-y divide-border md:hidden">
                    {profileBatches.map((batch) => {
                      const slots = assignWeeklySlots(batch.rows);
                      const topCount = batch.rows.filter(
                        (r) => slots[r.id] === "today",
                      ).length;
                      const skipCount = batch.rows.filter(
                        (r) => slots[r.id] === "skip",
                      ).length;
                      return (
                        <div
                          key={batch.id}
                          onClick={() => handleOpenSavedBatch(batch)}
                          className="cursor-pointer px-4 py-3 transition hover:bg-canvas"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                              {batch.presetTag ?? "Custom batch"}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-ink-subtle">
                              {formatSavedAt(batch.savedAt)}
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11px] text-ink-muted">
                            {batch.offer}
                          </p>
                          <div className="mt-2 font-mono text-[11px] tabular-nums text-ink-muted">
                            <span className="text-emerald-700">
                              {topCount} top 3
                            </span>{" "}
                            · {skipCount} skip ·{" "}
                            {(batch.elapsedMs / 1000).toFixed(2)}s
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenSavedBatch(batch);
                              }}
                              className="inline-flex cursor-pointer items-center rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink transition hover:border-ink"
                            >
                              Open in Researcher
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenWeeklyPlan(batch);
                              }}
                              className="inline-flex cursor-pointer items-center rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink transition hover:border-ink"
                            >
                              Open Weekly Plan
                            </button>
                            <button
                              type="button"
                              aria-label="Delete saved batch"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSavedBatch(batch.id);
                              }}
                              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink-muted transition hover:border-red-300 hover:text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-canvas font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                          <th className="px-4 py-2 font-medium">Saved</th>
                          <th className="px-4 py-2 font-medium">Batch</th>
                          <th className="px-4 py-2 text-right font-medium">Top 3</th>
                          <th className="px-4 py-2 text-right font-medium">Skips</th>
                          <th className="px-4 py-2 text-right font-medium">Elapsed</th>
                          <th className="px-4 py-2 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {profileBatches.map((batch) => {
                          const slots = assignWeeklySlots(batch.rows);
                          const topCount = batch.rows.filter(
                            (r) => slots[r.id] === "today",
                          ).length;
                          const skipCount = batch.rows.filter(
                            (r) => slots[r.id] === "skip",
                          ).length;
                          return (
                            <tr
                              key={batch.id}
                              onClick={() => handleOpenSavedBatch(batch)}
                              className="cursor-pointer transition hover:bg-canvas"
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-muted">
                                {formatSavedAt(batch.savedAt)}
                              </td>
                              <td className="max-w-[260px] px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="shrink-0 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                                    {batch.presetTag ?? "Custom batch"}
                                  </span>
                                </div>
                                <div className="mt-1 truncate text-[11px] text-ink-muted">
                                  {batch.offer}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                                {topCount}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-muted">
                                {skipCount}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-muted">
                                {(batch.elapsedMs / 1000).toFixed(2)}s
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    title="Open in Researcher"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenSavedBatch(batch);
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink transition hover:border-ink"
                                  >
                                    Researcher
                                  </button>
                                  <button
                                    type="button"
                                    title="Open Weekly Plan"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenWeeklyPlan(batch);
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink transition hover:border-ink"
                                  >
                                    Weekly Plan
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Delete saved batch"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteSavedBatch(batch.id);
                                    }}
                                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink-muted transition hover:border-red-300 hover:text-red-700"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </section>
                </>
              )}
            </div>
          )}

          {/* Researcher — always mounted so a live run survives tab switches */}
          <div className={tab === "researcher" ? "block" : "hidden"}>
            <SalvoWorkspace
              key={`${activeProfile.id}-${workspaceNonce}`}
              embedded
              active={tab === "researcher"}
              profileId={activeProfile.id}
              initialOffer={profileDefaults.offer}
              initialPersona={profileDefaults.targetPersona}
              initialDomains={initialDomains}
              presetRequest={presetRequest}
              loadedBatchRequest={loadedBatchRequest}
              onBatchSaved={handleBatchSaved}
              onActiveBatchChange={handleActiveBatchChange}
              onMemoryChange={refreshMemory}
            />
          </div>

          {tab === "weekly" && (
            <WeeklyPlanBoard
              batch={weeklyBatch}
              profileName={activeProfile.name}
              memoryStore={memoryStore}
              onSetOutcome={handleSetOutcome}
              onRunPreset={handleQuickLaunch}
            />
          )}

          {tab === "profile" && (
            <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-4 py-5 sm:px-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-ink">
                  Demo Profile
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Switch the demo founder, customize default offer and target buyer,
                  run a live Fireworks Nexus speed test, or clear everything local.
                </p>
              </div>

              {/* Switch demo profile */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <h2 className="text-sm font-semibold tracking-tight text-ink">
                  Switch demo profile
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Each founder keeps their own preset, default offer, and local batch
                  history. No password, no database.
                </p>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {DEMO_PROFILES.map((profile) => {
                    const isActive = profile.id === activeProfile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => handleSwitchProfile(profile.id)}
                        className={`flex cursor-pointer flex-col rounded-xl border p-4 text-left transition ${
                          isActive
                            ? "border-ink bg-canvas"
                            : "border-border bg-canvas hover:border-border-strong"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-ink font-mono text-[11px] font-semibold text-canvas">
                              {profile.initials}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-ink">
                                {profile.name}
                              </div>
                              <div className="text-[11px] text-ink-muted">
                                {profile.role}
                              </div>
                            </div>
                          </div>
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                              <Check className="h-2.5 w-2.5" />
                              Active
                            </span>
                          ) : (
                            <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                              Switch
                            </span>
                          )}
                        </div>
                        <p className="mt-2.5 text-xs text-ink">{profile.focus}</p>
                        <p className="mt-1 font-mono text-[10px] text-ink-subtle">
                          {profile.email} · {profile.presetId}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Default offer & target buyer */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold tracking-tight text-ink">
                      Default offer &amp; target buyer · {activeProfile.name}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Pre-fills the Researcher command bar for this demo profile.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const defaults = getDemoProfile(activeProfile.id);
                      setOfferDraft(defaults.defaultOffer);
                      setPersonaDraft(defaults.defaultTargetPersona);
                      setDefaultsSaved(false);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[10px] text-ink-muted transition hover:border-ink hover:text-ink"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Use preset defaults
                  </button>
                </div>

                <div className="mt-3 grid gap-3">
                  <div>
                    <label
                      htmlFor="profile-offer"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
                    >
                      Default offer (1–2 lines)
                    </label>
                    <textarea
                      id="profile-offer"
                      rows={3}
                      value={offerDraft}
                      onChange={(e) => {
                        setOfferDraft(e.target.value);
                        setDefaultsSaved(false);
                      }}
                      className="w-full resize-none rounded-lg border border-border bg-canvas px-3 py-2 text-sm leading-relaxed text-ink outline-none transition focus:border-ink"
                    />
                  </div>
                  <div className="max-w-md">
                    <label
                      htmlFor="profile-persona"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
                    >
                      Default target buyer
                    </label>
                    <input
                      id="profile-persona"
                      type="text"
                      value={personaDraft}
                      onChange={(e) => {
                        setPersonaDraft(e.target.value);
                        setDefaultsSaved(false);
                      }}
                      className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition focus:border-ink"
                    />
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveDefaults}
                    disabled={
                      offerDraft.trim().length < 10 || personaDraft.trim().length < 2
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Save defaults
                  </button>
                  {defaultsSaved && (
                    <span className="font-mono text-[11px] text-emerald-700">
                      Saved locally for {activeProfile.name}.
                    </span>
                  )}
                </div>
              </section>

              {/* Fireworks Nexus status & speed test */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold tracking-tight text-ink">
                      Fireworks Nexus status &amp; speed test
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Live check against <span className="font-mono">/api/health</span>{" "}
                      plus a 1-call streaming ping to{" "}
                      <span className="font-mono">/api/stream-test</span> — the API key
                      itself is never exposed.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchHealth()}
                    disabled={healthLoading}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2.5 py-1.5 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${healthLoading ? "animate-spin" : ""}`}
                    />
                    Refresh
                  </button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Status
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          health
                            ? health.fireworksConfigured
                              ? "bg-emerald-500"
                              : "bg-amber-500"
                            : "bg-stone-400"
                        }`}
                      />
                      {health
                        ? health.fireworksConfigured
                          ? "Fireworks configured"
                          : "API key pending"
                        : healthLoading
                          ? "Checking…"
                          : "Unavailable"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Default model
                    </div>
                    <div className="mt-1 truncate font-mono text-xs font-semibold text-ink">
                      {health?.defaultModel ?? "—"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Routed label
                    </div>
                    <div className="mt-1 truncate font-mono text-xs font-semibold text-ink">
                      {health?.defaultModelShort ?? "—"}
                    </div>
                  </div>
                </div>
                {health?.timestamp && (
                  <p className="mt-2 font-mono text-[10px] text-ink-subtle">
                    Checked {formatSavedAt(health.timestamp)}
                  </p>
                )}

                <div className="mt-4 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-ink">
                        Speed test
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        One real streamed call — shows the routed model, real TTFT,
                        and decode tok/s.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleNexusPing()}
                      disabled={pingRunning}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-accent-hover disabled:cursor-wait disabled:opacity-60"
                    >
                      {pingRunning ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Pinging Nexus…
                        </>
                      ) : (
                        <>
                          <Zap className="h-3.5 w-3.5 fill-current" />
                          Run 1-Second Nexus Ping
                        </>
                      )}
                    </button>
                  </div>

                  {pingError && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                      {pingError}
                    </div>
                  )}

                  {pingResult && (
                    <div className="mt-3 rounded-lg border border-accent-border bg-accent-soft p-3">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.8fr_0.8fr_0.9fr_1.1fr]">
                        <div className="col-span-2 min-w-0 sm:col-span-1">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            Routed model
                          </div>
                          <div
                            title={pingResult.model}
                            className="mt-1 truncate font-mono text-xs font-semibold text-ink"
                          >
                            {pingResult.model}
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            TTFT
                          </div>
                          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-ink">
                            {Math.round(pingResult.ttftMs)} ms
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            Decode speed
                          </div>
                          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-ink">
                            {Math.round(pingResult.tokensPerSec)} tok/s
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            Tokens · total
                          </div>
                          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-ink">
                            {pingResult.completionTokens} ·{" "}
                            {(pingResult.elapsedMs / 1000).toFixed(2)}s
                          </div>
                        </div>
                      </div>
                      {pingResult.preview && (
                        <p className="mt-2 border-t border-accent-border pt-2 text-[11px] leading-relaxed text-ink-muted">
                          &ldquo;{pingResult.preview}&rdquo;
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Clear all local data */}
              <section className="rounded-xl border border-red-200 bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-lg">
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-ink">
                      <ShieldCheck className="h-4 w-4 text-ink-muted" />
                      Clear All Local Data
                    </h2>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                      Removes every saved weekly batch, resets demo profile defaults,
                      and clears local Contacted / Replied outcome memory. Nothing
                      leaves this browser.
                    </p>
                  </div>
                  {!confirmClear && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClear(true);
                        setClearedNotice(false);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 transition hover:border-red-300 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear All Local Data
                    </button>
                  )}
                </div>
                {confirmClear && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
                    <p className="text-xs font-semibold text-red-900">
                      Clear everything saved in this browser?
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-red-800">
                      This removes {store.savedBatches.length} saved batch
                      {store.savedBatches.length === 1 ? "" : "es"} and{" "}
                      {memorySummary.totalContacted} outcome mark
                      {memorySummary.totalContacted === 1 ? "" : "s"} for both demo
                      profiles, resets defaults, and cannot be undone.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleClearAllLocalData}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Yes, clear everything
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {clearedNotice && (
                  <p className="mt-2 font-mono text-[11px] text-emerald-700">
                    All local data cleared — workspace reset to the default demo
                    profile.
                  </p>
                )}
              </section>
            </div>
          )}
        </div>
      </div>

      {/* How it works dialog */}
      {howOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHowOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-how-it-works-title"
            className="w-full max-w-lg rounded-xl border border-border bg-surface p-5 shadow-[0_8px_24px_rgba(17,17,16,0.12)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                  How it works
                </div>
                <h2
                  id="app-how-it-works-title"
                  className="mt-1 text-base font-semibold tracking-tight text-ink"
                >
                  Ten accounts, judged and drafted in ~5 seconds
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setHowOpen(false)}
                aria-label="Close"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border bg-canvas text-ink-muted transition hover:border-ink hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <ol className="mt-4 space-y-3">
              {[
                {
                  title: "10-way parallel crawl (3s cap)",
                  body: "Each domain's homepage plus up to 2 subpages (pricing, careers, services, blog, about). SSRF-guarded, hard 3.0s budget per domain — one blocked site never stalls the other nine.",
                },
                {
                  title: "Fireworks Nexus Ultra-fast SSE",
                  body: 'model "nexus" routes to deepseek-v4p1-flash-1214-ultrafast with reasoning_effort "none". The moment a site\'s crawl lands, its row starts streaming live tokens.',
                },
                {
                  title: "Code-summed explainable score",
                  body: 'Segment Fit /30 + Budget Signal /25 + Timing Signal /25 + Contact Access /20 — summed in TypeScript, never trusted from the model. Missing evidence reads "No signal found".',
                },
                {
                  title: "Zero-recrawl ~2s batch re-angle",
                  body: "Switch angle across all qualified drafts in parallel from the cached crawl text — no second crawl — then compare which angle produced stronger grounded hooks.",
                },
              ].map((step, idx) => (
                <li key={step.title} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-ink font-mono text-[10px] font-semibold tabular-nums text-canvas">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink">{step.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="mt-4 border-t border-border pt-3 text-[11px] leading-relaxed text-ink-muted">
              No password, no database, no sending. Demo profiles, saved weekly
              batches, and outcome memory live only in your browser. Salvo ends at
              drafts, a Tuesday/Thursday weekly plan, and CSV export.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
