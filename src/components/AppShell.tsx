"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  CircleHelp,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  SalvoWorkspace,
  type LoadedBatchRequest,
  type WorkspaceApi,
} from "@/components/SalvoWorkspace";
import { WeeklyPlanBoard } from "@/components/WeeklyPlanBoard";
import { SalvoBrand } from "@/components/SalvoLogo";
import { NodePipeline, EMPTY_WORKSPACE_PROGRESS, type WorkspaceProgress } from "@/components/NodePipeline";
import { SectionJumpBar } from "@/components/SectionJumpBar";
import { SenderHealthCard } from "@/components/SenderHealthCard";
import {
  attachInboundTriage,
  computeThreadAnalytics,
  listUnansweredReplies,
  logOutboundEmail,
  recordInboundReply,
  threadHistoryForPrompt,
} from "@/lib/threads";
import { recordCrawlSnapshot } from "@/lib/site-changes";
import { IntegrationsCard } from "@/components/IntegrationsCard";
import { imapPayload, loadIntegrations } from "@/lib/integrations-store";
import {
  addReminder,
  daysFromNow,
  listDueReminders,
  removeReminder,
  type Reminder,
} from "@/lib/reminders";
import { RepliesQueue, type ReplyQueueItem } from "@/components/RepliesQueue";
import { RemindersPanel } from "@/components/RemindersPanel";
import { NodeCanvas } from "@/components/NodeCanvas";
import { WorkspaceSetupDrawer } from "@/components/WorkspaceSetupDrawer";
import { FollowUpQueue } from "@/components/FollowUpQueue";
import { CommandPalette } from "@/components/CommandPalette";
import type { KnownDomainMap } from "@/components/WorkspaceSetupDrawer";
import {
  ANGLE_MEMORY_STORAGE_KEY,
  clearAngleMemory,
  loadAngleMemory,
  setDomainOutcome,
  summarizeAngleMemory,
  type AngleMemoryStore,
} from "@/lib/angle-memory";
import {
  DEMO_WORKSPACE_STORAGE_KEY,
  createDefaultWorkspace,
  deleteSavedBatch,
  loadWorkspace,
  resetWorkspace,
  restoreSavedBatch,
  updateSavedBatch,
  updateWorkspaceDefaults,
  updateWorkspaceName,
  updateWorkspaceCadence,
  updateWorkspaceCompliance,
  type WorkspaceStore,
  type SavedWeeklyBatch,
} from "@/lib/workspace";
import { assignWeeklySlots } from "@/lib/csv";
import type { BatchRowResult, FounderOutcomeStatus } from "@/lib/types";
import type { SetupInputs } from "@/components/WorkspaceSetupDrawer";
import {
  changePassword,
  deleteAccount,
  getCurrentUser,
  logoutAccount,
  type AuthUser,
} from "@/lib/auth";
import {
  deleteOffer,
  loadOffers,
  saveOffer,
  type SavedOffer,
} from "@/lib/offer-library";
import {
  buildFollowupIcs,
  buildWeeklyMarkdown,
  buildWorkspaceBackup,
  restoreWorkspaceBackup,
  triggerDownload,
} from "@/lib/export";
import {
  loadSuppressed,
  suppressDomain,
  unsuppressDomain,
  type SuppressedDomain,
} from "@/lib/suppression";
import { buildOutboundCsvFor, type CsvFormat } from "@/lib/csv";
import {
  computeDueFollowups,
  markFollowupSent,
  snoozeFollowup,
  type DueFollowup,
} from "@/lib/followups";
import { logActivity } from "@/lib/activity";
import {
  appendQualityLog,
  clearQualityLog,
  runGoldenEvals,
  summarizeQualityLog,
} from "@/lib/quality-eval";
import {
  eraseAuxiliaryData,
  loadRetentionDays,
  purgeDomainData,
  purgeOlderThan,
  saveRetentionDays,
} from "@/lib/data-controls";
import {
  ContextHint,
  countSeenHints,
  resetOnboardingHints,
} from "@/components/ContextHint";

interface HealthState {
  ok: boolean;
  fireworksConfigured: boolean;
  defaultModel: string;
  defaultModelShort: string;
  timestamp?: string;
}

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

function batchShortLabel(batch: SavedWeeklyBatch): string {
  if (batch.presetId === "founder-services") return "Services · HVAC";
  if (batch.presetId === "founder-saas") return "SaaS · Dev tools";
  return "Custom batch";
}

export function AppShell() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [store, setStore] = useState<WorkspaceStore>(() =>
    createDefaultWorkspace(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [workspaceProgress, setWorkspaceProgress] = useState<WorkspaceProgress>(
    EMPTY_WORKSPACE_PROGRESS,
  );
  const [viewMode, setViewMode] = useState<"canvas" | "sections">("canvas");
  const workspaceApiRef = useRef<WorkspaceApi | null>(null);
  const [activeBatch, setActiveBatch] = useState<SavedWeeklyBatch | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwNotice, setPwNotice] = useState<string | null>(null);
  const [resetUndo, setResetUndo] = useState<string | null>(null);
  const [batchHidden, setBatchHidden] = useState(false);
  const [workspaceDialogOpen, setWorkspaceDialogOpen] = useState(false);
  const [workspaceNameDraft, setWorkspaceNameDraft] = useState("");
  const [workspaceNameError, setWorkspaceNameError] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameNotice, setRenameNotice] = useState(false);
  const [followupTick, setFollowupTick] = useState(0);
  const [threadTick, setThreadTick] = useState(0);
  const [remindersTick, setRemindersTick] = useState(0);
  const [openAccountRequest, setOpenAccountRequest] = useState<{ domain: string; nonce: number } | null>(null);
  const [imapEnvConfigured, setImapEnvConfigured] = useState<boolean | null>(null);
  const [integrationsTick, setIntegrationsTick] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [siteChecking, setSiteChecking] = useState(false);
  const [siteStatus, setSiteStatus] = useState<string | null>(null);
  const [siteChanges, setSiteChanges] = useState<
    Array<{ domain: string; addedSources: string[]; removedSources: string[]; newLines: string[] }>
  >([]);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cadenceDraft, setCadenceDraft] = useState({ day3: 3, day7: 7, breakup: 14 });
  const [cadenceNotice, setCadenceNotice] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [notifMsg, setNotifMsg] = useState<string | null>(null);
  const [complianceDraft, setComplianceDraft] = useState({
    senderName: "",
    companyAddress: "",
    optOutLine: "",
    appendToDrafts: false,
    bookingUrl: "",
    unsubscribeUrl: "",
  });
  const [complianceNotice, setComplianceNotice] = useState(false);
  const [qualitySummary, setQualitySummary] = useState(() => summarizeQualityLog());
  const goldenResults = useMemo(() => runGoldenEvals(), []);
  const [eraseDomainInput, setEraseDomainInput] = useState("");
  const [eraseConfirm, setEraseConfirm] = useState<string | null>(null);
  const [eraseResult, setEraseResult] = useState<string | null>(null);
  const [retentionDraft, setRetentionDraft] = useState(0);
  const [retentionResult, setRetentionResult] = useState<string | null>(null);
  const [tipsMsg, setTipsMsg] = useState<string | null>(null);
  const [compareA, setCompareA] = useState(0);
  const [compareB, setCompareB] = useState(1);
  const resetUndoTimerRef = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const wasRunningRef = useRef(false);
  const [offers, setOffers] = useState<SavedOffer[]>([]);
  const [suppressed, setSuppressed] = useState<SuppressedDomain[]>([]);
  const [csvFormat, setCsvFormat] = useState<CsvFormat>("salvo");
  const [deletedBatch, setDeletedBatch] = useState<SavedWeeklyBatch | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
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
  const setupParamHandledRef = useRef(false);

  const refreshMemory = useCallback(() => {
    setMemoryStore(loadAngleMemory());
  }, []);

  const scrollToSection = useCallback((id: string) => {
    if (typeof window !== "undefined") {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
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
    const current = getCurrentUser();
    if (!current) {
      setUser(null);
      router.replace("/login");
      return;
    }
    setUser(current);
    // One-time cleanup: wipe previously saved batches / outcome marks so the
    // workspace starts from a clean slate.
    try {
      const CLEANUP_FLAG = "salvo_storage_reset_v2";
      if (typeof window !== "undefined" && !window.localStorage.getItem(CLEANUP_FLAG)) {
        window.localStorage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
        window.localStorage.removeItem(ANGLE_MEMORY_STORAGE_KEY);
        window.localStorage.setItem(CLEANUP_FLAG, "1");
      }
    } catch {
      // Ignore storage access errors (private mode etc.).
    }
    const loaded = loadWorkspace();
    setStore(loaded);
    setMemoryStore(loadAngleMemory());
    setRenameDraft(loaded.name);
    const latest = loaded.savedBatches[0] ?? null;
    setActiveBatch(latest);
    if (!loaded.name) {
      // First visit: create + name a workspace before anything else.
      setWorkspaceDialogOpen(true);
      setWorkspaceNameDraft("");
    } else if (latest) {
      setLoadedBatchRequest({ batch: latest, nonce: nextNonce() });
    } else if (loaded.savedBatches.length === 0 && window.location.search === "") {
      // Clean workspace: open the setup form so the user can fill it right away.
      setSetupOpen(true);
    }
    setOffers(loadOffers());
    setSuppressed(loadSuppressed());
    try {
      setLastBackupAt(window.localStorage.getItem("salvo_last_backup_v1"));
      setWebhookUrl(window.localStorage.getItem("salvo_webhook_url_v1") ?? "");
    } catch {
      // ignore
    }
    setRetentionDraft(loadRetentionDays());
    setHydrated(true);
    void fetchHealth();
  }, [fetchHealth, router]);

  useEffect(() => {
    setCadenceDraft({ ...store.cadence });
  }, [store.cadence]);

  useEffect(() => {
    setComplianceDraft({
      senderName: store.compliance.senderName,
      companyAddress: store.compliance.companyAddress,
      optOutLine: store.compliance.optOutLine,
      appendToDrafts: store.compliance.appendToDrafts,
      bookingUrl: store.compliance.bookingUrl ?? "",
      unsubscribeUrl: store.compliance.unsubscribeUrl ?? "",
    });
  }, [store.compliance]);

  // Cmd/Ctrl+K opens the command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const bumpThreads = () => setThreadTick((t) => t + 1);
    const bumpReminders = () => setRemindersTick((t) => t + 1);
    window.addEventListener("salvo-thread-change", bumpThreads);
    window.addEventListener("salvo-reminders-change", bumpReminders);
    return () => {
      window.removeEventListener("salvo-thread-change", bumpThreads);
      window.removeEventListener("salvo-reminders-change", bumpReminders);
    };
  }, []);

  const openAccountConversation = useCallback((domain: string) => {
    setOpenAccountRequest({ domain, nonce: Date.now() });
    setViewMode("canvas");
  }, []);

  // Unibox-style queue: inbound replies whose latest message awaits an answer.
  const unansweredReplies = useMemo<ReplyQueueItem[]>(() => {
    const rowByDomain = new Map<string, BatchRowResult>();
    for (const b of store.savedBatches) {
      for (const r of b.rows) {
        const k = r.domain.toLowerCase();
        if (!rowByDomain.has(k)) rowByDomain.set(k, r);
      }
    }
    const out: ReplyQueueItem[] = [];
    for (const item of listUnansweredReplies()) {
      const row = rowByDomain.get(item.domain) ?? null;
      if (!row) continue;
      out.push({
        domain: item.domain,
        companyName: row.companyName || item.domain,
        message: item.message,
        row,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.savedBatches, threadTick]);

  const dueReminders = useMemo(
    () => listDueReminders(new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remindersTick],
  );

  const threadAnalytics = useMemo(
    () => computeThreadAnalytics(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [threadTick],
  );

  const handleReminderSnooze = useCallback((r: Reminder) => {
    addReminder(r.domain, { companyName: r.companyName, dueAt: daysFromNow(7), note: r.note });
    logActivity(r.domain, "followup", "Reconnect reminder snoozed 7 days");
  }, []);

  const handleReminderDismiss = useCallback((domain: string) => {
    removeReminder(domain);
    logActivity(domain, "note", "Reconnect reminder marked done");
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/sync-replies")
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => {
        if (!cancelled) setImapEnvConfigured(Boolean(d.configured));
      })
      .catch(() => {
        if (!cancelled) setImapEnvConfigured(false);
      });
    const bump = () => setIntegrationsTick((t) => t + 1);
    window.addEventListener("salvo-integrations-change", bump);
    return () => {
      cancelled = true;
      window.removeEventListener("salvo-integrations-change", bump);
    };
  }, []);

  const imapConfigured = Boolean(loadIntegrations().imap) || imapEnvConfigured === true;

  // Domains worth re-checking for site changes: accounts already contacted (or beyond).
  const monitoredDomains = useMemo(() => {
    const rowsByDomain = new Map<string, BatchRowResult>();
    for (const b of store.savedBatches) {
      for (const r of b.rows) {
        if (r.status !== "done" || r.verdict === "skip") continue;
        const k = r.domain.toLowerCase();
        if (!rowsByDomain.has(k)) rowsByDomain.set(k, r);
      }
    }
    const suppressedSet = new Set(suppressed.map((e) => e.domain.toLowerCase()));
    const out: string[] = [];
    for (const [domain, row] of rowsByDomain) {
      if (suppressedSet.has(domain)) continue;
      const st = memoryStore.outcomes[domain]?.status;
      if (st === "contacted" || st === "replied" || st === "meeting" || st === "won") {
        out.push(row.domain);
      }
    }
    return out.slice(0, 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.savedBatches, memoryStore, suppressed]);

  const handleSyncReplies = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncStatus(null);
    try {
      const rowsByDomain = new Map<string, BatchRowResult>();
      for (const b of store.savedBatches) {
        for (const r of b.rows) {
          const k = r.domain.toLowerCase();
          if (!rowsByDomain.has(k)) rowsByDomain.set(k, r);
        }
      }
      const domains = Array.from(rowsByDomain.keys());
      if (domains.length === 0) {
        setSyncStatus("No tracked domains yet — run a batch first.");
        return;
      }
      let since = new Date(Date.now() - 7 * 86_400_000).toISOString();
      try {
        const saved = window.localStorage.getItem("salvo_last_imap_sync_v1");
        if (saved && !Number.isNaN(new Date(saved).getTime())) {
          since = new Date(new Date(saved).getTime() - 86_400_000).toISOString();
        }
      } catch {
        // ignore
      }
      const imap = imapPayload();
      const res = await fetch("/api/sync-replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domains, since, ...(imap ? { imap } : {}) }),
      });
      const data = (await res.json()) as {
        replies?: Array<{ externalId: string; from: string; domain: string; subject: string; text: string; date: string }>;
        error?: string;
      };
      if (!res.ok || data.error) {
        setSyncStatus(data.error || "Reply sync failed.");
        return;
      }
      const ws = loadWorkspace();
      let imported = 0;
      for (const reply of data.replies ?? []) {
        // Map sender domain (or its parent) to a tracked row domain
        const sender = reply.domain.toLowerCase();
        let matched = rowsByDomain.get(sender);
        if (!matched) {
          for (const [k, r] of rowsByDomain) {
            if (sender.endsWith(`.${k}`)) {
              matched = r;
              break;
            }
          }
        }
        if (!matched) continue;
        const domain = matched.domain.toLowerCase();
        const history = threadHistoryForPrompt(domain, 8);
        const msg = recordInboundReply(domain, reply.text, { at: reply.date, externalId: reply.externalId });
        if (!msg) continue; // already imported earlier
        try {
          const tRes = await fetch("/api/reply", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              replyText: reply.text,
              companyName: matched.companyName,
              offer: ws.defaults.offer,
              senderName: ws.compliance.senderName,
              history,
            }),
          });
          const tData = await tRes.json();
          if (tRes.ok && !tData.error) attachInboundTriage(domain, msg.id, tData);
        } catch {
          // triage is best-effort; the reply is already in the thread
        }
        logActivity(domain, "note", `Reply synced from mailbox (${reply.from})`);
        imported += 1;
      }
      try {
        window.localStorage.setItem("salvo_last_imap_sync_v1", new Date().toISOString());
      } catch {
        // ignore
      }
      setThreadTick((t) => t + 1);
      setSyncStatus(
        imported > 0
          ? `${imported} new repl${imported === 1 ? "y" : "ies"} imported & triaged`
          : "No new replies in the mailbox",
      );
    } catch {
      setSyncStatus("Network error — try again.");
    } finally {
      setSyncing(false);
    }
  }, [syncing, store.savedBatches]);

  const handleRecheckSites = useCallback(async () => {
    if (siteChecking || monitoredDomains.length === 0) return;
    setSiteChecking(true);
    setSiteStatus(null);
    setSiteChanges([]);
    try {
      const res = await fetch("/api/site-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domains: monitoredDomains }),
      });
      const data = (await res.json()) as {
        results?: Array<{
          domain: string;
          status: string;
          error?: string;
          pages: Array<{ source: string; excerpt: string }>;
        }>;
        error?: string;
      };
      if (!res.ok || data.error) {
        setSiteStatus(data.error || "Site re-check failed.");
        return;
      }
      const results = data.results ?? [];
      let okCount = 0;
      const changed: Array<{ domain: string; addedSources: string[]; removedSources: string[]; newLines: string[] }> = [];
      for (const r of results) {
        if (r.status !== "ok") continue;
        okCount += 1;
        const change = recordCrawlSnapshot(
          r.domain,
          r.pages.map((pg) => ({ source: pg.source, text: pg.excerpt })),
        );
        if (change && change.changed) {
          changed.push({
            domain: r.domain,
            addedSources: change.addedSources,
            removedSources: change.removedSources,
            newLines: change.newLines.slice(0, 3),
          });
          logActivity(
            r.domain,
            "note",
            `Site changed: ${change.newLines[0]?.slice(0, 80) || "pages updated"}`,
          );
        }
      }
      try {
        window.localStorage.setItem("salvo_sitecheck_at_v1", new Date().toISOString());
      } catch {
        // ignore
      }
      setSiteChanges(changed);
      setSiteStatus(`${okCount}/${results.length} re-crawled · ${changed.length} changed`);
    } catch {
      setSiteStatus("Network error — try again.");
    } finally {
      setSiteChecking(false);
    }
  }, [siteChecking, monitoredDomains]);

  // Local browser notification once per day when follow-ups are due (app open).
  const dueFollowups = useMemo(
    () => computeDueFollowups(store.savedBatches, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.savedBatches, store.cadence, memoryStore, suppressed, followupTick],
  );
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (dueFollowups.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (window.localStorage.getItem("salvo_notified_date") === today) return;
      window.localStorage.setItem("salvo_notified_date", today);
    } catch {
      return;
    }
    new Notification(`Salvo: ${dueFollowups.length} follow-up${dueFollowups.length === 1 ? "" : "s"} due`, {
      body: dueFollowups.slice(0, 3).map((d) => `${d.companyName} · ${d.label}`).join("\n"),
      icon: "/icon-192.png",
    });
  }, [dueFollowups]);

  useEffect(() => {
    setQualitySummary(summarizeQualityLog());
  }, [store.savedBatches, memoryStore]);

  // Screen-reader announcements for batch start/finish (polite live region).
  useEffect(() => {
    const running = workspaceProgress.running;
    if (running && !wasRunningRef.current) {
      setAnnouncement(
        `Batch started for ${workspaceProgress.totalRows || "your"} accounts.`,
      );
    } else if (!running && wasRunningRef.current) {
      const total = workspaceProgress.totalRows;
      setAnnouncement(
        total
          ? `Batch finished: ${workspaceProgress.completedRows} of ${total} researched${
              workspaceProgress.blockedRows
                ? `, ${workspaceProgress.blockedRows} blocked`
                : ""
            }.`
          : "Batch finished.",
      );
    }
    wasRunningRef.current = running;
  }, [workspaceProgress]);

  const handleCreateWorkspace = useCallback(() => {
    const name = workspaceNameDraft.trim();
    if (name.length < 2) {
      setWorkspaceNameError("Give your workspace a name (at least 2 characters).");
      return;
    }
    const next = updateWorkspaceName(name);
    setStore(next);
    setRenameDraft(next.name);
    setWorkspaceDialogOpen(false);
    setWorkspaceNameError(null);
    if (next.savedBatches.length === 0 && window.location.search === "") {
      setSetupOpen(true);
    }
  }, [workspaceNameDraft]);

  const handleRenameWorkspace = useCallback(() => {
    const name = renameDraft.trim();
    if (name.length < 2) return;
    const next = updateWorkspaceName(name);
    setStore(next);
    setRenameNotice(true);
    setTimeout(() => setRenameNotice(false), 2000);
  }, [renameDraft]);

  const handleSignOut = useCallback(() => {
    logoutAccount();
    router.push("/login");
  }, [router]);

  const handleSwitchAccount = useCallback(() => {
    logoutAccount();
    router.push("/login?switch=1");
  }, [router]);

  // ?setup=1 — open the setup form directly (from landing CTA)
  useEffect(() => {
    if (setupParamHandledRef.current) return;
    if (searchParams.get("setup") !== "1") return;
    setupParamHandledRef.current = true;
    setSetupOpen(true);
    router.replace("/app", { scroll: false });
  }, [router, searchParams]);

  const workspaceDefaults = store.defaults;
  const savedOffer = workspaceDefaults.offer;
  const savedPersona = workspaceDefaults.targetPersona;
  const profileBatches = store.savedBatches;
  const memorySummary = useMemo(
    () => summarizeAngleMemory(memoryStore),
    [memoryStore],
  );
  const knownDomains = useMemo<KnownDomainMap>(() => {
    const map: KnownDomainMap = {};
    for (const b of store.savedBatches) {
      for (const r of b.rows) {
        if (r.status !== "done") continue;
        map[r.domain.toLowerCase()] = {
          label: formatSavedAt(b.savedAt),
          kind: r.verdict === "skip" ? "seen" : "seen",
        };
      }
    }
    for (const [domain, entry] of Object.entries(memoryStore.outcomes)) {
      map[domain.toLowerCase()] = {
        label: formatSavedAt(entry.updatedAt),
        kind: entry.status,
      };
    }
    for (const item of suppressed) {
      map[item.domain.toLowerCase()] = {
        label: item.label ?? formatSavedAt(item.addedAt),
        kind: "suppressed",
      };
    }
    return map;
  }, [store.savedBatches, memoryStore.outcomes, suppressed]);

  const handleToggleSuppress = useCallback((domain: string, on: boolean, label?: string) => {
    const next = on ? suppressDomain(domain, label) : unsuppressDomain(domain);
    setSuppressed(next);
  }, []);

  const handleUpdateRowDraft = useCallback(
    (
      rowId: string,
      patch: Partial<{
        emailSubject: string;
        emailSubjectAlt: string;
        emailBody: string;
        followupDay3: string;
        followupDay7: string;
        linkedinDm: string;
      }>,
    ) => {
      const target = activeBatch;
      if (!target) return;
      const editedRow = target.rows.find((r) => r.id === rowId);
      appendQualityLog({
        type: "draft_edit",
        domain: editedRow?.domain ?? rowId,
        field: Object.keys(patch).join(","),
      });
      const updated = {
        ...target,
        rows: target.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
      };
      const next = updateSavedBatch(updated);
      setStore(next);
      setActiveBatch(updated);
    },
    [activeBatch],
  );

  useEffect(() => {
    setOfferDraft(savedOffer);
    setPersonaDraft(savedPersona);
  }, [savedOffer, savedPersona]);

  // Close the How-it-works dialog on Esc
  useEffect(() => {
    if (!howOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHowOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [howOpen]);



  const handleBatchSaved = useCallback((batch: SavedWeeklyBatch) => {
    setStore(loadWorkspace());
    setActiveBatch(batch);
    setBatchHidden(false);
  }, []);

  const handleActiveBatchChange = useCallback((batch: SavedWeeklyBatch) => {
    setActiveBatch(batch);
  }, []);

  const handleSetOutcome = useCallback(
    (row: BatchRowResult, status: FounderOutcomeStatus) => {
      if (status === "contacted") {
        // Log the first email into the conversation thread (idempotent per domain).
        logOutboundEmail(row.domain, {
          step: "day0",
          subject: row.emailSubject,
          body: row.emailBody,
        });
      }
      setMemoryStore((prev) =>
        setDomainOutcome(prev, {
          domain: row.domain,
          companyName: row.companyName,
          angle: row.angle,
          status,
        }),
      );
      logActivity(
        row.domain,
        "status",
        status === "none" ? "Status reset to Not contacted" : `Status set to ${status.replace("_", " ")}`,
      );
    },
    [],
  );

  const handleFollowupCopy = useCallback((item: DueFollowup) => {
    const text = `Subject: ${item.subject}\n\n${item.body}`;
    navigator.clipboard?.writeText(text).catch(() => {});
  }, []);

  const handleFollowupMarkSent = useCallback((item: DueFollowup) => {
    markFollowupSent(item.domain, item.step);
    logOutboundEmail(item.domain, {
      step: item.step,
      subject: item.subject,
      body: item.body,
    });
    logActivity(item.domain, "followup", `${item.label} follow-up marked sent`);
    setFollowupTick((t) => t + 1);
  }, []);

  const handleFollowupSnooze = useCallback((item: DueFollowup) => {
    snoozeFollowup(item.domain, 2);
    logActivity(item.domain, "followup", `${item.label} follow-up snoozed 2 days`);
    setFollowupTick((t) => t + 1);
  }, []);

  const handleFollowupNotInterested = useCallback(
    (item: DueFollowup) => {
      handleSetOutcome(item.row, "lost");
      const next = suppressDomain(item.domain, item.companyName);
      setSuppressed(next);
      logActivity(item.domain, "suppress", "Marked not interested — suppressed permanently");
      setFollowupTick((t) => t + 1);
    },
    [handleSetOutcome],
  );

  const handleOpenSetup = useCallback(() => {
    setSetupOpen(true);
  }, []);

  const handleOpenSavedBatch = useCallback(
    (batch: SavedWeeklyBatch) => {
      setLoadedBatchRequest({ batch, nonce: nextNonce() });
      setActiveBatch(batch);
      setBatchHidden(false);
      refreshMemory();
      scrollToSection("flow");
    },
    [scrollToSection, refreshMemory],
  );

  const handleOpenWeeklyPlan = useCallback(
    (batch: SavedWeeklyBatch) => {
      setActiveBatch(batch);
      setBatchHidden(false);
      refreshMemory();
      scrollToSection("this-week");
    },
    [refreshMemory, scrollToSection],
  );

  const handleDeleteSavedBatch = useCallback(
    (batchId: string) => {
      const victim = store.savedBatches.find((b) => b.id === batchId) ?? null;
      if (victim) {
        setDeletedBatch(victim);
        if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = window.setTimeout(() => setDeletedBatch(null), 7000);
      }
      const next = deleteSavedBatch(batchId);
      setStore(next);
      setActiveBatch((prev) => {
        if (prev && prev.id === batchId) {
          return next.savedBatches[0] ?? null;
        }
        return prev;
      });
    },
    [store.savedBatches],
  );

  const handleUndoDelete = useCallback(() => {
    if (!deletedBatch) return;
    const next = restoreSavedBatch(deletedBatch);
    setStore(next);
    setActiveBatch(deletedBatch);
    setDeletedBatch(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
  }, [deletedBatch]);

  const handleSaveDefaults = useCallback(() => {
    const next = updateWorkspaceDefaults({
      offer: offerDraft,
      targetPersona: personaDraft,
    });
    setStore(next);
    setDefaultsSaved(true);
  }, [offerDraft, personaDraft]);

  const handleClearAllLocalData = useCallback(() => {
    // Snapshot everything first so Reset data can be undone within a few seconds.
    const snapshot = buildWorkspaceBackup();
    const previousName = store.name;
    clearAngleMemory();
    const reset = resetWorkspace();
    const next = previousName ? updateWorkspaceName(previousName) : reset;
    try {
      window.localStorage.removeItem("salvo_offer_library_v1");
      window.localStorage.removeItem("salvo_suppression_v1");
    } catch {
      // Ignore
    }
    eraseAuxiliaryData();
    setStore(next);
    setMemoryStore(loadAngleMemory());
    setOffers([]);
    setSuppressed([]);
    setActiveBatch(null);
    setLoadedBatchRequest(null);
    setWorkspaceNonce((n) => n + 1);
    setConfirmClear(false);
    setClearedNotice(true);
    setResetUndo(snapshot);
    if (resetUndoTimerRef.current) window.clearTimeout(resetUndoTimerRef.current);
    resetUndoTimerRef.current = window.setTimeout(() => setResetUndo(null), 8000);
  }, [store.name]);

  const handleUndoReset = useCallback(() => {
    if (!resetUndo) return;
    const res = restoreWorkspaceBackup(resetUndo);
    if (!res.ok) return;
    const ws = loadWorkspace();
    setStore(ws);
    setMemoryStore(loadAngleMemory());
    setOffers(loadOffers());
    setSuppressed(loadSuppressed());
    const latest = ws.savedBatches[0] ?? null;
    setActiveBatch(latest);
    setBatchHidden(false);
    setLoadedBatchRequest(latest ? { batch: latest, nonce: nextNonce() } : null);
    setWorkspaceNonce((n) => n + 1);
    setClearedNotice(false);
    setResetUndo(null);
    if (resetUndoTimerRef.current) window.clearTimeout(resetUndoTimerRef.current);
  }, [resetUndo]);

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

  const weeklyBatch = batchHidden ? null : (activeBatch ?? profileBatches[0] ?? null);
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
  const jumpItems = useMemo(() => {
    const items: Array<{ id: string; label: string; badge?: string }> = [
      { id: "flow", label: "Flow" },
    ];
    if (weeklyBatch) items.push({ id: "results", label: "Results" });
    items.push({
      id: "today",
      label: "Today",
      badge: dueFollowups.length > 0 ? `${dueFollowups.length}` : undefined,
    });
    items.push({
      id: "this-week",
      label: "This week",
      badge: weeklyTueCount > 0 ? `${weeklyTueCount} Tue` : undefined,
    });
    items.push({ id: "batches", label: "Batches" });
    items.push({ id: "settings", label: "Settings" });
    return items;
  }, [weeklyBatch, weeklyTueCount, dueFollowups.length]);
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

  if (user === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas font-mono text-xs text-ink-subtle">
        Checking account…
      </div>
    );
  }
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas font-mono text-xs text-ink-subtle">
        Redirecting to sign in…
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col bg-canvas text-ink ${
        viewMode === "canvas"
          ? "h-[100dvh] overflow-hidden"
          : "min-h-screen"
      }`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-canvas">
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <SalvoBrand href="/" size="md" />
            <span className="hidden h-4 w-px bg-border sm:inline-block" />
            <span className="hidden font-mono text-[10px] text-ink-subtle md:inline">
              {store.name || "Workspace"} · {user.name}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => scrollToSection("settings")}
              title={`Fireworks Nexus: ${nexusStatus}${
                health ? ` · model ${health.defaultModel}` : ""
              }`}
              aria-label={`Fireworks Nexus status: ${nexusStatus}. Open profile settings`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-1.5 font-mono text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink sm:px-2 sm:py-1"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${nexusDotClass}`} />
              <span className="hidden sm:inline">
                Nexus<span className="hidden md:inline"> · {nexusStatus}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Search (Cmd+K)"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden rounded border border-border bg-canvas px-1 font-mono text-[9px] md:inline">⌘K</kbd>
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
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* View bar: canvas <-> sections toggle (+ section jump links in sections mode) */}
      <div className="sticky top-14 z-20 border-b border-border bg-canvas">
        <div className="flex h-10 items-center justify-between gap-2 px-4 sm:px-6">
          {viewMode === "sections" ? (
            <SectionJumpBar items={jumpItems} inline />
          ) : (
            <span className="flex min-w-0 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-subtle">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span className="truncate">Full node canvas</span>
              <span className="hidden font-normal normal-case tracking-normal text-ink-subtle lg:inline">
                · drag to pan · scroll to zoom
              </span>
            </span>
          )}
          <div
            role="group"
            aria-label="Workspace view"
            className="flex shrink-0 items-center rounded-md border border-border bg-surface p-0.5"
          >
            <button
              type="button"
              data-view-toggle="canvas"
              aria-pressed={viewMode === "canvas"}
              onClick={() => setViewMode("canvas")}
              className={`cursor-pointer rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
                viewMode === "canvas"
                  ? "bg-ink text-canvas"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Canvas
            </button>
            <button
              type="button"
              data-view-toggle="sections"
              aria-pressed={viewMode === "sections"}
              onClick={() => setViewMode("sections")}
              className={`cursor-pointer rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
                viewMode === "sections"
                  ? "bg-ink text-canvas"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Sections
            </button>
          </div>
        </div>
      </div>

      <div
        id="main-content"
        tabIndex={-1}
        className={`min-w-0 flex-1 outline-none ${
          viewMode === "canvas" ? "flex min-h-0 flex-col overflow-hidden" : ""
        }`}
      >
        {viewMode === "canvas" && (
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <NodeCanvas
              batch={weeklyBatch}
              profileName={store.name || "Local workspace"}
              workspaceName={store.name}
              profileRole=""
              memoryStore={memoryStore}
              progress={workspaceProgress}
              nexusStatus={nexusStatus}
              onSetOutcome={handleSetOutcome}
              onOpenSetup={handleOpenSetup}
              apiRef={workspaceApiRef}
              followUpsDue={dueFollowups.length}
              savedBatches={store.savedBatches}
              onOpenBatch={handleOpenSavedBatch}
              onClearAllData={handleClearAllLocalData}
              suppressedDomains={suppressed.map((e) => e.domain)}
              onToggleSuppressed={handleToggleSuppress}
              onUpdateRowDraft={handleUpdateRowDraft}
              openAccountRequest={openAccountRequest}
              onOpenSections={(id) => {
                setViewMode("sections");
                if (id) setTimeout(() => scrollToSection(id), 80);
              }}
            />
          </div>
        )}
        <div className={viewMode === "sections" ? "block" : "hidden"}>
        {/* Hero: greeting + honest KPIs + quick-start */}
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-5 sm:px-6">
              {/* Greeting */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                    Local workspace · no login · no database
                  </p>
                  <h1 className="mt-1.5 font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-ink">
                    Your weekly 10 accounts
                  </h1>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">
                    Fill the setup form with what you sell, who you sell to, and your
                    10 domains. Everything here is computed from real runs and outcome
                    marks saved in this browser.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenSetup}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
                >
                  <Zap className="h-3.5 w-3.5 fill-current" />
                  Fill setup form
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>


          {hydrated && dueFollowups.length > 0 && (
            <button
              type="button"
              onClick={() => scrollToSection("today")}
              className="animate-fade-up flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-left transition hover:border-accent"
            >
              <span className="flex items-center gap-2 text-xs font-bold text-ink">
                <span className="animate-pulse-dot h-2 w-2 rounded-full bg-accent" />
                {dueFollowups.length} follow-up{dueFollowups.length === 1 ? "" : "s"} due today
                <span className="font-normal text-ink-muted">
                  · {dueFollowups.slice(0, 2).map((d) => d.companyName).join(", ")}
                  {dueFollowups.length > 2 ? ` +${dueFollowups.length - 2}` : ""}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold text-accent">
                Open queue
                <ArrowRight className="h-3 w-3" />
              </span>
            </button>
          )}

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
                        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                          Founder quick-start
                        </p>
                        <h2 className="mt-1 text-base font-bold tracking-tight text-ink">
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
                          title: "Fill the setup form",
                          body: "Open the setup form and add what you sell, who you sell to, and your 10 domains — four fields, one form.",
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
                          className="flex items-start gap-2.5 rounded-lg border border-border bg-canvas p-3 transition-colors hover:border-border-strong"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-ink font-mono text-[10px] font-bold tabular-nums text-canvas">
                            {idx + 1}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-ink">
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

            </div>
          ) : (
            <>
              {/* 4 honest local KPI cards */}
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="animate-fade-up stagger-1 rounded-xl border border-border bg-surface px-4 py-3.5 transition-colors hover:border-border-strong">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Batches Run
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                    {kpis.batchesRun}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    real batches saved locally
                  </div>
                </div>
                <div className="animate-fade-up stagger-2 rounded-xl border border-border bg-surface px-4 py-3.5 transition-colors hover:border-border-strong">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Accounts Judged
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                    {kpis.accountsJudged}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    across your saved batches
                  </div>
                </div>
                <div className="animate-fade-up stagger-3 rounded-xl border border-border bg-surface px-4 py-3.5 transition-colors hover:border-border-strong">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Worth Tuesday
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">
                    {kpis.worthTuesday}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    Contact verdicts in saved batches
                  </div>
                </div>
                <div className="animate-fade-up stagger-4 rounded-xl border border-border bg-surface px-4 py-3.5 transition-colors hover:border-border-strong">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    Contacted / Replied
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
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
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                        Continue this week&apos;s batch
                      </p>
                      <h2 className="mt-1 truncate text-base font-bold tracking-tight text-canvas">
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
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
                      >
                        Open Weekly Plan
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenSavedBatch(weeklyBatch)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-canvas/25 px-3.5 py-2 text-xs font-bold text-canvas transition hover:border-canvas"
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
                      <h2 className="text-sm font-bold tracking-tight text-ink">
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
                            <span className="truncate text-xs font-bold text-ink">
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

              {/* Batch funnel — real counts from this batch + local marks */}
              {weeklyBatch && (() => {
                const done = weeklyBatch.rows.filter((r) => r.status === "done");
                const worth = done.filter((r) => r.verdict === "contact").length;
                const domains = new Set(done.map((r) => r.domain.toLowerCase()));
                let reached = 0;
                let replied = 0;
                for (const entry of Object.values(memoryStore.outcomes)) {
                  if (!domains.has(entry.domain.toLowerCase())) continue;
                  if (entry.status === "replied") { reached += 1; replied += 1; }
                  else if (entry.status === "contacted") reached += 1;
                }
                const stages = [
                  { label: "Researched", value: done.length, color: "bg-ink" },
                  { label: "Worth Tuesday", value: worth, color: "bg-emerald-600" },
                  { label: "Contacted", value: reached, color: "bg-accent" },
                  { label: "Replied", value: replied, color: "bg-emerald-700" },
                ];
                const max = Math.max(1, done.length);
                return (
                  <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold tracking-tight text-ink">
                        Batch funnel
                      </h2>
                      <span className="font-mono text-[10px] text-ink-subtle">
                        this batch + your local Contacted / Replied marks
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {stages.map((st) => (
                        <div key={st.label} className="rounded-lg border border-border bg-canvas p-3">
                          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                            {st.label}
                          </div>
                          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                            {st.value}
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className={`bar-grow h-full rounded-full ${st.color}`}
                              style={{ width: `${Math.round((st.value / max) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })()}

            </>
          )}
        </div>

        {/* Today: follow-up queue (Day 3 / Day 7 / break-up due) */}
        <div id="today" className="scroll-mt-28 mx-auto flex w-full max-w-[1200px] flex-col gap-3 px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                Today · inbox
              </p>
              <h2 className="mt-1 font-display text-[26px] font-extrabold leading-none tracking-[-0.02em] text-ink">
                Today · {unansweredReplies.length + dueReminders.length + dueFollowups.length} waiting
              </h2>
            </div>
            <span className="font-mono text-[10px] text-ink-subtle">
              {unansweredReplies.length} replies · {dueReminders.length} reminders · {dueFollowups.length} follow-ups · cadence {store.cadence.day3}d / {store.cadence.day7}d / break-up {store.cadence.breakup}d
            </span>
          </div>

          {(imapConfigured || monitoredDomains.length > 0) && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {imapConfigured && (
                  <button
                    type="button"
                    onClick={() => void handleSyncReplies()}
                    disabled={syncing}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink transition hover:border-ink disabled:opacity-50"
                  >
                    {syncing ? "Syncing mailbox…" : "Sync replies from mailbox (IMAP)"}
                  </button>
                )}
                {monitoredDomains.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleRecheckSites()}
                    disabled={siteChecking}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink transition hover:border-ink disabled:opacity-50"
                  >
                    {siteChecking
                      ? "Re-crawling contacted sites…"
                      : `Re-check contacted sites (${monitoredDomains.length})`}
                  </button>
                )}
                {syncStatus && <span className="font-mono text-[10px] text-ink-muted">{syncStatus}</span>}
                {siteStatus && <span className="font-mono text-[10px] text-ink-muted">{siteStatus}</span>}
              </div>
              {siteChanges.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-900">
                    Site changes detected
                  </div>
                  <ul className="mt-1 space-y-1 text-[11px] leading-relaxed text-amber-950">
                    {siteChanges.map((c) => (
                      <li key={c.domain}>
                        <button
                          type="button"
                          onClick={() => openAccountConversation(c.domain)}
                          className="cursor-pointer font-bold underline decoration-amber-400 underline-offset-2 hover:decoration-amber-900"
                        >
                          {c.domain}
                        </button>
                        {c.addedSources.length > 0 ? ` · new pages: ${c.addedSources.join(", ")}` : ""}
                        {c.removedSources.length > 0 ? ` · removed: ${c.removedSources.join(", ")}` : ""}
                        {c.newLines.length > 0 ? ` · ${c.newLines[0].slice(0, 90)}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {unansweredReplies.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Replies awaiting your answer
                </h3>
                <span className="font-mono text-[10px] text-ink-subtle">
                  from conversation threads · AI triage attached
                </span>
              </div>
              <RepliesQueue items={unansweredReplies} onOpen={openAccountConversation} />
            </div>
          )}

          {dueReminders.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Reconnect reminders due
                </h3>
                <span className="font-mono text-[10px] text-ink-subtle">
                  from &ldquo;not now&rdquo; replies · sequence is paused, lead is not lost
                </span>
              </div>
              <RemindersPanel
                items={dueReminders}
                onOpen={openAccountConversation}
                onSnooze={handleReminderSnooze}
                onDismiss={handleReminderDismiss}
              />
            </div>
          )}

          {dueFollowups.length > 0 && (
            <ContextHint id="today-queue">
              These are due from your <strong>Contacted</strong> marks + cadence. Copy the draft,
              mark it sent, snooze, or mark not interested (auto-suppresses).
            </ContextHint>
          )}
          <FollowUpQueue
            items={dueFollowups}
            onCopy={handleFollowupCopy}
            onMarkSent={handleFollowupMarkSent}
            onSnooze={handleFollowupSnooze}
            onNotInterested={handleFollowupNotInterested}
          />
        </div>

        {/* Flow: node pipeline + live researcher engine */}
        <div id="flow" className="scroll-mt-28 flex flex-col gap-5">
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
            <ContextHint id="flow-setup">
              Fill the setup form once — Salvo crawls 10 live sites, judges them, and drafts
              3-touch emails. On the canvas, press <strong>?</strong> for shortcuts and <strong>⌘K</strong> to search.
            </ContextHint>
            <NodePipeline
              batch={weeklyBatch}
              memoryStore={memoryStore}
              progress={workspaceProgress}
            />
          </div>
          <SalvoWorkspace
            key={`workspace-${workspaceNonce}`}
            embedded
            active
            profileId="local"
            initialOffer={savedOffer}
            initialPersona={savedPersona}
            initialDomains=""
            loadedBatchRequest={loadedBatchRequest}
            onBatchSaved={handleBatchSaved}
            onActiveBatchChange={handleActiveBatchChange}
            onMemoryChange={refreshMemory}
            onProgressChange={setWorkspaceProgress}
            apiRef={workspaceApiRef}
            suppressedDomains={suppressed.map((e) => e.domain)}
            onToggleSuppressed={handleToggleSuppress}
            onNewWeek={() => {
              setActiveBatch(null);
              setBatchHidden(true);
            }}
          />
        </div>

        {/* This week: Tuesday / Thursday / Skip board */}
        <div id="this-week" className="scroll-mt-28">
          <WeeklyPlanBoard
            batch={weeklyBatch}
            memoryStore={memoryStore}
            onSetOutcome={handleSetOutcome}
            onRunPreset={() => handleOpenSetup()}
            onUpdateRowDraft={handleUpdateRowDraft}
          />
        </div>

        {/* Recent saved batches */}
        <div id="batches" className="scroll-mt-28 mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-5 sm:px-6">
              <ContextHint id="batches-history">
                Compare any two batches and export your trend CSV — every number comes from real
                local runs and outcome marks.
              </ContextHint>

              {store.savedBatches.length > 0 && (() => {
                const angles = Array.from(
                  new Set(store.savedBatches.flatMap((b) => b.rows.filter((r) => r.status === "done" && r.verdict !== "skip").map((r) => r.angle))),
                );
                if (angles.length === 0) return null;
                const rows = angles.map((angle) => {
                  const domains = new Set<string>();
                  for (const b of store.savedBatches) {
                    for (const r of b.rows) {
                      if (r.status === "done" && r.verdict !== "skip" && r.angle === angle) {
                        domains.add(r.domain.toLowerCase());
                      }
                    }
                  }
                  let contacted = 0;
                  let replied = 0;
                  for (const d of domains) {
                    const st = memoryStore.outcomes[d]?.status;
                    if (st) contacted += 1;
                    if (st === "replied" || st === "meeting" || st === "won") replied += 1;
                  }
                  const rate = contacted > 0 ? Math.round((replied / contacted) * 100) : 0;
                  return { angle, accounts: domains.size, contacted, replied, rate };
                });
                const csv = [
                  "angle,accounts,contacted,replied_or_better,reply_rate_pct",
                  ...rows.map((r) => [r.angle, r.accounts, r.contacted, r.replied, r.rate].join(",")),
                ].join("\r\n");
                return (
                  <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold tracking-tight text-ink">Angle × outcome</h2>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          Real local marks across saved batches — reply % is replied (or better) ÷ contacted.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => triggerDownload(csv, "salvo-angle-outcomes.csv", "text/csv;charset=utf-8")}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-ink"
                      >
                        Export angle CSV
                      </button>
                    </div>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[460px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-border font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            <th className="py-1.5 pr-3 font-medium">Angle</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Accounts</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Contacted</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Replied+</th>
                            <th className="py-1.5 text-right font-medium">Reply rate</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {rows.map((r) => (
                            <tr key={r.angle}>
                              <td className="py-2 pr-3 font-bold text-ink">{r.angle}</td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-ink">{r.accounts}</td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-ink">{r.contacted}</td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-emerald-700">{r.replied}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-ink">
                                {r.contacted > 0 ? `${r.rate}%` : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })()}

              {/* Reply outcomes from local conversation threads */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <h2 className="text-sm font-bold tracking-tight text-ink">Reply outcomes</h2>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Computed from your local conversation threads — how replies were classified by AI triage,
                  which touch earned the first reply, and how fast prospects answer.
                </p>
                {threadAnalytics.threads === 0 ? (
                  <p className="mt-3 rounded-lg border border-dashed border-border-strong bg-canvas px-3 py-4 text-xs text-ink-muted">
                    No conversation threads yet. Mark an account <strong>Contacted</strong> and paste a
                    reply in its drawer to start tracking reply outcomes.
                  </p>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Threads</div>
                        <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">{threadAnalytics.threads}</div>
                      </div>
                      <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Got a reply</div>
                        <div className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700">{threadAnalytics.withReply}</div>
                      </div>
                      <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Median first reply</div>
                        <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
                          {threadAnalytics.medianFirstReplyHours === null
                            ? "—"
                            : threadAnalytics.medianFirstReplyHours < 24
                              ? `${Math.round(threadAnalytics.medianFirstReplyHours)}h`
                              : `${(threadAnalytics.medianFirstReplyHours / 24).toFixed(1)}d`}
                        </div>
                      </div>
                      <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Replies triaged</div>
                        <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
                          {Object.values(threadAnalytics.byClass).reduce((a, b) => a + b, 0)}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                          First reply earned by
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {(
                            [
                              ["day0", "Email 1"],
                              ["day3", "Day 3"],
                              ["day7", "Day 7"],
                              ["breakup", "Break-up"],
                              ["unknown", "Other"],
                            ] as const
                          ).map(([key, label]) => (
                            <span
                              key={key}
                              className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink"
                            >
                              {label}: <strong className="tabular-nums">{threadAnalytics.firstReplyByTouch[key]}</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                          Triage classification
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {(
                            [
                              ["interested", "Interested"],
                              ["not_now", "Not now"],
                              ["referral", "Referral"],
                              ["out_of_office", "Out of office"],
                              ["not_interested", "Not interested"],
                              ["unsubscribe", "Unsubscribe"],
                              ["unclear", "Unclear"],
                            ] as const
                          )
                            .filter(([key]) => threadAnalytics.byClass[key] > 0)
                            .map(([key, label]) => (
                              <span
                                key={key}
                                className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink"
                              >
                                {label}: <strong className="tabular-nums">{threadAnalytics.byClass[key]}</strong>
                              </span>
                            ))}
                          {Object.values(threadAnalytics.byClass).every((v) => v === 0) && (
                            <span className="text-[11px] text-ink-muted">No triaged replies yet.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </section>

              {store.savedBatches.length > 0 && (() => {
                const rows = store.savedBatches.map((b) => {
                  const done = b.rows.filter((r) => r.status === "done");
                  const worth = done.filter((r) => r.verdict === "contact").length;
                  let contacted = 0;
                  let replied = 0;
                  for (const r of done) {
                    const st = memoryStore.outcomes[r.domain.toLowerCase()]?.status;
                    if (st) contacted += 1;
                    if (st === "replied" || st === "meeting" || st === "won") replied += 1;
                  }
                  return { date: b.savedAt.slice(0, 10), judged: done.length, worth, contacted, replied };
                });
                const csv = ["date,judged,worth_tuesday,contacted,replied", ...rows.map((r) => [r.date, r.judged, r.worth, r.contacted, r.replied].join(","))].join("\r\n");
                return (
                  <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold tracking-tight text-ink">Batch trend</h2>
                      <button
                        type="button"
                        onClick={() => triggerDownload(csv, "salvo-batch-trend.csv", "text/csv;charset=utf-8")}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-ink"
                      >
                        Export trend CSV
                      </button>
                    </div>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[420px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-border font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            <th className="py-1.5 pr-3 font-medium">Date</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Judged</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Worth Tue</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Contacted</th>
                            <th className="py-1.5 text-right font-medium">Replied</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {rows.map((r) => (
                            <tr key={r.date}>
                              <td className="py-2 pr-3 font-mono text-ink-muted">{r.date}</td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-ink">{r.judged}</td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-emerald-700">{r.worth}</td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-ink">{r.contacted}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-emerald-700">{r.replied}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })()}

              {store.savedBatches.length >= 2 && (() => {
                const maxIdx = store.savedBatches.length - 1;
                const aIdx = Math.min(compareA, maxIdx);
                const bIdx = Math.min(compareB === aIdx ? (aIdx === 0 ? 1 : 0) : compareB, maxIdx);
                const latest = store.savedBatches[aIdx];
                const prev = store.savedBatches[bIdx];
                const stat = (b: SavedWeeklyBatch) => {
                  const done = b.rows.filter((r) => r.status === "done");
                  const worth = done.filter((r) => r.verdict === "contact").length;
                  const domains = new Set(done.map((r) => r.domain.toLowerCase()));
                  let reached = 0;
                  let replied = 0;
                  for (const entry of Object.values(memoryStore.outcomes)) {
                    if (!domains.has(entry.domain.toLowerCase())) continue;
                    if (entry.status === "replied") { reached += 1; replied += 1; }
                    else if (entry.status === "contacted") reached += 1;
                  }
                  const avg = done.length
                    ? Math.round(done.reduce((a, r) => a + r.icpScore, 0) / done.length)
                    : 0;
                  return { done: done.length, worth, reached, replied, avg };
                };
                const a = stat(latest);
                const b = stat(prev);
                const rows = [
                  { label: "Judged", a: a.done, b: b.done },
                  { label: "Worth Tuesday", a: a.worth, b: b.worth },
                  { label: "Contacted", a: a.reached, b: b.reached },
                  { label: "Replied", a: a.replied, b: b.replied },
                  { label: "Avg score", a: a.avg, b: b.avg },
                ];
                return (
                  <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold tracking-tight text-ink">
                        Compare batches
                      </h2>
                      <div className="flex flex-wrap items-center gap-2">
                        {store.savedBatches.length > 2 && (
                          <>
                            <select
                              aria-label="Compare batch A"
                              value={aIdx}
                              onChange={(e) => setCompareA(Number(e.target.value))}
                              className="rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[10px] text-ink outline-none focus:border-ink"
                            >
                              {store.savedBatches.map((b, i) => (
                                <option key={b.id} value={i}>
                                  A · {formatSavedAt(b.savedAt)}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Compare batch B"
                              value={bIdx}
                              onChange={(e) => setCompareB(Number(e.target.value))}
                              className="rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[10px] text-ink outline-none focus:border-ink"
                            >
                              {store.savedBatches.map((b, i) => (
                                <option key={b.id} value={i}>
                                  B · {formatSavedAt(b.savedAt)}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                        <span className="font-mono text-[10px] text-ink-subtle">
                          local marks
                        </span>
                      </div>
                    </div>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[420px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-border font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            <th className="py-1.5 pr-3 font-medium">Metric</th>
                            <th className="py-1.5 pr-3 font-medium">Latest ({formatSavedAt(latest.savedAt)})</th>
                            <th className="py-1.5 pr-3 font-medium">Previous ({formatSavedAt(prev.savedAt)})</th>
                            <th className="py-1.5 font-medium">Δ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {rows.map((row) => {
                            const delta = row.a - row.b;
                            return (
                              <tr key={row.label}>
                                <td className="py-2 pr-3 font-bold text-ink">{row.label}</td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-ink">{row.a}</td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-ink-muted">{row.b}</td>
                                <td className={`py-2 font-mono tabular-nums ${delta > 0 ? "text-emerald-700" : delta < 0 ? "text-red-700" : "text-ink-subtle"}`}>
                                  {delta > 0 ? `+${delta}` : delta}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })()}

              {/* Recent Weekly Batches */}
              <section className="overflow-hidden rounded-xl border border-border bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-ink">
                      Recent Weekly Batches
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Strictly real runs from this browser — newest first, capped at the
                      last 8. Click any row to reopen it in 0ms.
                    </p>
                  </div>
                  <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                    {profileBatches.length} saved · local
                  </span>
                </div>

                {!hydrated ? (
                  <div className="px-4 py-8 text-center text-xs text-ink-subtle">
                    Loading local history…
                  </div>
                ) : profileBatches.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <p className="text-xs font-medium text-ink">
                      No weekly batches yet.
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-ink-muted">
                      Run a batch from the setup form and the finished batch — verdicts, matrix,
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
                              Open results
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
                                    title="Open results"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenSavedBatch(batch);
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink transition hover:border-ink"
                                  >
                                    Results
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
        </div>

        {/* Profile & settings */}
        <div id="settings" className="scroll-mt-28 mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-5 sm:px-6">
              <div>
                <h1 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-ink">
                  Workspace settings
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Save your default offer and target buyer, run a live Fireworks Nexus
                  speed test, or clear everything local.
                </p>
              </div>

              {/* Workspace name */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold tracking-tight text-ink">
                      Workspace name
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Shown on the canvas Workspace node and in the header.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="workspace-rename"
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      placeholder="e.g. Irham's Outbound Desk"
                      maxLength={60}
                      className="w-56 rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-ink"
                    />
                    <button
                      type="button"
                      disabled={renameDraft.trim().length < 2}
                      onClick={handleRenameWorkspace}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Save name
                    </button>
                    {renameNotice && (
                      <span className="font-mono text-[11px] text-emerald-700">Saved.</span>
                    )}
                  </div>
                </div>
              </section>

              {/* Account */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold tracking-tight text-ink">
                      Account
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Signed in as{" "}
                      <span className="font-bold text-ink">{user.name}</span> ·{" "}
                      <span className="font-mono">{user.email}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-ink-subtle">
                      Local account · password hashed in this browser · no server
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                    >
                      Switch account
                    </button>
                    {!deleteOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteOpen(true);
                          setDeletePassword("");
                          setDeleteError(null);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800 transition hover:border-red-300 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete account
                      </button>
                    )}
                  </div>
                </div>
                {deleteOpen && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
                    <p className="text-xs font-bold text-red-900">
                      Delete this account and all of its local data?
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-red-800">
                      This removes the account, its saved batches, outcome marks,
                      defaults, offers, and suppression list from this browser. It
                      cannot be undone.
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        aria-label="Confirm password to delete account"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Enter your password to confirm"
                        className="w-56 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-red-500"
                      />
                      <button
                        type="button"
                        disabled={deleteBusy || deletePassword.length === 0}
                        onClick={async () => {
                          setDeleteBusy(true);
                          setDeleteError(null);
                          const res = await deleteAccount(deletePassword);
                          setDeleteBusy(false);
                          if ("error" in res) {
                            setDeleteError(res.error);
                            return;
                          }
                          router.push("/login");
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deleteBusy ? "Deleting…" : "Delete permanently"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteOpen(false)}
                        className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                      >
                        Cancel
                      </button>
                    </div>
                    {deleteError && (
                      <p role="alert" className="mt-2 text-[11px] font-semibold text-red-900">
                        {deleteError}
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Change password */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <h2 className="text-sm font-bold tracking-tight text-ink">
                  Change password
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Re-hashes and saves your password in this browser. Your recovery
                  code stays the same.
                </p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label htmlFor="pw-current" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Current password
                    </label>
                    <input
                      id="pw-current"
                      type="password"
                      value={pwCurrent}
                      onChange={(e) => setPwCurrent(e.target.value)}
                      autoComplete="current-password"
                      className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="pw-new" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      New password
                    </label>
                    <input
                      id="pw-new"
                      type="password"
                      value={pwNew}
                      onChange={(e) => setPwNew(e.target.value)}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="pw-confirm" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Confirm new password
                    </label>
                    <input
                      id="pw-confirm"
                      type="password"
                      value={pwConfirm}
                      onChange={(e) => setPwConfirm(e.target.value)}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={pwBusy || !pwCurrent || !pwNew}
                    onClick={async () => {
                      setPwError(null);
                      setPwNotice(null);
                      if (pwNew !== pwConfirm) {
                        setPwError("New passwords do not match.");
                        return;
                      }
                      setPwBusy(true);
                      const res = await changePassword(pwCurrent, pwNew);
                      setPwBusy(false);
                      if ("error" in res) {
                        setPwError(res.error);
                        return;
                      }
                      setPwCurrent("");
                      setPwNew("");
                      setPwConfirm("");
                      setPwNotice("Password updated.");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {pwBusy ? "Updating…" : "Update password"}
                  </button>
                  {pwNotice && (
                    <span className="font-mono text-[11px] text-emerald-700">{pwNotice}</span>
                  )}
                  {pwError && (
                    <span role="alert" className="font-mono text-[11px] text-red-700">
                      {pwError}
                    </span>
                  )}
                </div>
              </section>

              {/* Default offer & target buyer */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-ink">
                      Workspace defaults · offer &amp; target buyer
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Pre-fills the setup form and command bar in this browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOfferDraft("");
                      setPersonaDraft("");
                      setDefaultsSaved(false);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[10px] text-ink-muted transition hover:border-ink hover:text-ink"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Clear fields
                  </button>
                </div>

                <div className="mt-3 grid gap-3">
                  <div>
                    <label
                      htmlFor="profile-offer"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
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
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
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
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Save defaults
                  </button>
                  {defaultsSaved && (
                    <span className="font-mono text-[11px] text-emerald-700">
                      Saved locally in this browser.
                    </span>
                  )}
                </div>
              </section>

              {/* Export, backup & restore */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <h2 className="text-sm font-bold tracking-tight text-ink">
                  Export &amp; backup
                </h2>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                  Everything lives in this browser. Back it up as JSON, restore it on
                  another browser, or export the weekly plan as Markdown / calendar.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerDownload(
                        buildWorkspaceBackup(),
                        `salvo-backup-${new Date().toISOString().slice(0, 10)}.json`,
                        "application/json",
                      );
                      const stamp = new Date().toISOString();
                      setLastBackupAt(stamp);
                      try {
                        window.localStorage.setItem("salvo_last_backup_v1", stamp);
                      } catch {
                        // ignore
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-canvas transition hover:bg-ink/90"
                  >
                    Export backup (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                  >
                    Import backup
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    aria-label="Import workspace backup"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setBackupError(null);
                      setBackupNotice(null);
                      const text = await file.text();
                      const res = restoreWorkspaceBackup(text);
                      if (!res.ok) {
                        setBackupError(res.error ?? "Could not restore backup.");
                        return;
                      }
                      const ws = loadWorkspace();
                      setStore(ws);
                      setMemoryStore(loadAngleMemory());
                      const latest = ws.savedBatches[0] ?? null;
                      setActiveBatch(latest);
                      setLoadedBatchRequest(latest ? { batch: latest, nonce: nextNonce() } : null);
                      setWorkspaceNonce((n) => n + 1);
                      setBackupNotice("Backup restored — batches, defaults, and outcome marks reloaded.");
                    }}
                  />
                  <button
                    type="button"
                    disabled={!weeklyBatch}
                    onClick={() =>
                      weeklyBatch &&
                      triggerDownload(
                        buildWeeklyMarkdown(weeklyBatch),
                        `salvo-weekly-plan-${weeklyBatch.savedAt.slice(0, 10)}.md`,
                        "text/markdown",
                      )
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Export plan (Markdown)
                  </button>
                  <button
                    type="button"
                    disabled={!weeklyBatch}
                    onClick={() =>
                      weeklyBatch &&
                      triggerDownload(
                        buildFollowupIcs(weeklyBatch),
                        `salvo-followups-${weeklyBatch.savedAt.slice(0, 10)}.ics`,
                        "text/calendar",
                      )
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Export follow-ups (ICS)
                  </button>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas p-1">
                    <select
                      aria-label="CSV format"
                      value={csvFormat}
                      onChange={(e) => setCsvFormat(e.target.value as CsvFormat)}
                      className="rounded-md border-0 bg-transparent px-1.5 py-0.5 text-[11px] font-bold text-ink outline-none"
                    >
                      <option value="salvo">Salvo CSV</option>
                      <option value="hubspot">HubSpot CSV</option>
                      <option value="generic">Generic CRM CSV</option>
                    </select>
                    <button
                      type="button"
                      disabled={!weeklyBatch}
                      onClick={() => {
                        if (!weeklyBatch) return;
                        const qualified = weeklyBatch.rows
                          .filter((r) => r.status === "done" && r.verdict !== "skip")
                          .sort((a, b) => b.icpScore - a.icpScore);
                        triggerDownload(
                          buildOutboundCsvFor(csvFormat, qualified, assignWeeklySlots(weeklyBatch.rows)),
                          `salvo-export-${csvFormat}-${weeklyBatch.savedAt.slice(0, 10)}.csv`,
                          "text/csv;charset=utf-8",
                        );
                      }}
                      className="cursor-pointer rounded-md bg-ink px-2 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Export CSV
                    </button>
                  </span>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                  >
                    Print
                  </button>
                </div>
                <p className="mt-2 font-mono text-[10px] text-ink-subtle">
                  {lastBackupAt
                    ? `Last backup: ${formatSavedAt(lastBackupAt)}`
                    : "No backup yet — export a JSON backup to keep your batches safe."}
                </p>
                {backupNotice && (
                  <p className="mt-2 font-mono text-[11px] text-emerald-700">{backupNotice}</p>
                )}
                {backupError && (
                  <p className="mt-2 font-mono text-[11px] text-red-700">{backupError}</p>
                )}
              </section>

              {/* Saved offers library */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-ink">
                      Saved offers
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Keep a small library of offers — pick one in the setup form.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={offerDraft.trim().length < 10}
                    onClick={() => {
                      setOffers(
                        saveOffer({
                          label: offerDraft.trim().slice(0, 48),
                          offer: offerDraft,
                          targetPersona: personaDraft,
                        }),
                      );
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2.5 py-1.5 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Save current defaults to library
                  </button>
                </div>
                {offers.length === 0 ? (
                  <p className="mt-2 font-mono text-[10px] text-ink-subtle">
                    No saved offers yet.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
                    {offers.map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-bold text-ink">
                            {o.label}
                          </span>
                          <span className="block truncate font-mono text-[10px] text-ink-subtle">
                            {o.targetPersona || "no target buyer"}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setOfferDraft(o.offer);
                              setPersonaDraft(o.targetPersona);
                              setDefaultsSaved(false);
                            }}
                            className="cursor-pointer rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-bold text-ink transition hover:border-ink"
                          >
                            Use
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete saved offer ${o.label}`}
                            onClick={() => setOffers(deleteOffer(o.id))}
                            className="cursor-pointer rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-bold text-ink-muted transition hover:border-red-300 hover:text-red-700"
                          >
                            ×
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Suppressed domains */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-ink">
                      Suppressed domains (do not contact)
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Always skipped in new batches — independent of outcome memory.
                    </p>
                  </div>
                  <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
                    {suppressed.length}
                  </span>
                </div>
                {suppressed.length === 0 ? (
                  <p className="mt-2 font-mono text-[10px] text-ink-subtle">
                    No suppressed domains. Toggle "Do not contact again" on an account to add one.
                  </p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {suppressed.map((item) => (
                      <li
                        key={item.domain}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[10px] text-ink"
                      >
                        {item.domain}
                        <button
                          type="button"
                          aria-label={`Remove ${item.domain} from suppression`}
                          onClick={() => setSuppressed(unsuppressDomain(item.domain))}
                          className="cursor-pointer text-ink-subtle transition hover:text-red-700"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Follow-up cadence & notifications */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-ink">
                      Follow-up cadence
                    </h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Days after marking Contacted when each follow-up becomes due.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = updateWorkspaceCadence(cadenceDraft);
                      setStore(next);
                      setCadenceNotice(true);
                      setTimeout(() => setCadenceNotice(false), 2000);
                      setFollowupTick((t) => t + 1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-canvas transition hover:bg-ink/90"
                  >
                    Save cadence
                  </button>
                </div>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      { key: "day3", label: "Day 3 follow-up" },
                      { key: "day7", label: "Day 7 follow-up" },
                      { key: "breakup", label: "Break-up email" },
                    ] as const
                  ).map((field) => (
                    <div key={field.key}>
                      <label htmlFor={`cadence-${field.key}`} className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                        {field.label}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id={`cadence-${field.key}`}
                          type="number"
                          min={1}
                          max={90}
                          value={cadenceDraft[field.key]}
                          onChange={(e) =>
                            setCadenceDraft((prev) => ({ ...prev, [field.key]: Number(e.target.value) || prev[field.key] }))
                          }
                          className="w-20 rounded-lg border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs tabular-nums text-ink outline-none focus:border-ink"
                        />
                        <span className="font-mono text-[10px] text-ink-subtle">days</span>
                      </div>
                    </div>
                  ))}
                </div>
                {cadenceNotice && <p className="mt-2 font-mono text-[11px] text-emerald-700">Cadence saved.</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={async () => {
                      if (typeof Notification === "undefined") {
                        setNotifMsg("Notifications are not supported in this browser.");
                        return;
                      }
                      const perm = await Notification.requestPermission();
                      setNotifMsg(
                        perm === "granted"
                          ? "Notifications enabled — you will get one reminder per day when follow-ups are due (while Salvo is open)."
                          : "Notification permission was not granted.",
                      );
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                  >
                    Enable follow-up notifications
                  </button>
                  {notifMsg && <span className="font-mono text-[10px] text-ink-muted">{notifMsg}</span>}
                </div>
              </section>

              {/* Webhook export */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <h2 className="text-sm font-bold tracking-tight text-ink">Webhook export</h2>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  POST the latest batch + qualified drafts as JSON to your own endpoint (Zapier, Make, n8n, Google Apps Script). No email is sent by Salvo.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    id="webhook-url"
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://hooks.example.com/salvo"
                    className="w-full min-w-0 flex-1 rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-ink sm:max-w-sm"
                  />
                  <button
                    type="button"
                    disabled={webhookBusy || !weeklyBatch || !/^https:\/\//.test(webhookUrl.trim())}
                    onClick={async () => {
                      if (!weeklyBatch) return;
                      setWebhookBusy(true);
                      setWebhookStatus(null);
                      try {
                        window.localStorage.setItem("salvo_webhook_url_v1", webhookUrl.trim());
                      } catch {
                        // ignore
                      }
                      const qualified = weeklyBatch.rows.filter((r) => r.status === "done" && r.verdict !== "skip");
                      try {
                        const res = await fetch(webhookUrl.trim(), {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            source: "salvo",
                            workspace: store.name,
                            savedAt: weeklyBatch.savedAt,
                            offer: weeklyBatch.offer,
                            rows: qualified,
                          }),
                        });
                        setWebhookStatus(res.ok ? `Sent (HTTP ${res.status}).` : `Endpoint responded HTTP ${res.status}.`);
                      } catch {
                        setWebhookStatus("Could not reach the webhook URL (CORS or network).");
                      } finally {
                        setWebhookBusy(false);
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {webhookBusy ? "Sending…" : "Send latest batch"}
                  </button>
                </div>
                {webhookStatus && <p className="mt-2 font-mono text-[11px] text-ink-muted">{webhookStatus}</p>}
              </section>

              {/* Optional integrations: SMTP sending, IMAP reply sync, HubSpot CRM */}
              <IntegrationsCard />

              {/* Draft compliance (CAN-SPAM-ready) */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <h2 className="text-sm font-bold tracking-tight text-ink">
                  Draft compliance (CAN-SPAM-ready)
                </h2>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                  Salvo only sends email through your own SMTP mailbox when you connect one — otherwise
                  you copy drafts out. Either way it can append your sender name, a physical address,
                  and a clear opt-out line. Suppressed domains are never drafted.
                </p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="comp-sender" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Sender name
                    </label>
                    <input
                      id="comp-sender"
                      type="text"
                      value={complianceDraft.senderName}
                      onChange={(e) => setComplianceDraft((p) => ({ ...p, senderName: e.target.value }))}
                      placeholder="e.g. Irham"
                      className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="comp-address" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Physical postal address
                    </label>
                    <input
                      id="comp-address"
                      type="text"
                      value={complianceDraft.companyAddress}
                      onChange={(e) => setComplianceDraft((p) => ({ ...p, companyAddress: e.target.value }))}
                      placeholder="Street, city, postal code"
                      className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
                    />
                  </div>
                </div>
                <div className="mt-2.5">
                  <label htmlFor="comp-optout" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Opt-out line
                  </label>
                  <input
                    id="comp-optout"
                    type="text"
                    value={complianceDraft.optOutLine}
                    onChange={(e) => setComplianceDraft((p) => ({ ...p, optOutLine: e.target.value }))}
                    className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
                  />
                </div>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="comp-booking" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Booking link (optional)
                    </label>
                    <input
                      id="comp-booking"
                      type="url"
                      value={complianceDraft.bookingUrl}
                      onChange={(e) => setComplianceDraft((p) => ({ ...p, bookingUrl: e.target.value }))}
                      placeholder="https://cal.com/you/15min"
                      className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="comp-unsub" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Unsubscribe link (optional)
                    </label>
                    <input
                      id="comp-unsub"
                      type="url"
                      value={complianceDraft.unsubscribeUrl}
                      onChange={(e) => setComplianceDraft((p) => ({ ...p, unsubscribeUrl: e.target.value }))}
                      placeholder="https://yourdomain.com/unsubscribe"
                      className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                    <input
                      id="comp-append"
                      type="checkbox"
                      checked={complianceDraft.appendToDrafts}
                      onChange={(e) => setComplianceDraft((p) => ({ ...p, appendToDrafts: e.target.checked }))}
                      className="h-3.5 w-3.5 accent-ink"
                    />
                    Append footer when copying/exporting drafts
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = updateWorkspaceCompliance(complianceDraft);
                      setStore(next);
                      setComplianceNotice(true);
                      setTimeout(() => setComplianceNotice(false), 2000);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-canvas transition hover:bg-ink/90"
                  >
                    Save compliance
                  </button>
                  {complianceNotice && <span className="font-mono text-[11px] text-emerald-700">Saved.</span>}
                </div>
              </section>

              {/* Sender health (DNS deliverability check) */}
              <SenderHealthCard />

              {/* Quality lab */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-ink">Quality lab</h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Deterministic golden checks (grounding, score clamps, skip follow-ups, JSON repair)
                      plus a local trace log of live rows and draft edits.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearQualityLog();
                      setQualitySummary(summarizeQualityLog());
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink-muted transition hover:border-ink hover:text-ink"
                  >
                    Clear trace log
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Golden checks</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
                      {goldenResults.filter((r) => r.passed).length}/{goldenResults.length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Rows logged</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">{qualitySummary.rows}</div>
                  </div>
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Grounded rows</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
                      {qualitySummary.rows ? `${qualitySummary.groundedRate}%` : "—"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Draft edits</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">{qualitySummary.draftEdits}</div>
                  </div>
                </div>
                {goldenResults.some((r) => !r.passed) && (
                  <ul className="mt-2 space-y-0.5 font-mono text-[10px] text-red-700">
                    {goldenResults.filter((r) => !r.passed).map((r) => (
                      <li key={r.name}>FAIL · {r.name}: {r.detail}</li>
                    ))}
                  </ul>
                )}
                {qualitySummary.rows > 0 && (
                  <p className="mt-2 font-mono text-[10px] text-ink-subtle">
                    Avg honesty audit pass-rate on logged rows: {qualitySummary.avgHonesty}%
                  </p>
                )}
              </section>

              {/* Data controls & retention */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <h2 className="text-sm font-bold tracking-tight text-ink">
                  Data controls &amp; retention
                </h2>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                  Everything is local. Erase one domain&apos;s data (right-to-erasure), purge old
                  auxiliary data, or bring onboarding tips back.
                </p>

                <div className="mt-3 border-b border-border pb-3">
                  <label htmlFor="erase-domain" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Erase one domain (rows, notes, snapshots, contact, outcome, suppression)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="erase-domain"
                      type="text"
                      value={eraseDomainInput}
                      onChange={(e) => {
                        setEraseDomainInput(e.target.value);
                        setEraseConfirm(null);
                        setEraseResult(null);
                      }}
                      placeholder="e.g. acme.com"
                      className="w-56 rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
                    />
                    {eraseConfirm ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const res = purgeDomainData(eraseConfirm);
                            setStore(loadWorkspace());
                            setMemoryStore(loadAngleMemory());
                            setSuppressed(loadSuppressed());
                            setEraseResult(
                              `Erased ${eraseConfirm}: ${res.removedRows} row(s), ${res.cleared.length} data store(s)${res.removedBatches ? `, ${res.removedBatches} empty batch(es) removed` : ""}.`,
                            );
                            setEraseConfirm(null);
                            setEraseDomainInput("");
                            setFollowupTick((t) => t + 1);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Yes, erase {eraseConfirm}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEraseConfirm(null)}
                          className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={eraseDomainInput.trim().length < 3}
                        onClick={() => setEraseConfirm(eraseDomainInput.trim().toLowerCase())}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800 transition hover:border-red-300 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Erase domain data
                      </button>
                    )}
                  </div>
                  {eraseResult && <p className="mt-2 font-mono text-[10px] text-emerald-700">{eraseResult}</p>}
                </div>

                <div className="mt-3 border-b border-border pb-3">
                  <label htmlFor="retention-days" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Retention (days) — purge crawl snapshots, notes, activity, follow-up log older than this
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="retention-days"
                      type="number"
                      min={0}
                      max={3650}
                      value={retentionDraft}
                      onChange={(e) => setRetentionDraft(Math.max(0, Number(e.target.value) || 0))}
                      className="w-20 rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-xs tabular-nums text-ink outline-none focus:border-ink"
                    />
                    <span className="font-mono text-[10px] text-ink-subtle">days (0 = keep forever)</span>
                    <button
                      type="button"
                      onClick={() => {
                        saveRetentionDays(retentionDraft);
                        setRetentionResult(`Saved retention: ${retentionDraft === 0 ? "keep forever" : `${retentionDraft} days`}.`);
                      }}
                      className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                    >
                      Save retention
                    </button>
                    <button
                      type="button"
                      disabled={retentionDraft <= 0}
                      onClick={() => {
                        const res = purgeOlderThan(retentionDraft);
                        const total = res.purgedSnapshots + res.purgedChanges + res.purgedNotes + res.purgedActivity + res.purgedFollowups + res.purgedQuality + res.purgedThreads + res.purgedReminders;
                        setRetentionResult(
                          `Purged ${total} old item(s): ${res.purgedSnapshots} snapshots, ${res.purgedChanges} changes, ${res.purgedNotes} notes, ${res.purgedActivity} activity, ${res.purgedFollowups} follow-up log, ${res.purgedQuality} trace, ${res.purgedThreads} thread messages, ${res.purgedReminders} reminders.`,
                        );
                        setFollowupTick((t) => t + 1);
                      }}
                      className="inline-flex cursor-pointer items-center rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Purge older than {retentionDraft || 0}d
                    </button>
                  </div>
                  {retentionResult && <p className="mt-2 font-mono text-[10px] text-emerald-700">{retentionResult}</p>}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetOnboardingHints();
                      setTipsMsg("Onboarding tips re-enabled — they will appear again in Flow, Today, and Batches.");
                    }}
                    className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink"
                  >
                    Show onboarding tips again
                  </button>
                  <span className="font-mono text-[10px] text-ink-subtle">
                    {countSeenHints()} tip(s) dismissed on this browser
                  </span>
                  {tipsMsg && <span className="font-mono text-[10px] text-emerald-700">{tipsMsg}</span>}
                </div>
              </section>

              {/* Fireworks Nexus status & speed test */}
              <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-ink">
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
                    <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-ink">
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
                    <div className="mt-1 truncate font-mono text-xs font-bold text-ink">
                      {health?.defaultModel ?? "—"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-canvas px-3 py-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Routed label
                    </div>
                    <div className="mt-1 truncate font-mono text-xs font-bold text-ink">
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
                      <div className="text-xs font-bold text-ink">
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
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover disabled:cursor-wait disabled:opacity-60"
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
                            className="mt-1 truncate font-mono text-xs font-bold text-ink"
                          >
                            {pingResult.model}
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            TTFT
                          </div>
                          <div className="mt-1 font-mono text-xs font-bold tabular-nums text-ink">
                            {Math.round(pingResult.ttftMs)} ms
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            Decode speed
                          </div>
                          <div className="mt-1 font-mono text-xs font-bold tabular-nums text-ink">
                            {Math.round(pingResult.tokensPerSec)} tok/s
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                            Tokens · total
                          </div>
                          <div className="mt-1 font-mono text-xs font-bold tabular-nums text-ink">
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
                    <h2 className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-ink">
                      <ShieldCheck className="h-4 w-4 text-ink-muted" />
                      Clear All Local Data
                    </h2>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                      Removes every saved weekly batch, resets workspace defaults,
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
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800 transition hover:border-red-300 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear All Local Data
                    </button>
                  )}
                </div>
                {confirmClear && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
                    <p className="text-xs font-bold text-red-900">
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
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-red-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Yes, clear everything
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-bold text-ink transition hover:border-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {clearedNotice && (
                  <p className="mt-2 font-mono text-[11px] text-emerald-700">
                    All local data cleared — workspace reset.
                  </p>
                )}
              </section>
        </div>
        </div>
      </div>

      {resetUndo && (
        <div
          role="status"
          className="animate-fade-up fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-ink bg-ink px-4 py-2.5 text-xs font-bold text-canvas shadow-[0_8px_24px_rgba(17,17,16,0.2)]"
        >
          Local data cleared.
          <button
            type="button"
            onClick={handleUndoReset}
            className="cursor-pointer rounded-md bg-accent px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-accent-hover"
          >
            Undo reset
          </button>
        </div>
      )}

      {deletedBatch && (
        <div
          role="status"
          className="animate-fade-up fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-ink bg-ink px-4 py-2.5 text-xs font-bold text-canvas shadow-[0_8px_24px_rgba(17,17,16,0.2)]"
        >
          Batch deleted.
          <button
            type="button"
            onClick={handleUndoDelete}
            className="cursor-pointer rounded-md bg-accent px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-accent-hover"
          >
            Undo
          </button>
        </div>
      )}

      <WorkspaceSetupDrawer
        open={setupOpen}
        initial={
          weeklyBatch
            ? {
                offer: weeklyBatch.offer,
                targetPersona: weeklyBatch.targetPersona,
                domainsInput: weeklyBatch.domainsInput,
                angle: weeklyBatch.angle,
                customTone: weeklyBatch.customTone ?? "",
              }
            : {
                offer: offerDraft || savedOffer,
                targetPersona: personaDraft || savedPersona,
                domainsInput: "",
                angle: "default",
                customTone: "",
              }
        }
        knownDomains={knownDomains}
        offers={offers}
        onClose={() => setSetupOpen(false)}
        onRun={(inputs: SetupInputs) => {
          const next = updateWorkspaceDefaults({
            offer: inputs.offer,
            targetPersona: inputs.targetPersona,
          });
          setStore(next);
          setOfferDraft(inputs.offer);
          setPersonaDraft(inputs.targetPersona);
          setSetupOpen(false);
          workspaceApiRef.current?.startBatch(inputs);
        }}
      />

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {/* First-run: create + name your workspace */}
      {workspaceDialogOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setWorkspaceDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-workspace-title"
            className="animate-scale-in w-full max-w-md rounded-xl border border-border bg-surface p-5 shadow-[0_8px_24px_rgba(17,17,16,0.12)]"
          >
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
              Step 1 · Workspace
            </div>
            <h2 id="create-workspace-title" className="mt-1 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink">
              Create your workspace
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Name the outbound workspace you&apos;re working in — e.g. your company
              or your desk. It shows on the canvas and in Settings, and stays local
              to your account.
            </p>
            <label
              htmlFor="workspace-name"
              className="mt-4 mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
            >
              Workspace name
            </label>
            <input
              id="workspace-name"
              type="text"
              autoFocus
              value={workspaceNameDraft}
              onChange={(e) => setWorkspaceNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e as unknown as KeyboardEvent).key === "Enter") handleCreateWorkspace();
              }}
              placeholder="e.g. Irham's HVAC Outbound"
              maxLength={60}
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
            />
            {workspaceNameError && (
              <p role="alert" className="mt-2 text-[11px] font-semibold text-red-700">
                {workspaceNameError}
              </p>
            )}
            <button
              type="button"
              onClick={handleCreateWorkspace}
              className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
            >
              Create workspace
              <ArrowRight className="h-4 w-4" />
            </button>
            <p className="mt-2 text-center font-mono text-[10px] text-ink-subtle">
              You can rename it anytime in Settings.
            </p>
          </div>
        </div>
      )}

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        batches={store.savedBatches}
        onOpenBatch={(batch) => handleOpenSavedBatch(batch)}
        onNavigate={(id) => {
          if (viewMode !== "sections") {
            setViewMode("sections");
            setTimeout(() => scrollToSection(id), 80);
          } else {
            scrollToSection(id);
          }
        }}
      />

      {/* How it works dialog */}
      {howOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHowOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-how-it-works-title"
            className="animate-scale-in w-full max-w-lg rounded-xl border border-border bg-surface p-5 shadow-[0_8px_24px_rgba(17,17,16,0.12)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-accent">
                  How it works
                </div>
                <h2
                  id="app-how-it-works-title"
                  className="mt-1 text-base font-bold tracking-tight text-ink"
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
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-ink font-mono text-[10px] font-bold tabular-nums text-canvas">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink">{step.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="mt-4 border-t border-border pt-3 text-[11px] leading-relaxed text-ink-muted">
              No password, no database, no mandatory sending. Saved weekly batches and
              outcome memory live only in your browser. Connect your own SMTP, IMAP or
              HubSpot in Settings → Integrations if you want Salvo to send, sync replies
              and push contacts — otherwise it ends at drafts, a Tuesday/Thursday weekly
              plan, and CSV export.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
