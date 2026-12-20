"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownWideNarrow,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronRight,
  CircleHelp,
  Copy,
  Download,
  ExternalLink,
  Globe,
  History,
  LayoutList,
  Loader2,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { BatchReangleBar } from "@/components/BatchReangleBar";
import { StatusChain } from "@/components/StatusChain";
import { ScoreRing } from "@/components/ScoreRing";
import { DomainIcon } from "@/components/DomainIcon";
import { extractContactHints, extractPhoneHints, extractSocialLinks } from "@/lib/contact-extract";
import { getContactPerson } from "@/lib/contacts";
import { CrmPushButton } from "@/components/CrmPushButton";
import { rankContactHints } from "@/lib/contact-quality";
import { ReplyTriagePanel } from "@/components/ReplyTriagePanel";
import { logOutboundEmail } from "@/lib/threads";
import { recordCrawlSnapshot } from "@/lib/site-changes";
import { logActivity } from "@/lib/activity";
import { appendQualityLog } from "@/lib/quality-eval";
import { auditEmailHonesty } from "@/lib/honesty-check";
import { appendComplianceFooter } from "@/lib/compliance";
import { AccountNotesPanel } from "@/components/AccountNotesPanel";
import { SiteChangeNote } from "@/components/SiteChangeNote";
import { ContactPersonCard } from "@/components/ContactPersonCard";
import type { WorkspaceProgress } from "@/components/NodePipeline";
import { SalvoBrand } from "@/components/SalvoLogo";
import { EvidenceEmailPanel } from "@/components/EvidenceEmailPanel";
import { HonestyChecklist } from "@/components/HonestyChecklist";
import { ScoreBreakdownPanel } from "@/components/ScoreBreakdownPanel";
import { VerdictPanel } from "@/components/VerdictPanel";
import { WeeklyRhythmPanel } from "@/components/WeeklyRhythmPanel";
import {
  clearAngleMemory,
  incrementBatchRunCount,
  loadAngleMemory,
  setDomainOutcome,
  summarizeAngleMemory,
  type AngleMemoryStore,
} from "@/lib/angle-memory";
import { assignWeeklySlots, buildOutboundCsv, triggerCsvDownload } from "@/lib/csv";
import {
  loadWorkspace,
  saveBatchToHistory,
  updateSavedBatch,
  type SavedWeeklyBatch,
} from "@/lib/workspace";
import { parseDomainListWithMeta } from "@/lib/domains";
import {
  computeDeterministicHookQuality,
  stripSignalMarkers,
} from "@/lib/evidence-markup";
import { buildFallbackVerdict, getAngleOption } from "@/lib/prompts";
import { extractPartialRowFields } from "@/lib/stream-preview";
import {
  ANGLE_OPTIONS,
  type AngleId,
  type AngleRunSnapshot,
  type BatchRowResult,
  type BatchTelemetry,
  type BatchVerdict,
  type CrawledPage,
  type FounderOutcomeStatus,
} from "@/lib/types";

interface HealthState {
  ok: boolean;
  fireworksConfigured: boolean;
  defaultModel: string;
  defaultModelShort: string;
}

export interface LoadedBatchRequest {
  batch: SavedWeeklyBatch;
  nonce: number;
}

export type RowDraftPatch = Partial<{
  emailSubject: string;
  emailSubjectAlt: string;
  emailBody: string;
  followupDay3: string;
  followupDay7: string;
  linkedinDm: string;
}>;

export interface WorkspaceApi {
  startBatch: (inputs: {
    offer: string;
    targetPersona: string;
    domainsInput: string;
    angle?: AngleId;
    customTone?: string;
  }) => void;
  updateRowDraft: (rowId: string, patch: RowDraftPatch) => void;
  runBatch: () => void;
  stop: () => void;
  newWeek: () => void;
  reangle: (angle: AngleId) => void;
  openInputs: () => void;
  runSingleRow: (
    row: BatchRowResult,
    opts?: { angle?: AngleId; manualNote?: string; forceRecrawl?: boolean },
  ) => void;
  clearMemory: () => void;
}

export interface SalvoWorkspaceProps {
  /** Embedded inside AppShell: hides the internal header/footer/how-it-works modal. */
  embedded?: boolean;
  /** False while hidden behind another AppShell tab — disables global shortcuts like Cmd+Enter. */
  active?: boolean;
  profileId?: string;
  initialOffer?: string;
  initialPersona?: string;
  initialDomains?: string;
  loadedBatchRequest?: LoadedBatchRequest | null;
  /** Fired after a completed live batch is persisted to local weekly history. */
  onBatchSaved?: (batch: SavedWeeklyBatch) => void;
  /** Fired whenever the active batch (live, re-angled, or loaded) should be reflected elsewhere. */
  onActiveBatchChange?: (batch: SavedWeeklyBatch) => void;
  /** Fired when local outcome marks change (Contacted / Replied / clear). */
  onMemoryChange?: () => void;
  /** Live progress snapshot for the single-page Signal Flow pipeline. */
  onProgressChange?: (progress: WorkspaceProgress) => void;
  /** Optional imperative bridge so the canvas toolbar can drive the engine. */
  apiRef?: React.MutableRefObject<WorkspaceApi | null>;
  suppressedDomains?: string[];
  onToggleSuppressed?: (domain: string, on: boolean, label?: string) => void;
  /** Called when the user starts a fresh week (clears the active batch view). */
  onNewWeek?: () => void;
}

function formatManualTimeLabel(rowCount: number): string {
  const mins = rowCount * 15;
  if (mins >= 60) {
    const hrs = mins / 60;
    return `${hrs % 1 === 0 ? hrs.toFixed(0) : hrs.toFixed(1)} hrs`;
  }
  return `${mins} min`;
}

function buildAngleSnapshot(
  angle: AngleId,
  rows: BatchRowResult[],
  elapsedMs: number,
  tokens: number,
  tokensPerSec: number,
): AngleRunSnapshot {
  const doneRows = rows.filter((r) => r.status === "done");
  // Compare angles only across accounts worth contacting: Skip rows intentionally
  // carry no follow-up drafts, so counting them would skew grounded/craft metrics.
  const qualifiedRows = doneRows.filter((r) => r.verdict !== "skip");
  const evaluated = qualifiedRows.map((row) => ({
    row,
    quality: computeDeterministicHookQuality(row.emailBody, row.signals),
  }));

  const groundedRowsCount = evaluated.filter((e) => e.quality.hasExplicitLink).length;
  const avgSpecificity =
    evaluated.length > 0
      ? Math.round(
          evaluated.reduce((acc, e) => acc + e.quality.score, 0) / evaluated.length,
        )
      : 0;

  const strongest = [...evaluated].sort((a, b) => {
    const scoreA = a.quality.score + (a.row.verdict === "contact" ? 15 : 0);
    const scoreB = b.quality.score + (b.row.verdict === "contact" ? 15 : 0);
    return scoreB - scoreA;
  })[0];

  const cleanHook = strongest
    ? strongest.row.hookSummary ||
      stripSignalMarkers(strongest.row.emailBody).split(/(?<=[.!?])\s+/)[0] ||
      strongest.row.emailSubject
    : "";

  const angleOption = getAngleOption(angle);
  const spamFreeCount = evaluated.filter((e) => e.quality.spamFlagCount === 0).length;
  const whyAngleWorks =
    qualifiedRows.length === 0
      ? "No qualified accounts to compare."
      : `${groundedRowsCount}/${qualifiedRows.length} qualified emails cite a live site signal; ${spamFreeCount}/${qualifiedRows.length} pass all spam-risk checks.`;

  const rowDrafts: AngleRunSnapshot["rowDrafts"] = {};
  for (const row of doneRows) {
    rowDrafts[row.id] = {
      emailSubject: row.emailSubject,
      emailBody: row.emailBody,
      followupDay3: row.followupDay3,
      followupDay7: row.followupDay7,
      linkedinDm: row.linkedinDm,
      hookSummary: row.hookSummary,
      inferenceMs: row.inferenceMs,
      tokensPerSec: row.tokensPerSec,
      completionTokens: row.completionTokens,
    };
  }

  return {
    angle,
    label: angleOption.label,
    elapsedMs,
    tokens,
    tokensPerSec,
    groundedRowsCount,
    totalRowsCount: qualifiedRows.length,
    avgSpecificity,
    strongestDomain: strongest?.row.domain || "",
    strongestCompany: strongest?.row.companyName || "",
    strongestHook: cleanHook,
    whyAngleWorks,
    rowDrafts,
  };
}

function VerdictBadge({ verdict }: { verdict: BatchRowResult["verdict"] }) {
  if (verdict === "contact") {
    return (
      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wide text-emerald-800">
        Contact
      </span>
    );
  }
  if (verdict === "consider") {
    return (
      <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wide text-amber-800">
        Consider
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-stone-300 bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wide text-stone-700">
      Skip
    </span>
  );
}

export function SalvoWorkspace({
  embedded = false,
  active = true,
  profileId = "local",
  initialOffer,
  initialPersona,
  initialDomains,
  loadedBatchRequest = null,
  onBatchSaved,
  onActiveBatchChange,
  onMemoryChange,
  onProgressChange,
  apiRef,
  suppressedDomains = [],
  onToggleSuppressed,
  onNewWeek,
}: SalvoWorkspaceProps = {}) {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [offer, setOffer] = useState(initialOffer ?? "");
  const [targetPersona, setTargetPersona] = useState(initialPersona ?? "");
  const [customTone, setCustomTone] = useState("");
  const [retryStats, setRetryStats] = useState({ retries: 0, hedges: 0 });
  const suppressedRef = useRef<string[]>([]);
  useEffect(() => {
    suppressedRef.current = suppressedDomains;
  }, [suppressedDomains]);
  const [editingDm, setEditingDm] = useState(false);
  const [dmDraft, setDmDraft] = useState("");
  const [domainsInput, setDomainsInput] = useState(initialDomains ?? "");
  const [batchAngle, setBatchAngle] = useState<AngleId>("default");
  const [viewMode, setViewMode] = useState<"matrix" | "weekly">("matrix");
  const [resultFilter, setResultFilter] = useState<
    "all" | "contact" | "consider" | "skip" | "none" | "contacted" | "replied"
  >("all");
  const [sortMode, setSortMode] = useState<"input" | "ranked">("input");

  const [rows, setRows] = useState<BatchRowResult[]>([]);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [manualNotes, setManualNotes] = useState<Record<string, string>>({});
  const [reanglingRowId, setReanglingRowId] = useState<string | null>(null);
  const [exportFilter, setExportFilter] = useState<"qualified" | "all">("qualified");
  const [inputsOpen, setInputsOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);

  // Stage 2: Editorial Verdict Layer
  const [verdict, setVerdict] = useState<BatchVerdict | null>(null);
  const [verdictLoading, setVerdictLoading] = useState(false);

  // Stage 3: Whole-Batch Re-Angle + Compare Angles
  const [batchReangling, setBatchReangling] = useState(false);
  const [reangleTargetAngle, setReangleTargetAngle] = useState<AngleId | null>(null);
  const [reangleElapsedMs, setReangleElapsedMs] = useState(0);
  const [reangleTokens, setReangleTokens] = useState(0);
  const [angleSnapshots, setAngleSnapshots] = useState<
    Partial<Record<AngleId, AngleRunSnapshot>>
  >({});

  // Stage 6: Local-First Angle Memory (localStorage only, clearable in 1 click)
  const [memoryStore, setMemoryStore] = useState<AngleMemoryStore>({
    outcomes: {},
    runsCount: 0,
  });
  const memoryStoreRef = useRef<AngleMemoryStore>(memoryStore);
  useEffect(() => {
    memoryStoreRef.current = memoryStore;
  }, [memoryStore]);
  const [angleFromMemory, setAngleFromMemory] = useState(false);

  const [telemetry, setTelemetry] = useState<BatchTelemetry>({
    running: false,
    startedAt: null,
    elapsedMs: 0,
    totalTokens: 0,
    aggregateTokensPerSec: 0,
    completedRows: 0,
    blockedRows: 0,
    totalRows: 0,
    model: null,
    usedFallback: false,
  });

  const abortRef = useRef<AbortController | null>(null);
  const reangleAbortRef = useRef<AbortController | null>(null);
  const verdictAbortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const reangleRafRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const reangleStartedAtRef = useRef<number>(0);
  const rowsRef = useRef<BatchRowResult[]>([]);
  const activeBatchIdRef = useRef<string | null>(null);
  const lastLoadedNonceRef = useRef<number>(0);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthState) => setHealth(data))
      .catch(() => setHealth(null));

    const loaded = loadAngleMemory();
    setMemoryStore(loaded);
    const summary = summarizeAngleMemory(loaded);
    if (summary.recommendedAngle) {
      setBatchAngle(summary.recommendedAngle);
      setAngleFromMemory(true);
    }

    return () => {
      abortRef.current?.abort();
      reangleAbortRef.current?.abort();
      verdictAbortRef.current?.abort();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (reangleRafRef.current) cancelAnimationFrame(reangleRafRef.current);
    };
  }, []);

  const memorySummary = useMemo(
    () => summarizeAngleMemory(memoryStore),
    [memoryStore],
  );

  const domainMeta = useMemo(
    () => parseDomainListWithMeta(domainsInput, 10),
    [domainsInput],
  );
  const parsedDomains = domainMeta.domains;

  const selectedRow = useMemo(
    () => rows.find((r) => r.id === selectedRowId) ?? rows[0] ?? null,
    [rows, selectedRowId],
  );

  const weeklySlots = useMemo(() => assignWeeklySlots(rows), [rows]);

  const weeklyCounts = useMemo(() => {
    let today = 0;
    let thursday = 0;
    let skip = 0;
    for (const r of rows) {
      const slot = weeklySlots[r.id];
      if (slot === "today") today += 1;
      else if (slot === "thursday") thursday += 1;
      else if (r.status === "done" || r.status === "blocked") skip += 1;
    }
    return { today, thursday, skip };
  }, [rows, weeklySlots]);

  const filteredRows = useMemo(() => {
    if (resultFilter === "all") return rows;
    return rows.filter((r) => {
      const entry = memoryStore.outcomes[r.domain.toLowerCase()];
      const outcome: FounderOutcomeStatus = entry ? entry.status : "none";
      if (resultFilter === "contact" || resultFilter === "consider" || resultFilter === "skip") {
        return r.status === "done" && r.verdict === resultFilter;
      }
      if (resultFilter === "none") {
        return r.status === "done" && r.verdict !== "skip" && outcome === "none";
      }
      return outcome === resultFilter;
    });
  }, [rows, resultFilter, memoryStore.outcomes]);

  const displayedRows = useMemo(() => {
    if (sortMode === "input" || telemetry.running) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const aDone = a.status === "done" ? 1 : 0;
      const bDone = b.status === "done" ? 1 : 0;
      if (bDone !== aDone) return bDone - aDone;
      return b.icpScore - a.icpScore;
    });
  }, [filteredRows, sortMode, telemetry.running]);

  // Report coarse live progress to the single-page Signal Flow pipeline.
  const lastProgressKeyRef = useRef("");
  useEffect(() => {
    const snapshot: WorkspaceProgress = {
      running: telemetry.running,
      totalRows: telemetry.totalRows || rows.length,
      crawled: rows.filter(
        (r) =>
          r.status === "done" ||
          r.status === "streaming" ||
          r.status === "blocked" ||
          r.status === "error" ||
          r.crawlStatus === "ok",
      ).length,
      judged: rows.filter(
        (r) => r.status === "done" || r.status === "blocked" || r.status === "error",
      ).length,
      completedRows: telemetry.completedRows,
      blockedRows: telemetry.blockedRows,
      elapsedMs: Math.floor(telemetry.elapsedMs / 1000) * 1000,
      retries: retryStats.retries,
      hedges: retryStats.hedges,
    };
    const key = JSON.stringify(snapshot);
    if (key === lastProgressKeyRef.current) return;
    lastProgressKeyRef.current = key;
    onProgressChange?.(snapshot);
  }, [onProgressChange, telemetry, rows, retryStats]);

  const stopTimer = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopReangleTimer = useCallback(() => {
    if (reangleRafRef.current) {
      cancelAnimationFrame(reangleRafRef.current);
      reangleRafRef.current = null;
    }
  }, []);

  const copyText = useCallback(async (key: string, text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1600);
  }, []);

  const handleSetOutcome = useCallback(
    (row: BatchRowResult, status: FounderOutcomeStatus) => {
      if (status === "contacted") {
        logOutboundEmail(row.domain, {
          step: "day0",
          subject: row.emailSubject,
          body: row.emailBody,
        });
      }
      logActivity(
        row.domain,
        "status",
        status === "none"
          ? "Status reset to Not contacted"
          : `Status set to ${status.replace("_", " ")}`,
      );
      // Persist synchronously first so parent listeners (pipeline, KPIs) read
      // the fresh store immediately instead of one update behind.
      const next = setDomainOutcome(memoryStoreRef.current, {
        domain: row.domain,
        companyName: row.companyName,
        angle: row.angle,
        status,
      });
      memoryStoreRef.current = next;
      setMemoryStore(next);
      onMemoryChange?.();
    },
    [onMemoryChange],
  );

  const handleClearMemory = useCallback(() => {
    const cleared = clearAngleMemory();
    memoryStoreRef.current = cleared;
    setMemoryStore(cleared);
    setAngleFromMemory(false);
    onMemoryChange?.();
  }, [onMemoryChange]);

  const synthesizeVerdict = useCallback(
    async (
      currentRows: BatchRowResult[],
      currentOffer: string,
      angle: AngleId,
      localMemoryNote?: string | null,
      expectedRunId?: number,
    ): Promise<BatchVerdict | null> => {
      if (currentRows.length === 0) return null;

      verdictAbortRef.current?.abort();
      const controller = new AbortController();
      verdictAbortRef.current = controller;

      const activeRunId = expectedRunId ?? runIdRef.current;
      const fallbackVerdict = buildFallbackVerdict(currentRows, angle);
      let finalVerdict: BatchVerdict = fallbackVerdict;
      setVerdict(fallbackVerdict);
      setVerdictLoading(true);

      try {
        const res = await fetch("/api/verdict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            offer: currentOffer,
            angle,
            customTone: customTone || undefined,
            rows: currentRows,
            localMemoryNote: localMemoryNote || undefined,
          }),
          signal: controller.signal,
        });
        if (res.ok && runIdRef.current === activeRunId) {
          const data = (await res.json()) as BatchVerdict;
          finalVerdict = data;
          setVerdict(data);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return null;
        // Fallback verdict is already displayed cleanly
      } finally {
        if (runIdRef.current === activeRunId) {
          setVerdictLoading(false);
        }
      }
      return finalVerdict;
    },
    [],
  );

  const runBatch = useCallback(
    async (overrides?: {
      domainsText?: string;
      offerText?: string;
      personaText?: string;
      angleOverride?: AngleId;
      presetId?: string | null;
      customToneOverride?: string;
    }) => {
      const effectiveOffer = (overrides?.offerText ?? offer).trim();
      const effectivePersona = (overrides?.personaText ?? targetPersona).trim();
      const effectiveDomainsText = overrides?.domainsText ?? domainsInput;
      const effectiveAngle = overrides?.angleOverride ?? batchAngle;
      const effectiveCustomTone = (overrides?.customToneOverride ?? customTone).trim().slice(0, 200);
      const { domains: domainList } = parseDomainListWithMeta(effectiveDomainsText, 10);

      if (domainList.length === 0) {
        setGlobalError("Enter at least 1 valid public domain (for example, linear.app).");
        return;
      }
      if (effectiveOffer.length < 10) {
        setGlobalError("Describe what you sell in at least one concise sentence.");
        return;
      }

      abortRef.current?.abort();
      reangleAbortRef.current?.abort();
      verdictAbortRef.current?.abort();
      stopTimer();
      stopReangleTimer();

      const thisRunId = ++runIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      activeBatchIdRef.current = null;

      setGlobalError(null);
      setVerdict(null);
      setVerdictLoading(false);
      setAngleSnapshots({});
      setRetryStats({ retries: 0, hedges: 0 });
      setBatchReangling(false);
      setReangleTargetAngle(null);
      setSortMode("input");
      // Auto-collapse the input form once results are active so HUD + Verdict lead the viewport
      setInputsOpen(false);

      const initialRows: BatchRowResult[] = domainList.map((domain, index) => ({
        id: `${index}-${domain}`,
        domain,
        companyName: domain,
        status: "queued",
        verdict: "consider",
        verdictReason: "",
        icpScore: 0,
        signals: [],
        emailSubject: "",
        emailBody: "",
        followupDay3: "",
        followupDay7: "",
        linkedinDm: "",
        angle: effectiveAngle,
        crawledPages: [],
        crawlStatus: "pending",
        crawlMs: 0,
        inferenceMs: 0,
        ttftMs: 0,
        completionTokens: 0,
        tokensPerSec: 0,
      }));

      rowsRef.current = initialRows;
      setRows(initialRows);
      setSelectedRowId(initialRows[0]?.id ?? null);

      const now = performance.now();
      startedAtRef.current = now;
      setTelemetry({
        running: true,
        startedAt: now,
        elapsedMs: 0,
        totalTokens: 0,
        aggregateTokensPerSec: 0,
        completedRows: 0,
        blockedRows: 0,
        totalRows: domainList.length,
        model: null,
        usedFallback: false,
      });

      const tick = () => {
        const elapsed = Math.round(performance.now() - startedAtRef.current);
        setTelemetry((prev) => ({
          ...prev,
          elapsedMs: elapsed,
          aggregateTokensPerSec:
            elapsed > 150
              ? Math.round((prev.totalTokens / (elapsed / 1000)) * 10) / 10
              : prev.aggregateTokensPerSec,
        }));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

      try {
        const res = await fetch("/api/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            domains: domainList,
            offer: effectiveOffer,
            targetPersona: effectivePersona,
            angle: effectiveAngle,
            customTone: effectiveCustomTone,
            suppress: suppressedRef.current,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const errJson = await res.json().catch(() => null);
          throw new Error(
            errJson?.error || `Batch request failed (HTTP ${res.status}).`,
          );
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const updateRows = (updater: (prev: BatchRowResult[]) => BatchRowResult[]) => {
          const next = updater(rowsRef.current);
          rowsRef.current = next;
          setRows(next);
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (runIdRef.current !== thisRunId) break;

          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            let eventName = "";
            let dataStr = "";
            for (const line of block.split("\n")) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              if (line.startsWith("data:")) dataStr += line.slice(5).trim();
            }
            if (!eventName || !dataStr) continue;
            const payload = JSON.parse(dataStr);

            if (eventName === "batch_model") {
              setTelemetry((prev) => ({
                ...prev,
                model: payload.modelShort || payload.model,
                usedFallback: Boolean(payload.usedFallback),
              }));
            } else if (eventName === "row_crawling") {
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId ? { ...row, status: "crawling" } : row,
                ),
              );
            } else if (eventName === "row_crawled") {
              {
                const pages = (payload.crawledPages as CrawledPage[]) || [];
                const snapshotPages =
                  pages.length > 0
                    ? pages.map((p) => ({ source: p.source, text: p.excerpt || "" }))
                    : [{ source: "homepage", text: String(payload.crawledContextText || "") }];
                const snapDomain = String(payload.domain || "");
                if (snapDomain && snapshotPages.some((p) => p.text.length > 30)) {
                  recordCrawlSnapshot(snapDomain, snapshotPages);
                }
              }
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId
                    ? {
                        ...row,
                        status: "streaming",
                        companyName: payload.companyName || row.companyName,
                        crawledPages: (payload.crawledPages as CrawledPage[]) || [],
                        crawledContextText: payload.crawledContextText,
                        crawlStatus: "ok",
                        crawlMs: payload.crawlMs || 0,
                      }
                    : row,
                ),
              );
            } else if (eventName === "row_blocked") {
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId
                    ? {
                        ...row,
                        status: "blocked",
                        companyName: payload.companyName || row.companyName,
                        crawlStatus: payload.crawlStatus || "blocked",
                        crawlErrorReason:
                          payload.crawlErrorReason || "Blocked automated crawl",
                        crawlMs: payload.crawlMs || 0,
                      }
                    : row,
                ),
              );
              setTelemetry((prev) => ({
                ...prev,
                blockedRows: prev.blockedRows + 1,
              }));
            } else if (eventName === "row_token") {
              const partial = extractPartialRowFields(payload.rawPreview || "");
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId && row.status !== "done"
                    ? {
                        ...row,
                        status: "streaming",
                        rawStreamPreview: payload.rawPreview,
                        completionTokens: payload.rowTokens || row.completionTokens,
                        companyName: partial.companyName || row.companyName,
                        verdict: partial.verdict || row.verdict,
                        verdictReason: partial.verdictReason || row.verdictReason,
                        emailSubject: partial.emailSubject || row.emailSubject,
                        emailBody: partial.emailBody || row.emailBody,
                        followupDay3: partial.followupDay3 || row.followupDay3,
                        followupDay7: partial.followupDay7 || row.followupDay7,
                        linkedinDm: partial.linkedinDm || row.linkedinDm,
                      }
                    : row,
                ),
              );
              setTelemetry((prev) => ({
                ...prev,
                totalTokens: Math.max(prev.totalTokens, payload.batchTotalTokens || 0),
              }));
            } else if (eventName === "row_done") {
              if (payload.retries || payload.hedgeUsed) {
                setRetryStats((prev) => ({
                  retries: prev.retries + (payload.retries || 0),
                  hedges: prev.hedges + (payload.hedgeUsed ? 1 : 0),
                }));
              }
              const resData = payload.result;
              {
                const ctxRow = rowsRef.current.find((r) => r.id === payload.rowId);
                const audit = auditEmailHonesty({
                  emailSubject: resData.emailSubject || "",
                  emailBody: resData.emailBody || "",
                  followupDay3: resData.followupDay3,
                  followupDay7: resData.followupDay7,
                  signals: resData.signals || [],
                  verdict: resData.verdict,
                  crawledContextText: ctxRow?.crawledContextText,
                });
                appendQualityLog({
                  type: "row",
                  domain: String(payload.domain || ctxRow?.domain || payload.rowId),
                  verdict: resData.verdict,
                  score: resData.icpScore,
                  signals: (resData.signals || []).length,
                  ungrounded: resData.ungroundedSignals ?? 0,
                  honestyPassed: audit.passedCount,
                  honestyTotal: audit.totalCount,
                });
              }
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId
                    ? {
                        ...row,
                        status: "done",
                        companyName: resData.companyName || row.companyName,
                        verdict: resData.verdict,
                        verdictReason: resData.verdictReason,
                        disqualifyingSignal: resData.disqualifyingSignal,
                        icpScore: resData.icpScore,
                        scoreBreakdown: resData.scoreBreakdown,
                        signals: resData.signals || [],
                        emailSubject: resData.emailSubject || "",
                        emailBody: resData.emailBody || "",
                        followupDay3: resData.followupDay3 || "",
                        followupDay7: resData.followupDay7 || "",
                        linkedinDm: resData.linkedinDm || "",
                        hookSummary: resData.hookSummary,
                        angle: payload.angle || row.angle,
                        crawlMs: payload.crawlMs ?? row.crawlMs,
                        inferenceMs: payload.inferenceMs ?? 0,
                        ttftMs: payload.ttftMs ?? 0,
                        completionTokens: payload.completionTokens ?? 0,
                        tokensPerSec: payload.tokensPerSec ?? 0,
                      }
                    : row,
                ),
              );
              setTelemetry((prev) => ({
                ...prev,
                completedRows: prev.completedRows + 1,
                totalTokens: Math.max(prev.totalTokens, payload.batchTotalTokens || 0),
              }));
            } else if (eventName === "row_error") {
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId
                    ? {
                        ...row,
                        status: "error",
                        errorMessage: payload.message || "Generation failed.",
                      }
                    : row,
                ),
              );
            } else if (eventName === "batch_done") {
              if (typeof payload.retriesTotal === "number" || typeof payload.hedgeTotal === "number") {
                setRetryStats({ retries: payload.retriesTotal || 0, hedges: payload.hedgeTotal || 0 });
              }
              stopTimer();
              const finalElapsed =
                payload.totalElapsedMs ??
                Math.round(performance.now() - startedAtRef.current);
              const finalTokens = payload.totalTokens ?? 0;
              const finalTps = payload.aggregateTokensPerSec ?? 0;

              setTelemetry((prev) => ({
                ...prev,
                running: false,
                elapsedMs: finalElapsed,
                totalTokens: finalTokens,
                aggregateTokensPerSec: finalTps,
                completedRows: payload.completedRows ?? prev.completedRows,
                blockedRows: payload.blockedRows ?? prev.blockedRows,
                model: payload.modelShort || prev.model,
                usedFallback: Boolean(payload.usedFallback),
              }));

              setSortMode("ranked");
              setMemoryStore((prev) => incrementBatchRunCount(prev));

              const snapshot = buildAngleSnapshot(
                effectiveAngle,
                rowsRef.current,
                finalElapsed,
                finalTokens,
                finalTps,
              );
              setAngleSnapshots({ [effectiveAngle]: snapshot });

              const topQualified = [...rowsRef.current]
                .filter((r) => r.status === "done" && r.verdict !== "skip")
                .sort((a, b) => b.icpScore - a.icpScore)[0];
              if (topQualified) {
                setSelectedRowId(topQualified.id);
              }

              void (async () => {
                const finalVerdict = await synthesizeVerdict(
                  rowsRef.current,
                  effectiveOffer,
                  effectiveAngle,
                  memorySummary.verdictMemoryNote,
                  thisRunId,
                );
                if (runIdRef.current !== thisRunId) return;
                const finalRows = rowsRef.current;
                const finalSnapshot = buildAngleSnapshot(
                  effectiveAngle,
                  finalRows,
                  finalElapsed,
                  finalTokens,
                  finalTps,
                );
                const savedStore = saveBatchToHistory({
                  profileId,
                  presetId: null,
                  presetTag: null,
                  offer: effectiveOffer,
                  targetPersona: effectivePersona,
                  angle: effectiveAngle,
                  domainsInput: effectiveDomainsText,
                  customTone: effectiveCustomTone || undefined,
                  elapsedMs: finalElapsed,
                  totalTokens: finalTokens,
                  aggregateTokensPerSec: finalTps,
                  model: payload.modelShort || telemetry.model || null,
                  rows: finalRows,
                  verdict: finalVerdict,
                  angleSnapshots: { [effectiveAngle]: finalSnapshot },
                });
                const saved = savedStore.savedBatches[0];
                if (saved) {
                  activeBatchIdRef.current = saved.id;
                  onBatchSaved?.(saved);
                  onActiveBatchChange?.(saved);
                }
              })();
            }
          }
        }

        if (runIdRef.current !== thisRunId) return;
        stopTimer();
        setTelemetry((prev) => ({ ...prev, running: false }));
      } catch (err) {
        // A newer run or Stop already took over — never clobber its state.
        if (runIdRef.current !== thisRunId) return;
        stopTimer();
        setTelemetry((prev) => ({ ...prev, running: false }));
        if ((err as Error).name === "AbortError") return;
        setGlobalError(
          err instanceof Error ? err.message : "Unexpected batch failure.",
        );
      }
    },
    [
      batchAngle,
      domainsInput,
      memorySummary.verdictMemoryNote,
      offer,
      onActiveBatchChange,
      onBatchSaved,
      profileId,
      stopReangleTimer,
      stopTimer,
      synthesizeVerdict,
      targetPersona,
    ],
  );

  // Whole-batch live re-angle (~2s, zero re-crawl) + Compare Angles Strip
  const handleBatchReangle = useCallback(
    async (targetAngle: AngleId) => {
      if (telemetry.running || batchReangling) return;

      const currentRunId = runIdRef.current;
      const cached = angleSnapshots[targetAngle];
      if (cached) {
        setBatchAngle(targetAngle);
        const restored = rowsRef.current.map((row) => {
          const draft = cached.rowDrafts[row.id];
          if (!draft) return row;
          return {
            ...row,
            angle: targetAngle,
            emailSubject: draft.emailSubject,
            emailBody: draft.emailBody,
            followupDay3: draft.followupDay3,
            followupDay7: draft.followupDay7,
            linkedinDm: draft.linkedinDm,
            hookSummary: draft.hookSummary,
            inferenceMs: draft.inferenceMs,
            tokensPerSec: draft.tokensPerSec,
            completionTokens: draft.completionTokens,
          };
        });
        rowsRef.current = restored;
        setRows(restored);
        void (async () => {
          const finalVerdict = await synthesizeVerdict(
            restored,
            offer,
            targetAngle,
            memorySummary.verdictMemoryNote,
            currentRunId,
          );
          if (runIdRef.current !== currentRunId) return;
          if (activeBatchIdRef.current) {
            const existing = loadWorkspace().savedBatches.find(
              (b) => b.id === activeBatchIdRef.current,
            );
            if (existing) {
              const updated: SavedWeeklyBatch = {
                ...existing,
                angle: targetAngle,
                rows: rowsRef.current,
                verdict: finalVerdict,
                angleSnapshots,
              };
              updateSavedBatch(updated);
              onBatchSaved?.(updated);
            }
          }
        })();
        return;
      }

      const eligibleRows = rowsRef.current.filter((r) => r.status === "done");
      if (eligibleRows.length === 0) return;

      reangleAbortRef.current?.abort();
      stopReangleTimer();
      const controller = new AbortController();
      reangleAbortRef.current = controller;

      setBatchAngle(targetAngle);
      setAngleFromMemory(false);
      setBatchReangling(true);
      setReangleTargetAngle(targetAngle);
      setReangleElapsedMs(0);
      setReangleTokens(0);
      setGlobalError(null);

      reangleStartedAtRef.current = performance.now();
      const tick = () => {
        setReangleElapsedMs(Math.round(performance.now() - reangleStartedAtRef.current));
        reangleRafRef.current = requestAnimationFrame(tick);
      };
      reangleRafRef.current = requestAnimationFrame(tick);

      try {
        const res = await fetch("/api/reangle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            offer,
            targetPersona,
            angle: targetAngle,
            customTone: customTone || undefined,
            rows: eligibleRows.map((r) => ({
              id: r.id,
              domain: r.domain,
              companyName: r.companyName,
              verdict: r.verdict,
              signals: r.signals,
              crawledContextText: r.crawledContextText || "",
            })),
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || `Re-angle failed (${res.status}).`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const updateRows = (updater: (prev: BatchRowResult[]) => BatchRowResult[]) => {
          const next = updater(rowsRef.current);
          rowsRef.current = next;
          setRows(next);
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (runIdRef.current !== currentRunId) break;

          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            let eventName = "";
            let dataStr = "";
            for (const line of block.split("\n")) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              if (line.startsWith("data:")) dataStr += line.slice(5).trim();
            }
            if (!eventName || !dataStr) continue;
            const payload = JSON.parse(dataStr);

            if (eventName === "reangle_token") {
              const partial = extractPartialRowFields(payload.rawPreview || "");
              setReangleTokens(payload.totalTokens || 0);
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId
                    ? {
                        ...row,
                        angle: targetAngle,
                        emailSubject: partial.emailSubject || row.emailSubject,
                        emailBody: partial.emailBody || row.emailBody,
                        followupDay3: partial.followupDay3 || row.followupDay3,
                        followupDay7: partial.followupDay7 || row.followupDay7,
                        linkedinDm: partial.linkedinDm || row.linkedinDm,
                      }
                    : row,
                ),
              );
            } else if (eventName === "reangle_row_done") {
              setReangleTokens(payload.totalTokens || 0);
              updateRows((prev) =>
                prev.map((row) =>
                  row.id === payload.rowId
                    ? {
                        ...row,
                        angle: targetAngle,
                        emailSubject: payload.emailSubject || row.emailSubject,
                        emailBody: payload.emailBody || row.emailBody,
                        followupDay3: payload.followupDay3 ?? "",
                        followupDay7: payload.followupDay7 ?? "",
                        linkedinDm: payload.linkedinDm || row.linkedinDm,
                        hookSummary: payload.hookSummary || row.hookSummary,
                        inferenceMs: payload.inferenceMs ?? row.inferenceMs,
                        completionTokens: payload.completionTokens ?? row.completionTokens,
                        tokensPerSec: payload.tokensPerSec ?? row.tokensPerSec,
                      }
                    : row,
                ),
              );
            } else if (eventName === "reangle_done") {
              stopReangleTimer();
              const elapsed =
                payload.elapsedMs ??
                Math.round(performance.now() - reangleStartedAtRef.current);
              const tokens = payload.totalTokens ?? 0;
              const tps = payload.tokensPerSec ?? 0;
              setReangleElapsedMs(elapsed);
              setReangleTokens(tokens);

              const snapshot = buildAngleSnapshot(
                targetAngle,
                rowsRef.current,
                elapsed,
                tokens,
                tps,
              );
              const nextSnapshots = { ...angleSnapshots, [targetAngle]: snapshot };
              setAngleSnapshots(nextSnapshots);
              void (async () => {
                const finalVerdict = await synthesizeVerdict(
                  rowsRef.current,
                  offer,
                  targetAngle,
                  memorySummary.verdictMemoryNote,
                  currentRunId,
                );
                if (runIdRef.current !== currentRunId) return;
                const updatedBatch: SavedWeeklyBatch = {
                  id: activeBatchIdRef.current ?? "active-live",
                  savedAt: new Date().toISOString(),
                  profileId,
                  presetId: null,
                  presetTag: null,
                  offer,
                  targetPersona,
                  angle: targetAngle,
                  domainsInput,
                  customTone: customTone || undefined,
                  elapsedMs: telemetry.elapsedMs,
                  totalTokens: telemetry.totalTokens,
                  aggregateTokensPerSec: telemetry.aggregateTokensPerSec,
                  model: telemetry.model,
                  rows: rowsRef.current,
                  verdict: finalVerdict,
                  angleSnapshots: nextSnapshots,
                };
                if (activeBatchIdRef.current) {
                  const existing = loadWorkspace().savedBatches.find(
                    (b) => b.id === activeBatchIdRef.current,
                  );
                  if (existing) {
                    const merged: SavedWeeklyBatch = {
                      ...updatedBatch,
                      savedAt: existing.savedAt,
                    };
                    updateSavedBatch(merged);
                    onBatchSaved?.(merged);
                  } else {
                    onActiveBatchChange?.(updatedBatch);
                  }
                } else {
                  onActiveBatchChange?.(updatedBatch);
                }
              })();
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setGlobalError(
            err instanceof Error ? err.message : "Batch re-angle failed.",
          );
        }
      } finally {
        // Only clear re-angle UI state if this run is still the active one
        if (runIdRef.current === currentRunId) {
          stopReangleTimer();
          setBatchReangling(false);
          setReangleTargetAngle(null);
        }
      }
    },
    [
      angleSnapshots,
      batchReangling,
      domainsInput,
      memorySummary.verdictMemoryNote,
      offer,
      onActiveBatchChange,
      profileId,
      stopReangleTimer,
      synthesizeVerdict,
      targetPersona,
      telemetry.aggregateTokensPerSec,
      telemetry.elapsedMs,
      telemetry.model,
      telemetry.running,
      telemetry.totalTokens,
    ],
  );

  const handleStop = () => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    reangleAbortRef.current?.abort();
    verdictAbortRef.current?.abort();
    stopTimer();
    stopReangleTimer();
    // Never leave rows stuck on "Crawling…" / "Streaming…" spinners after a stop
    const stoppedRows = rowsRef.current.map((row) =>
      row.status === "queued" || row.status === "crawling" || row.status === "streaming"
        ? {
            ...row,
            status: "error" as const,
            errorMessage:
              "Run stopped before this account finished. Open the row to retry live crawl or draft from a note.",
          }
        : row,
    );
    rowsRef.current = stoppedRows;
    setRows(stoppedRows);
    setReanglingRowId(null);
    setTelemetry((prev) => ({ ...prev, running: false }));
    setBatchReangling(false);
    setReangleTargetAngle(null);
    setVerdictLoading(false);
  };

  // "New week": clear results and return to the cold-visit command bar (inputs kept for editing)
  const handleNewWeek = () => {
    onNewWeek?.();
    activeBatchIdRef.current = null;
    runIdRef.current += 1;
    abortRef.current?.abort();
    reangleAbortRef.current?.abort();
    verdictAbortRef.current?.abort();
    stopTimer();
    stopReangleTimer();
    rowsRef.current = [];
    setRows([]);
    setSelectedRowId(null);
    setVerdict(null);
    setVerdictLoading(false);
    setAngleSnapshots({});
    setBatchReangling(false);
    setReangleTargetAngle(null);
    setReangleElapsedMs(0);
    setReangleTokens(0);
    setGlobalError(null);
    setManualNotes({});
    setSortMode("input");
    setViewMode("matrix");
    setInputsOpen(false);
    setTelemetry({
      running: false,
      startedAt: null,
      elapsedMs: 0,
      totalTokens: 0,
      aggregateTokensPerSec: 0,
      completedRows: 0,
      blockedRows: 0,
      totalRows: 0,
      model: null,
      usedFallback: false,
    });
  };

  // Close the "How it works" popover on Esc
  useEffect(() => {
    if (!howOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHowOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [howOpen]);

  // Load a saved weekly batch from local history (0ms reopen)
  useEffect(() => {
    if (!loadedBatchRequest || loadedBatchRequest.nonce === lastLoadedNonceRef.current) return;
    lastLoadedNonceRef.current = loadedBatchRequest.nonce;
    const batch = loadedBatchRequest.batch;

    runIdRef.current += 1;
    abortRef.current?.abort();
    reangleAbortRef.current?.abort();
    verdictAbortRef.current?.abort();
    stopTimer();
    stopReangleTimer();

    const loadedRows = batch.rows.map((r) => ({ ...r }));
    rowsRef.current = loadedRows;
    setRows(loadedRows);
    setOffer(batch.offer);
    setTargetPersona(batch.targetPersona);
    setCustomTone(batch.customTone ?? "");
    setDomainsInput(batch.domainsInput || loadedRows.map((r) => r.domain).join("\n"));
    setBatchAngle(batch.angle);
    setAngleFromMemory(false);
    setAngleSnapshots(batch.angleSnapshots ?? {});
    setVerdict(batch.verdict ?? buildFallbackVerdict(loadedRows, batch.angle));
    setVerdictLoading(false);
    setBatchReangling(false);
    setReangleTargetAngle(null);
    setReangleElapsedMs(0);
    setReangleTokens(0);
    setGlobalError(null);
    setManualNotes({});
    setSortMode("ranked");
    setViewMode("matrix");
    setInputsOpen(false);

    const topLoaded =
      [...loadedRows]
        .filter((r) => r.status === "done" && r.verdict !== "skip")
        .sort((a, b) => b.icpScore - a.icpScore)[0] ??
      loadedRows[0] ??
      null;
    setSelectedRowId(topLoaded?.id ?? null);
    setTelemetry({
      running: false,
      startedAt: null,
      elapsedMs: batch.elapsedMs,
      totalTokens: batch.totalTokens,
      aggregateTokensPerSec: batch.aggregateTokensPerSec,
      completedRows: loadedRows.filter((r) => r.status === "done").length,
      blockedRows: loadedRows.filter((r) => r.status === "blocked").length,
      totalRows: loadedRows.length,
      model: batch.model,
      usedFallback: false,
    });
    activeBatchIdRef.current = batch.id;
    onActiveBatchChange?.(batch);
  }, [loadedBatchRequest, onActiveBatchChange, stopReangleTimer, stopTimer]);

  // Single-row recovery (manual note or retry) & single-row quick re-angle (~1s)
  const runSingleRow = async (
    row: BatchRowResult,
    opts: {
      angle?: AngleId;
      manualNote?: string;
      forceRecrawl?: boolean;
    },
  ) => {
    const nextAngle = opts.angle ?? row.angle;
    const currentRunId = runIdRef.current;
    setReanglingRowId(row.id);

    const updateRows = (updater: (prev: BatchRowResult[]) => BatchRowResult[]) => {
      const next = updater(rowsRef.current);
      rowsRef.current = next;
      setRows(next);
    };

    updateRows((prev) =>
      prev.map((r) =>
        r.id === row.id
          ? {
              ...r,
              status: opts.forceRecrawl ? "crawling" : "streaming",
              errorMessage: undefined,
            }
          : r,
      ),
    );

    try {
      const res = await fetch("/api/row", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: row.domain,
          companyName: row.companyName,
          offer,
          targetPersona,
          angle: nextAngle,
          manualNote: opts.manualNote,
          cachedContextText: opts.forceRecrawl ? undefined : row.crawledContextText,
          cachedSources: opts.forceRecrawl
            ? undefined
            : row.crawledPages.map((p) => p.source),
        }),
      });

      if (!res.ok || !res.body) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || `Row request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (runIdRef.current !== currentRunId) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          let eventName = "";
          let dataStr = "";
          for (const line of block.split("\n")) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            if (line.startsWith("data:")) dataStr += line.slice(5).trim();
          }
          if (!eventName || !dataStr) continue;
          const payload = JSON.parse(dataStr);

          if (eventName === "row_crawled") {
            {
              const pages = (payload.crawledPages as CrawledPage[]) || [];
              const snapshotPages =
                pages.length > 0
                  ? pages.map((p) => ({ source: p.source, text: p.excerpt || "" }))
                  : [{ source: "homepage", text: String(payload.crawledContextText || "") }];
              const snapDomain = String(payload.domain || "");
              if (snapDomain && snapshotPages.some((p) => p.text.length > 30)) {
                recordCrawlSnapshot(snapDomain, snapshotPages);
              }
            }
            updateRows((prev) =>
              prev.map((r) =>
                r.id === row.id
                  ? {
                      ...r,
                      status: "streaming",
                      crawlStatus: payload.crawlStatus || "ok",
                      crawledPages: payload.crawledPages || r.crawledPages,
                      crawledContextText:
                        payload.crawledContextText || r.crawledContextText,
                      crawlMs: payload.crawlMs ?? r.crawlMs,
                    }
                  : r,
              ),
            );
          } else if (eventName === "row_blocked") {
            updateRows((prev) =>
              prev.map((r) =>
                r.id === row.id
                  ? {
                      ...r,
                      status: "blocked",
                      crawlStatus: payload.crawlStatus || "blocked",
                      crawlErrorReason: payload.crawlErrorReason,
                    }
                  : r,
              ),
            );
          } else if (eventName === "row_token") {
            const partial = extractPartialRowFields(payload.rawPreview || "");
            updateRows((prev) =>
              prev.map((r) =>
                r.id === row.id
                  ? {
                      ...r,
                      emailSubject: partial.emailSubject || r.emailSubject,
                      emailBody: partial.emailBody || r.emailBody,
                      followupDay3: partial.followupDay3 || r.followupDay3,
                      followupDay7: partial.followupDay7 || r.followupDay7,
                      linkedinDm: partial.linkedinDm || r.linkedinDm,
                    }
                  : r,
              ),
            );
          } else if (eventName === "row_done") {
            const resData = payload.result;
            {
              const ctxRow = rowsRef.current.find((r) => r.id === row.id);
              const audit = auditEmailHonesty({
                emailSubject: resData.emailSubject || "",
                emailBody: resData.emailBody || "",
                followupDay3: resData.followupDay3,
                followupDay7: resData.followupDay7,
                signals: resData.signals || [],
                verdict: resData.verdict,
                crawledContextText: ctxRow?.crawledContextText,
              });
              appendQualityLog({
                type: "row",
                domain: String(payload.domain || row.domain),
                verdict: resData.verdict,
                score: resData.icpScore,
                signals: (resData.signals || []).length,
                ungrounded: resData.ungroundedSignals ?? 0,
                honestyPassed: audit.passedCount,
                honestyTotal: audit.totalCount,
              });
            }
            const resolvedAngle: AngleId = payload.angle || nextAngle;
            updateRows((prev) =>
              prev.map((r) =>
                r.id === row.id
                  ? {
                      ...r,
                      status: "done",
                      companyName: resData.companyName || r.companyName,
                      verdict: resData.verdict,
                      verdictReason: resData.verdictReason,
                      disqualifyingSignal: resData.disqualifyingSignal,
                      icpScore: resData.icpScore,
                      scoreBreakdown: resData.scoreBreakdown,
                      signals: resData.signals || [],
                      emailSubject: resData.emailSubject || "",
                      emailBody: resData.emailBody || "",
                      followupDay3: resData.followupDay3 || "",
                      followupDay7: resData.followupDay7 || "",
                      linkedinDm: resData.linkedinDm || "",
                      hookSummary: resData.hookSummary,
                      angle: resolvedAngle,
                      inferenceMs: payload.inferenceMs ?? 0,
                      ttftMs: payload.ttftMs ?? 0,
                      completionTokens: payload.completionTokens ?? 0,
                      tokensPerSec: payload.tokensPerSec ?? 0,
                      crawledContextText:
                        payload.crawledContextText || r.crawledContextText,
                    }
                  : r,
              ),
            );

            // Sync recovered / updated row cleanly into cached angle snapshot so toggling angles never drops it
            setAngleSnapshots((prev) => {
              const existing = prev[resolvedAngle];
              if (!existing) return prev;
              return {
                ...prev,
                [resolvedAngle]: buildAngleSnapshot(
                  resolvedAngle,
                  rowsRef.current,
                  existing.elapsedMs,
                  existing.tokens,
                  existing.tokensPerSec,
                ),
              };
            });

            void (async () => {
              const finalVerdict = await synthesizeVerdict(
                rowsRef.current,
                offer,
                batchAngle,
                memorySummary.verdictMemoryNote,
                currentRunId,
              );
              if (runIdRef.current !== currentRunId) return;
              // Sync the recovered / re-angled row into the saved local batch history
              if (activeBatchIdRef.current) {
                const existing = loadWorkspace().savedBatches.find(
                  (b) => b.id === activeBatchIdRef.current,
                );
                if (existing) {
                  const mergedSnapshots = { ...existing.angleSnapshots };
                  const snap = mergedSnapshots[resolvedAngle];
                  if (snap) {
                    mergedSnapshots[resolvedAngle] = buildAngleSnapshot(
                      resolvedAngle,
                      rowsRef.current,
                      snap.elapsedMs,
                      snap.tokens,
                      snap.tokensPerSec,
                    );
                  }
                  const updated: SavedWeeklyBatch = {
                    ...existing,
                    rows: rowsRef.current,
                    verdict: finalVerdict,
                    angleSnapshots: mergedSnapshots,
                  };
                  updateSavedBatch(updated);
                  onBatchSaved?.(updated);
                }
              }
            })();
          } else if (eventName === "row_error") {
            updateRows((prev) =>
              prev.map((r) =>
                r.id === row.id
                  ? {
                      ...r,
                      status: "error",
                      errorMessage: payload.message || "Retry failed.",
                    }
                  : r,
              ),
            );
          }
        }
      }
    } catch (err) {
      updateRows((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? {
                ...r,
                status: "error",
                errorMessage: err instanceof Error ? err.message : "Failed.",
              }
            : r,
        ),
      );
    } finally {
      if (runIdRef.current === currentRunId) setReanglingRowId(null);
    }
  };

  // Global Cmd+Enter / Ctrl+Enter trigger — only while this workspace is the visible tab
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !telemetry.running) {
        e.preventDefault();
        void runBatch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [runBatch, telemetry.running, active]);

  const doneRows = useMemo(() => rows.filter((r) => r.status === "done"), [rows]);
  const qualifiedRows = useMemo(
    () =>
      doneRows
        .filter((r) => r.verdict !== "skip")
        .sort((a, b) => b.icpScore - a.icpScore),
    [doneRows],
  );
  const contactCount = useMemo(
    () => doneRows.filter((r) => r.verdict === "contact").length,
    [doneRows],
  );
  const skipCount = useMemo(
    () => doneRows.filter((r) => r.verdict === "skip").length,
    [doneRows],
  );
  const considerCount = useMemo(
    () => doneRows.filter((r) => r.verdict === "consider").length,
    [doneRows],
  );
  const filterCounts = useMemo(() => {
    let none = 0;
    let contacted = 0;
    let replied = 0;
    for (const r of doneRows) {
      if (r.verdict === "skip") continue;
      const outcome = memoryStore.outcomes[r.domain.toLowerCase()]?.status ?? "none";
      if (outcome === "replied") replied += 1;
      else if (outcome === "contacted") contacted += 1;
      else none += 1;
    }
    return { none, contacted, replied };
  }, [doneRows, memoryStore.outcomes]);

  const handleSelectDomainFromVerdict = useCallback((domain: string) => {
    const found = rowsRef.current.find(
      (r) => r.domain.toLowerCase() === domain.toLowerCase(),
    );
    if (found) setSelectedRowId(found.id);
  }, []);

  const handleExportCsv = () => {
    const exportRows = exportFilter === "qualified" ? qualifiedRows : doneRows;
    if (exportRows.length === 0) return;
    const compliantRows = exportRows.map((r) => ({
      ...r,
      emailBody: r.emailBody ? appendComplianceFooter(r.emailBody) : r.emailBody,
      followupDay3: r.followupDay3 ? appendComplianceFooter(r.followupDay3) : r.followupDay3,
      followupDay7: r.followupDay7 ? appendComplianceFooter(r.followupDay7) : r.followupDay7,
    }));
    const csv = buildOutboundCsv(compliantRows, weeklySlots);
    triggerCsvDownload(
      csv,
      `salvo-this-weeks-10-${exportFilter}-${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  const handleCopyQualified = () => {
    if (qualifiedRows.length === 0) return;
    const text = qualifiedRows
      .map((r) => {
        const slot = weeklySlots[r.id] === "today" ? "TODAY (TUE)" : "THURSDAY";
        return [
          `=== ${r.companyName} (${r.domain}) · ${r.icpScore}/100 · ${slot} ===`,
          `Subject: ${r.emailSubject}`,
          appendComplianceFooter(stripSignalMarkers(r.emailBody)),
          r.followupDay3 ? `\n[Day 3 Follow-Up]\n${appendComplianceFooter(stripSignalMarkers(r.followupDay3))}` : "",
          r.followupDay7 ? `\n[Day 7 Follow-Up]\n${appendComplianceFooter(stripSignalMarkers(r.followupDay7))}` : "",
          r.linkedinDm ? `\n[LinkedIn DM]\n${r.linkedinDm}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");
    void copyText("copy-all-qualified", text);
  };

  const activeModelDisplay =
    telemetry.model || health?.defaultModelShort || "nexus router";

  useEffect(() => {
    setEditingDm(false);
  }, [selectedRow?.id]);

  const selectedOutcomeStatus: FounderOutcomeStatus = selectedRow
    ? memoryStore.outcomes[selectedRow.domain.toLowerCase()]?.status ?? "none"
    : "none";

  const showCollapsedBar = rows.length > 0 && !inputsOpen;

  const updateRowDraft = useCallback(
    (rowId: string, patch: RowDraftPatch) => {
      const editedRow = rowsRef.current.find((r) => r.id === rowId);
      appendQualityLog({
        type: "draft_edit",
        domain: editedRow?.domain ?? rowId,
        field: Object.keys(patch).join(","),
      });
      const nextRows = rowsRef.current.map((r) =>
        r.id === rowId ? { ...r, ...patch } : r,
      );
      rowsRef.current = nextRows;
      setRows(nextRows);
      if (activeBatchIdRef.current) {
        const store = loadWorkspace();
        const saved = store.savedBatches.find((b) => b.id === activeBatchIdRef.current);
        if (saved) {
          const updatedBatch = {
            ...saved,
            rows: saved.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
          };
          updateSavedBatch(updatedBatch);
          onActiveBatchChange?.(updatedBatch);
        }
      }
    },
    [onActiveBatchChange],
  );

  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      startBatch: (inputs) => {
        const nextAngle = inputs.angle ?? "default";
        const tone = (inputs.customTone ?? "").trim().slice(0, 200);
        setOffer(inputs.offer);
        setTargetPersona(inputs.targetPersona);
        setDomainsInput(inputs.domainsInput);
        setCustomTone(tone);
        setBatchAngle(nextAngle);
        void runBatch({
          domainsText: inputs.domainsInput,
          offerText: inputs.offer,
          personaText: inputs.targetPersona,
          angleOverride: nextAngle,
          customToneOverride: tone,
          presetId: null,
        });
      },
      runBatch: () => void runBatch(),
      stop: handleStop,
      newWeek: handleNewWeek,
      reangle: (angle) => void handleBatchReangle(angle),
      openInputs: () => setInputsOpen(true),
      runSingleRow: (row, opts) => void runSingleRow(row, opts ?? {}),
      clearMemory: handleClearMemory,
      updateRowDraft,
    };
    return () => {
      apiRef.current = null;
    };
  }, [
    apiRef,
    runBatch,
    handleStop,
    handleNewWeek,
    handleBatchReangle,
    runSingleRow,
    handleClearMemory,
    updateRowDraft,
  ]);

  const globalErrorBanner = globalError ? (
    <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
        <span>{globalError}</span>
      </div>
      <button
        type="button"
        onClick={() => void runBatch()}
        className="inline-flex cursor-pointer items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 font-medium text-red-900 hover:bg-red-50"
      >
        <RotateCcw className="h-3 w-3" />
        Retry
      </button>
    </div>
  ) : null;

  return (
    <div className={`flex flex-col bg-canvas text-ink ${embedded ? "" : "min-h-screen"}`}>
      {/* Slim Header — solid crisp surface, zero glassmorphism (hidden when embedded in AppShell) */}
      {!embedded && (
      <header className="sticky top-0 z-30 border-b border-border bg-canvas">
        <div className="mx-auto flex h-14 max-w-[1340px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <SalvoBrand size="md" />
            <span className="hidden text-xs text-ink-subtle sm:inline">
              The outbound researcher for founders who sell it themselves
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {memorySummary.hasData && (
              <button
                type="button"
                onClick={handleClearMemory}
                title="Clear locally saved contacted/replied marks"
                className="hidden cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[11px] text-ink-muted hover:border-ink hover:text-ink sm:inline-flex"
              >
                <History className="h-3 w-3 text-accent" />
                <span>
                  Local: {memorySummary.totalContacted} sent · {memorySummary.totalReplied} replied
                </span>
                <Trash2 className="h-3 w-3 text-ink-subtle" />
              </button>
            )}
            <span
              title="No login, no database — drafts and local memory stay in your browser"
              className="hidden rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-muted lg:inline-flex"
            >
              Demo · local
            </span>
            <span className="hidden rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-muted md:inline-flex">
              {activeModelDisplay}
            </span>
            <button
              type="button"
              onClick={() => setHowOpen(true)}
              aria-label="How it works"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink"
            >
              <CircleHelp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">How it works</span>
            </button>
            {health && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                  health.fireworksConfigured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    health.fireworksConfigured ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {health.fireworksConfigured ? "Fireworks Ready" : "API Key Pending"}
              </span>
            )}
          </div>
        </div>
      </header>
      )}

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        {/* Command Bar — full form on cold visit / while editing; auto-collapses to a summary bar once results are active */}
        {showCollapsedBar ? (
          <section
            aria-label="Workspace summary"
            className="rounded-xl border border-border bg-surface px-3.5 py-2.5 shadow-[0_1px_2px_rgba(17,17,16,0.03)]"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="shrink-0 rounded border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
                  Weekly batch
                </span>
                <span
                  className="hidden min-w-0 truncate text-xs text-ink-muted sm:inline"
                  title={offer}
                >
                  {offer}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
                  {parsedDomains.length} accounts · {getAngleOption(batchAngle).label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInputsOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink"
                >
                  <Pencil className="h-3 w-3" />
                  Edit inputs
                </button>

                <button
                  type="button"
                  onClick={handleNewWeek}
                  title="Clear results and start a fresh week"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:border-ink hover:text-ink"
                >
                  <Plus className="h-3 w-3" />
                  New week
                </button>

                {telemetry.running ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-ink bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition hover:bg-ink/90"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runBatch()}
                    disabled={parsedDomains.length === 0 || offer.trim().length < 10}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Re-run
                  </button>
                )}
              </div>
            </div>
            {globalErrorBanner}
          </section>
        ) : (
        <section className="rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(17,17,16,0.03)] sm:p-5">
          {rows.length > 0 && (
            <div className="mb-3.5 flex flex-wrap items-center justify-end gap-2 border-b border-border pb-3">
              <span className="hidden font-mono text-[11px] text-ink-subtle sm:inline">
                Cmd + Enter to run
              </span>
              <button
                type="button"
                onClick={() => setInputsOpen(false)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[11px] text-ink-muted transition hover:border-ink hover:text-ink"
              >
                <X className="h-3 w-3" />
                Hide inputs
              </button>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left: Offer + Buyer + Starting Angle */}
            <div className="flex flex-col gap-3 lg:col-span-7">
              <div>
                <label
                  htmlFor="offer-input"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
                >
                  What You Sell
                </label>
                <textarea
                  id="offer-input"
                  rows={3}
                  value={offer}
                  onChange={(e) => setOffer(e.target.value)}
                  placeholder="What are you selling this week, who is it built for, and what concrete problem does it fix?"
                  className="w-full resize-none rounded-lg border border-border bg-canvas px-3 py-2 text-sm leading-relaxed text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="persona-input"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted"
                  >
                    Who You&apos;re Writing To
                  </label>
                  <input
                    id="persona-input"
                    type="text"
                    value={targetPersona}
                    onChange={(e) => setTargetPersona(e.target.value)}
                    placeholder="e.g. Owner / GM, Founder, Head of Growth"
                    className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="angle-select"
                      className="text-xs font-bold uppercase tracking-wider text-ink-muted"
                    >
                      Starting Angle
                    </label>
                    {angleFromMemory && memorySummary.recommendedAngleLabel && (
                      <span className="font-mono text-[10px] text-accent">
                        from local memory
                      </span>
                    )}
                  </div>
                  <select
                    id="angle-select"
                    value={batchAngle}
                    onChange={(e) => {
                      setBatchAngle(e.target.value as AngleId);
                      setAngleFromMemory(false);
                    }}
                    className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink outline-none transition focus:border-ink"
                  >
                    {ANGLE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Right: This Week's 10 Domains */}
            <div className="flex flex-col lg:col-span-5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="domains-input"
                  className="text-xs font-bold uppercase tracking-wider text-ink-muted"
                >
                  This Week&apos;s 10 Accounts
                </label>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  {domainMeta.invalidCount > 0 && (
                    <span
                      title="Private hosts, raw IPs, unsafe schemes, and malformed domains are skipped by the SSRF guard."
                      className="text-ink-subtle"
                    >
                      {domainMeta.invalidCount} invalid skipped
                    </span>
                  )}
                  {domainMeta.overflowCount > 0 && (
                    <span className="text-amber-700">
                      +{domainMeta.overflowCount} trimmed (max 10)
                    </span>
                  )}
                  <span className="text-ink-subtle">{parsedDomains.length} / 10</span>
                </div>
              </div>
              <textarea
                id="domains-input"
                rows={4}
                value={domainsInput}
                onChange={(e) => setDomainsInput(e.target.value)}
                placeholder={"applewoodfixit.com\nchristophersplumbing.com\ncooperclimatecontrol.com\nroto-rooter.com"}
                className="flex-1 resize-none rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none transition placeholder:text-ink-subtle focus:border-ink"
              />
            </div>
          </div>

          {/* Action Row */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div className="text-xs text-ink-muted">
              Replaces 15 open tabs, spreadsheets, ChatGPT, and skipped research — judged, grounded, and drafted with Day-3/Day-7 follow-ups in ~5s.
            </div>

            <div className="flex items-center gap-2">
              {telemetry.running ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-subtle"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop Run
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runBatch()}
                  disabled={parsedDomains.length === 0 || offer.trim().length < 10}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5 fill-current" />
                  Research{" "}
                  {parsedDomains.length > 0
                    ? `These ${parsedDomains.length}`
                    : "This Week's 10"}
                </button>
              )}
            </div>
          </div>

          {globalErrorBanner}
        </section>
        )}

        {/* Live Telemetry HUD */}
        {rows.length > 0 && (
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-surface px-4 py-3">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                <span>Elapsed</span>
                {telemetry.running && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-accent">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                    LIVE
                  </span>
                )}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                {(telemetry.elapsedMs / 1000).toFixed(2)}s
              </div>
              <div className="mt-0.5 text-[11px] text-ink-subtle">
                {telemetry.completedRows}/{telemetry.totalRows} researched
                {telemetry.blockedRows > 0 ? ` · ${telemetry.blockedRows} blocked` : ""}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface px-4 py-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                Tokens Streamed
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                {telemetry.totalTokens.toLocaleString()}
              </div>
              <div className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-subtle">
                {telemetry.aggregateTokensPerSec > 0
                  ? `${Math.round(telemetry.aggregateTokensPerSec)} tok/s aggregate`
                  : "Waiting for first token"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface px-4 py-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                Routed Model
              </div>
              <div className="mt-1 truncate font-mono text-sm font-bold text-ink">
                {activeModelDisplay}
              </div>
              <div className="mt-0.5 text-[11px] text-ink-muted">
                Fireworks Nexus Ultra-fast
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface px-4 py-3">
              <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                This Week&apos;s Cut
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono text-xl font-bold tabular-nums sm:text-2xl">
                <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="text-emerald-700">{contactCount}</span>
                  <span className="font-sans text-[11px] font-normal text-ink-subtle">
                    worth Tue
                  </span>
                </span>
                <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="text-stone-600">{skipCount}</span>
                  <span className="font-sans text-[11px] font-normal text-ink-subtle">
                    skip
                  </span>
                </span>
                {considerCount > 0 && (
                  <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-amber-700">{considerCount}</span>
                    <span className="font-sans text-[11px] font-normal text-ink-subtle">
                      consider
                    </span>
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[11px] text-ink-subtle">
                Contact first, consider later, skip the rest
              </div>
            </div>
          </section>
        )}

        {/* Stage 2: Editorial Verdict Layer */}
        {rows.length > 0 && (
          <VerdictPanel
            verdict={verdict}
            loading={verdictLoading}
            totalRows={rows.length}
            selectedDomain={selectedRow?.domain}
            memorySummary={memorySummary}
            onSelectDomain={handleSelectDomainFromVerdict}
            onClearMemory={handleClearMemory}
          />
        )}

        {/* Stage 3: Whole-Batch Live Re-Angle + Compare Angles Strip */}
        {!telemetry.running && doneRows.length > 0 && (
          <BatchReangleBar
            activeAngle={batchAngle}
            reangling={batchReangling}
            reangleElapsedMs={reangleElapsedMs}
            reangleTokens={reangleTokens}
            reangleTargetAngle={reangleTargetAngle}
            doneRowCount={doneRows.length}
            snapshots={angleSnapshots}
            rows={rows}
            onSelectAngle={(angle) => void handleBatchReangle(angle)}
          />
        )}

        {/* Main Split Workspace: Matrix OR Weekly Rhythm + Account Inspector */}
        {rows.length > 0 && (
          <section id="results" className="grid scroll-mt-28 gap-5 lg:grid-cols-12">
            {/* Left: Matrix / Weekly Rhythm Switcher */}
            <div className="flex min-w-0 flex-col gap-3 lg:col-span-7">
              {/* View Mode + Sort + Export Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <div className="inline-flex max-w-full flex-wrap rounded-lg border border-border bg-canvas p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode("matrix")}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                        viewMode === "matrix"
                          ? "bg-surface text-ink shadow-xs"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      <LayoutList className="h-3.5 w-3.5" />
                      Matrix ({rows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("weekly")}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                        viewMode === "weekly"
                          ? "bg-surface text-ink shadow-xs"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      This Week&apos;s Plan
                      {doneRows.length > 0 && (
                        <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
                          ({weeklyCounts.today}/{weeklyCounts.thursday}/{weeklyCounts.skip})
                        </span>
                      )}
                    </button>
                  </div>

                  {viewMode === "matrix" && doneRows.length > 1 && !telemetry.running && (
                    <button
                      type="button"
                      onClick={() =>
                        setSortMode((prev) => (prev === "ranked" ? "input" : "ranked"))
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[11px] text-ink-muted hover:border-ink hover:text-ink"
                    >
                      <ArrowDownWideNarrow className="h-3 w-3" />
                      {sortMode === "ranked" ? "By Fit" : "Input Order"}
                    </button>
                  )}
                </div>

                {doneRows.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {qualifiedRows.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCopyQualified}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-xs font-medium text-ink-muted hover:border-ink hover:text-ink"
                      >
                        {copiedKey === "copy-all-qualified" ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied {qualifiedRows.length}
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy Qualified
                          </>
                        )}
                      </button>
                    )}

                    <div className="inline-flex rounded-md border border-border bg-canvas p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setExportFilter("qualified")}
                        className={`cursor-pointer rounded px-2 py-0.5 font-medium transition ${
                          exportFilter === "qualified"
                            ? "bg-surface text-ink shadow-xs"
                            : "text-ink-subtle hover:text-ink"
                        }`}
                      >
                        No Skips
                      </button>
                      <button
                        type="button"
                        onClick={() => setExportFilter("all")}
                        className={`cursor-pointer rounded px-2 py-0.5 font-medium transition ${
                          exportFilter === "all"
                            ? "bg-surface text-ink shadow-xs"
                            : "text-ink-subtle hover:text-ink"
                        }`}
                      >
                        All
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleExportCsv}
                      title="Includes Email 1, Day-3 follow-up, Day-7 follow-up, LinkedIn DM, and weekly day slot"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-ink bg-ink px-2.5 py-1 text-xs font-medium text-canvas transition hover:bg-ink/90"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>
                )}
              </div>

              {doneRows.length > 0 && (
                <div
                  role="group"
                  aria-label="Filter accounts"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { id: "all", label: "All", count: rows.length },
                      { id: "contact", label: "Worth Tue", count: contactCount },
                      { id: "consider", label: "Consider", count: considerCount },
                      { id: "skip", label: "Skip", count: skipCount },
                      { id: "none", label: "Not contacted", count: filterCounts.none },
                      { id: "contacted", label: "Contacted", count: filterCounts.contacted },
                      { id: "replied", label: "Replied", count: filterCounts.replied },
                    ] as const
                  ).map((chip) => {
                    const active = resultFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setResultFilter(chip.id)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] font-bold transition-colors ${
                          active
                            ? "border-ink bg-ink text-canvas"
                            : "border-border bg-surface text-ink-muted hover:border-ink hover:text-ink"
                        }`}
                      >
                        {chip.label}
                        <span
                          className={`tabular-nums ${
                            active ? "text-canvas/70" : "text-ink-subtle"
                          }`}
                        >
                          {chip.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {viewMode === "weekly" ? (
                <WeeklyRhythmPanel
                  rows={rows}
                  selectedRowId={selectedRow?.id ?? null}
                  outcomes={memoryStore.outcomes}
                  onSelectRow={(id) => setSelectedRowId(id)}
                  onSetOutcome={handleSetOutcome}
                />
              ) : (
                <div>
                  {displayedRows.length === 0 && (
                    <div className="rounded-xl border border-dashed border-border-strong bg-surface px-4 py-8 text-center">
                      <p className="text-xs font-bold text-ink">
                        No accounts match this filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => setResultFilter("all")}
                        className="mt-2 inline-flex cursor-pointer items-center rounded-md border border-border bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-ink"
                      >
                        Reset filter
                      </button>
                    </div>
                  )}
                  <div className="relative flex flex-col gap-3 pl-4">
                    <span
                      aria-hidden="true"
                      className="absolute bottom-2 left-0 top-2 w-px bg-border"
                    />
                    {telemetry.running && (
                      <span
                        aria-hidden="true"
                        className="rail-pulse absolute left-[-2px] h-2 w-[5px] rounded-full bg-accent"
                      />
                    )}
                    {displayedRows.map((row, rowIdx) => {
                      const isSelected = selectedRow?.id === row.id;
                      const topSignal = row.signals[0];
                      const slot = weeklySlots[row.id];
                      const outcome =
                        memoryStore.outcomes[row.domain.toLowerCase()]?.status ?? "none";
                      const scoreEq = row.scoreBreakdown
                        ? `${row.scoreBreakdown.segmentFit.score}+${row.scoreBreakdown.budgetSignal.score}+${row.scoreBreakdown.timingSignal.score}+${row.scoreBreakdown.reachability.score}`
                        : undefined;

                      return (
                        <div
                          key={row.id}
                          data-account-node={row.domain}
                          onClick={() => setSelectedRowId(row.id)}
                          style={{ animationDelay: `${rowIdx * 45}ms` }}
                          className={`animate-fade-up group relative cursor-pointer rounded-xl border bg-surface px-4 py-3.5 pl-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(17,17,16,0.06)] ${
                            isSelected
                              ? "border-accent bg-accent-soft/30"
                              : "border-border hover:border-ink"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute left-[-21px] top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 bg-surface transition-colors ${
                              isSelected
                                ? "border-accent bg-accent"
                                : "border-border-strong group-hover:border-ink"
                            }`}
                          />
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <DomainIcon domain={row.domain} size={22} />
                                <span className="truncate text-sm font-bold text-ink">
                                  {row.companyName}
                                </span>
                                <span className="break-all font-mono text-[11px] text-ink-subtle">
                                  {row.domain}
                                </span>

                                {row.status === "queued" && (
                                  <span className="font-mono text-[11px] text-ink-subtle">
                                    Queued
                                  </span>
                                )}
                                {row.status === "crawling" && (
                                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Crawling live site
                                  </span>
                                )}
                                {row.status === "streaming" && (
                                  <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-accent">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Streaming · {row.completionTokens} tok
                                  </span>
                                )}
                                {row.status === "done" && (
                                  <>
                                    <VerdictBadge verdict={row.verdict} />
                                    {slot === "today" && (
                                      <span className="rounded border border-emerald-200/80 bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-emerald-800">
                                        Tue
                                      </span>
                                    )}
                                    {slot === "thursday" && (
                                      <span className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                        Thu
                                      </span>
                                    )}
                                  </>
                                )}
                                {row.status === "blocked" && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                                    <ShieldAlert className="h-3 w-3" />
                                    Crawl Blocked
                                  </span>
                                )}
                                {row.status === "error" && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[11px] font-medium text-red-800">
                                    Error
                                  </span>
                                )}
                              </div>

                              {row.status === "done" && (
                                <div className="mt-1.5 space-y-1">
                                  <p className="line-clamp-1 text-xs text-ink-muted">
                                    {row.verdict === "skip" && row.disqualifyingSignal
                                      ? `Skip: ${row.disqualifyingSignal}`
                                      : row.verdictReason}
                                  </p>
                                  {topSignal && (
                                    <div className="flex items-center gap-1.5 text-xs">
                                      <span className="shrink-0 rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-muted">
                                        {topSignal.source}
                                      </span>
                                      <span className="truncate text-ink">
                                        &ldquo;{topSignal.quote}&rdquo;
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {row.status === "done" && (
                                <div className="mt-2">
                                  {row.verdict !== "skip" ? (
                                    <StatusChain
                                      compact
                                      subject={row.companyName}
                                      status={outcome}
                                      onChange={(next) => handleSetOutcome(row, next)}
                                      stopPropagation
                                    />
                                  ) : (
                                    <span className="font-mono text-[10px] text-ink-subtle">
                                      Skip — no outreach, no follow-ups drafted
                                    </span>
                                  )}
                                </div>
                              )}

                              {row.status === "streaming" && (
                                <div className="mt-1.5 text-xs text-ink-muted">
                                  {row.emailSubject ? (
                                    <span className="line-clamp-1 font-medium text-ink">
                                      Subject: {row.emailSubject}
                                    </span>
                                  ) : row.verdictReason ? (
                                    <span className="line-clamp-1">{row.verdictReason}</span>
                                  ) : (
                                    <span className="font-mono text-[11px] text-ink-subtle">
                                      Reading {row.crawledPages.length || 1} live page(s), scoring fit &amp; drafting 3-touch cadence…
                                    </span>
                                  )}
                                </div>
                              )}

                              {row.status === "blocked" && (
                                <p className="mt-1 text-xs text-amber-900">
                                  {row.crawlErrorReason} — select row to paste a 1-line note or retry.
                                </p>
                              )}

                              {row.status === "error" && (
                                <p className="mt-1 text-xs text-red-700">
                                  {row.errorMessage}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1.5">
                              {row.status === "done" ? (
                                <>
                                  <ScoreRing
                                    score={row.icpScore}
                                    verdict={row.verdict}
                                    size={52}
                                  />
                                  {scoreEq && (
                                    <span className="font-mono text-[9px] tabular-nums text-ink-muted">
                                      {scoreEq}
                                    </span>
                                  )}
                                  <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
                                    {(row.inferenceMs / 1000).toFixed(2)}s ·{" "}
                                    {Math.round(row.tokensPerSec)} tok/s
                                  </span>
                                </>
                              ) : (
                                <ChevronRight className="h-4 w-4 text-ink-subtle" />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Account Inspector */}
            <div className="flex min-w-0 flex-col rounded-xl border border-border bg-surface lg:col-span-5">
              {selectedRow ? (
                <div className="flex flex-1 flex-col">
                  {/* Inspector Header */}
                  <div className="border-b border-border px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <DomainIcon domain={selectedRow.domain} size={28} />
                          <h2 className="truncate text-base font-bold text-ink">
                            {selectedRow.companyName}
                          </h2>
                          {selectedRow.status === "done" && (
                            <VerdictBadge verdict={selectedRow.verdict} />
                          )}
                        </div>
                        <a
                          href={`https://${selectedRow.domain}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 inline-flex max-w-full items-center gap-1 font-mono text-xs text-ink-subtle hover:text-ink"
                        >
                          <Globe className="h-3 w-3 shrink-0" />
                          <span className="truncate">{selectedRow.domain}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </div>

                      {selectedRow.status === "done" && (
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-2xl font-bold tabular-nums text-ink">
                            {selectedRow.icpScore}
                            <span className="text-xs font-normal text-ink-subtle">
                              /100
                            </span>
                          </div>
                          <div className="font-mono text-[10px] tabular-nums text-ink-subtle">
                            crawl {(selectedRow.crawlMs / 1000).toFixed(2)}s · ai{" "}
                            {(selectedRow.inferenceMs / 1000).toFixed(2)}s
                          </div>
                        </div>
                      )}
                    </div>

                    {selectedRow.status === "done" && selectedRow.verdictReason && (
                      <p className="mt-2 rounded-md bg-canvas px-2.5 py-2 text-xs leading-relaxed text-ink-muted">
                        {selectedRow.verdict === "skip" && selectedRow.disqualifyingSignal ? (
                          <>
                            <span className="font-mono text-[10px] font-bold uppercase text-stone-600">
                              Skip —{" "}
                            </span>
                            {selectedRow.disqualifyingSignal}
                          </>
                        ) : (
                          selectedRow.verdictReason
                        )}
                      </p>
                    )}

                    {selectedRow.status === "done" &&
                      (() => {
                        const hints = rankContactHints(extractContactHints(selectedRow));
                        if (hints.length === 0) return null;
                        return (
                          <div className="mt-2 rounded-md border border-border bg-canvas px-2.5 py-2">
                            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                              Contact hints found on crawled pages · not verified
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {hints.map((h) => (
                                <span
                                  key={h.email}
                                  title={h.detail}
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                                    h.severity === "warn"
                                      ? "border-amber-300 bg-amber-50 text-amber-900"
                                      : h.severity === "ok"
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                                        : "border-border bg-surface text-ink"
                                  }`}
                                >
                                  {h.email}
                                  <span className="ml-1 text-[9px] uppercase opacity-70">{h.label}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                    {/* Local-First Founder Outcome Tracking */}
                    {selectedRow.status === "done" && selectedRow.verdict !== "skip" && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                          Log outcome (local only)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleSetOutcome(
                                selectedRow,
                                selectedOutcomeStatus === "contacted"
                                  ? "none"
                                  : "contacted",
                              )
                            }
                            className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition ${
                              selectedOutcomeStatus === "contacted" ||
                              selectedOutcomeStatus === "replied"
                                ? "border-ink bg-ink text-canvas"
                                : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                            }`}
                          >
                            <Check className="h-2.5 w-2.5" />
                            Contacted
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSetOutcome(
                                selectedRow,
                                selectedOutcomeStatus === "replied"
                                  ? "contacted"
                                  : "replied",
                              )
                            }
                            className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition ${
                              selectedOutcomeStatus === "replied"
                                ? "border-emerald-700 bg-emerald-700 text-white"
                                : "border-border bg-canvas text-ink-muted hover:border-emerald-600 hover:text-emerald-800"
                            }`}
                          >
                            <MessageSquare className="h-2.5 w-2.5" />
                            Replied
                          </button>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: "meeting", label: "Meeting booked" },
                              { id: "won", label: "Won" },
                              { id: "lost", label: "Lost" },
                            ] as const
                          ).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              aria-pressed={selectedOutcomeStatus === st.id}
                              onClick={() => {
                                handleSetOutcome(selectedRow, st.id);
                                if (st.id === "lost") {
                                  onToggleSuppressed?.(selectedRow.domain, true, selectedRow.companyName);
                                }
                              }}
                              className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                                selectedOutcomeStatus === st.id
                                  ? st.id === "lost"
                                    ? "border-red-700 bg-red-700 text-white"
                                    : "border-emerald-700 bg-emerald-700 text-white"
                                  : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              handleSetOutcome(selectedRow, "lost");
                              onToggleSuppressed?.(selectedRow.domain, true, selectedRow.companyName);
                              logActivity(selectedRow.domain, "suppress", "Email bounced — marked Lost + suppressed");
                            }}
                            className="cursor-pointer rounded border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] font-bold text-ink-muted transition hover:border-red-400 hover:text-red-700"
                          >
                            Bounced
                          </button>
                        </div>
                        {(() => {
                          const cp = getContactPerson(selectedRow.domain);
                          const email =
                            cp.email.trim() ||
                            rankContactHints(extractContactHints(selectedRow))[0]?.email ||
                            "";
                          return (
                            <div className="mt-2">
                              <CrmPushButton
                                domain={selectedRow.domain}
                                companyName={selectedRow.companyName}
                                outcome={selectedOutcomeStatus}
                                angle={selectedRow.angle}
                                icpScore={selectedRow.icpScore}
                                verdict={selectedRow.verdict}
                                email={email}
                                name={cp.name}
                                title={cp.title}
                                phone={cp.phone}
                                note={selectedRow.verdictReason}
                              />
                            </div>
                          );
                        })()}
                        {onToggleSuppressed && (
                          <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-ink">
                            <input
                              type="checkbox"
                              checked={suppressedDomains.includes(selectedRow.domain.toLowerCase())}
                              onChange={(e) =>
                                onToggleSuppressed(selectedRow.domain, e.target.checked, selectedRow.companyName)
                              }
                              className="h-3.5 w-3.5 accent-ink"
                            />
                            Do not contact again (suppress permanently)
                          </label>
                        )}
                      </div>
                    )}

                    {selectedRow.status === "done" && selectedRow.verdict !== "skip" && (
                      <ReplyTriagePanel
                        key={`triage-${selectedRow.id}`}
                        domain={selectedRow.domain}
                        companyName={selectedRow.companyName}
                        outcome={selectedOutcomeStatus}
                        initialSubject={selectedRow.emailSubject}
                        initialBody={selectedRow.emailBody}
                        toEmail={
                          getContactPerson(selectedRow.domain).email.trim() ||
                          rankContactHints(extractContactHints(selectedRow))[0]?.email ||
                          ""
                        }
                        onApplyStatus={(st) => handleSetOutcome(selectedRow, st)}
                        onSuppress={() =>
                          onToggleSuppressed?.(selectedRow.domain, true, selectedRow.companyName)
                        }
                      />
                    )}
                  </div>

                  {/* Blocked / Error Recovery State */}
                  {(selectedRow.status === "blocked" || selectedRow.status === "error") && (
                    <div className="flex flex-1 flex-col gap-4 p-4">
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
                        <div className="font-bold">
                          {selectedRow.status === "blocked"
                            ? "Automated crawl blocked on this domain"
                            : "Row generation failed"}
                        </div>
                        <p className="mt-1 text-amber-900">
                          {selectedRow.crawlErrorReason || selectedRow.errorMessage}
                        </p>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-muted">
                          Manual Fallback Note (1–2 sentences)
                        </label>
                        <textarea
                          rows={3}
                          value={manualNotes[selectedRow.id] || ""}
                          onChange={(e) =>
                            setManualNotes((prev) => ({
                              ...prev,
                              [selectedRow.id]: e.target.value,
                            }))
                          }
                          placeholder={`Paste what ${selectedRow.domain} does or a detail you noticed so Salvo can judge & draft without crawling.`}
                          className="w-full resize-none rounded-lg border border-border bg-canvas px-3 py-2 text-xs leading-relaxed text-ink outline-none focus:border-ink"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={
                            reanglingRowId === selectedRow.id ||
                            (manualNotes[selectedRow.id] || "").trim().length < 10
                          }
                          onClick={() =>
                            void runSingleRow(selectedRow, {
                              manualNote: manualNotes[selectedRow.id],
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Judge &amp; Draft From Note
                        </button>
                        <button
                          type="button"
                          disabled={reanglingRowId === selectedRow.id}
                          onClick={() =>
                            void runSingleRow(selectedRow, { forceRecrawl: true })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-2 text-xs font-medium text-ink transition hover:border-ink"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry Live Crawl
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Active / Completed Inspector Body */}
                  {(selectedRow.status === "done" ||
                    selectedRow.status === "streaming" ||
                    selectedRow.status === "crawling" ||
                    selectedRow.status === "queued") && (
                    <div className="flex flex-1 flex-col gap-4 p-4">
                      {selectedRow.status === "done" && (
                        <>
                          <SiteChangeNote domain={selectedRow.domain} />
                          <ContactPersonCard
                            domain={selectedRow.domain}
                            emailHints={extractContactHints(selectedRow)}
                            phoneHints={extractPhoneHints(selectedRow)}
                            socials={extractSocialLinks(selectedRow)}
                          />
                        </>
                      )}
                      {selectedRow.scoreBreakdown && (
                        <ScoreBreakdownPanel
                          key={`score-${selectedRow.id}`}
                          breakdown={selectedRow.scoreBreakdown}
                          defaultOpen={true}
                        />
                      )}

                      {selectedRow.status === "done" && (
                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                            <span>Re-angle just this account (~1s)</span>
                            {reanglingRowId === selectedRow.id && (
                              <span className="inline-flex items-center gap-1 font-mono text-accent">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Rewriting…
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {ANGLE_OPTIONS.map((opt) => {
                              const active = selectedRow.angle === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={
                                    reanglingRowId === selectedRow.id || batchReangling
                                  }
                                  onClick={() =>
                                    void runSingleRow(selectedRow, { angle: opt.id })
                                  }
                                  className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                                    active
                                      ? "border-ink bg-ink text-canvas"
                                      : "border-border bg-canvas text-ink-muted hover:border-ink hover:text-ink"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <EvidenceEmailPanel
                        key={`evidence-${selectedRow.id}`}
                        rowId={selectedRow.id}
                        status={selectedRow.status}
                        verdict={selectedRow.verdict}
                        emailSubject={selectedRow.emailSubject}
                        emailSubjectAlt={selectedRow.emailSubjectAlt}
                        emailBody={selectedRow.emailBody}
                        followupDay3={selectedRow.followupDay3}
                        followupDay7={selectedRow.followupDay7}
                        signals={selectedRow.signals}
                        crawledPages={selectedRow.crawledPages}
                        copiedKey={copiedKey}
                        onCopyText={(key, clean) => void copyText(key, clean)}
                        onUpdateDraft={(patch) => updateRowDraft(selectedRow.id, patch)}
                      />

                      {selectedRow.status === "done" && (
                        <HonestyChecklist
                          emailSubject={selectedRow.emailSubject}
                          emailBody={selectedRow.emailBody}
                          followupDay3={selectedRow.followupDay3}
                          followupDay7={selectedRow.followupDay7}
                          signals={selectedRow.signals}
                          verdict={selectedRow.verdict}
                          crawledContextText={selectedRow.crawledContextText}
                        />
                      )}

                      <AccountNotesPanel key={`notes-${selectedRow.id}`} domain={selectedRow.domain} />

                      <div className="rounded-lg border border-border bg-surface p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            <MessageSquare className="h-3.5 w-3.5" />
                            LinkedIn DM
                          </div>
                          {editingDm ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  updateRowDraft(selectedRow.id, { linkedinDm: dmDraft });
                                  setEditingDm(false);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border border-ink bg-ink px-2 py-0.5 text-[11px] font-bold text-canvas"
                              >
                                <Check className="h-3 w-3" />
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDm(false)}
                                aria-label="Cancel DM edit"
                                className="inline-flex cursor-pointer items-center rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setDmDraft(selectedRow.linkedinDm);
                                  setEditingDm(true);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
                              >
                                Edit
                              </button>
                              <button
                              type="button"
                              onClick={() =>
                                void copyText(
                                  `dm-${selectedRow.id}`,
                                  selectedRow.linkedinDm,
                                )
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink"
                            >
                              {copiedKey === `dm-${selectedRow.id}` ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </button>
                            {selectedRow.linkedinDm && (
                              <button
                                type="button"
                                onClick={() => {
                                  logOutboundEmail(selectedRow.domain, {
                                    step: "linkedin",
                                    body: selectedRow.linkedinDm,
                                  });
                                  logActivity(selectedRow.domain, "contact", "LinkedIn DM logged as sent");
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted hover:border-ink hover:text-ink"
                              >
                                Log as sent
                              </button>
                            )}
                            </>
                          )}
                        </div>
                        {editingDm ? (
                          <textarea
                            aria-label="Edit LinkedIn DM"
                            rows={4}
                            value={dmDraft}
                            onChange={(e) => setDmDraft(e.target.value)}
                            className="w-full resize-y rounded-md border border-border bg-canvas px-2.5 py-2 text-[13px] leading-relaxed text-ink outline-none focus:border-ink"
                          />
                        ) : (
                          <p className="text-[13px] leading-relaxed text-ink">
                            {selectedRow.linkedinDm || (
                              <span className="text-xs text-ink-subtle">
                                Streaming…
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </section>
        )}
      </main>

      {/* "How it works" lightweight dialog — Esc or click outside closes */}
      {!embedded && howOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHowOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-it-works-title"
            className="animate-scale-in w-full max-w-lg rounded-xl border border-border bg-surface p-5 shadow-[0_8px_24px_rgba(17,17,16,0.12)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-accent">
                  How it works
                </div>
                <h2
                  id="how-it-works-title"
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
              No login, no database, no sending. Salvo ends at drafts, a Tuesday/Thursday weekly plan, and CSV export. Local outcome memory lives only in your browser.
            </p>
          </div>
        </div>
      )}

      {/* Footer */}
      {!embedded && (
      <footer className="border-t border-border bg-canvas py-4">
        <div className="mx-auto flex max-w-[1340px] flex-wrap items-center justify-between gap-3 px-4 text-xs text-ink-subtle sm:px-6">
          <span>
            How it works: crawl → score → write, all parallel on Fireworks Ultra-fast. Ends at export + follow-up drafts; never sends email.
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 font-medium text-ink-muted">
            <Zap className="h-3 w-3 fill-accent text-accent" />
            Built with Nexus / Fireworks Ultra-fast
          </span>
        </div>
      </footer>
      )}
    </div>
  );
}
