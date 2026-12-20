import { ANGLE_MEMORY_STORAGE_KEY, loadAngleMemory } from "./angle-memory.ts";
import {
  DEMO_WORKSPACE_STORAGE_KEY,
  loadWorkspace,
  type SavedWeeklyBatch,
} from "./workspace.ts";
import { assignWeeklySlots } from "./csv.ts";
import { stripSignalMarkers } from "./evidence-markup.ts";
import { loadOffers } from "./offer-library.ts";
import { loadSuppressed } from "./suppression.ts";
import { appendComplianceFooter } from "./compliance.ts";

export function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildWeeklyMarkdown(batch: SavedWeeklyBatch): string {
  const slots = assignWeeklySlots(batch.rows);
  const done = batch.rows.filter((r) => r.status === "done");
  const qualified = done
    .filter((r) => r.verdict !== "skip")
    .sort((a, b) => b.icpScore - a.icpScore);
  const lines: string[] = [];
  lines.push(`# Weekly plan — ${batch.savedAt.slice(0, 10)}`);
  lines.push("");
  lines.push(`**Offer:** ${batch.offer}`);
  if (batch.targetPersona) lines.push(`**Target buyer:** ${batch.targetPersona}`);
  lines.push(`**Angle:** ${batch.angle} · ${done.length} judged · ${(batch.elapsedMs / 1000).toFixed(2)}s`);
  lines.push("");
  for (const slot of ["today", "thursday"] as const) {
    const rows = qualified.filter((r) => (slots[r.id] ?? "skip") === slot);
    if (rows.length === 0) continue;
    lines.push(`## ${slot === "today" ? "Tuesday wave" : "Thursday wave"} (${rows.length})`);
    lines.push("");
    for (const r of rows) {
      lines.push(`### ${r.companyName} — ${r.domain} · ${r.icpScore}/100`);
      if (r.verdictReason) lines.push(`_${r.verdictReason}_`);
      lines.push("");
      lines.push(`**Subject:** ${r.emailSubject}`);
      lines.push("");
      lines.push(appendComplianceFooter(stripSignalMarkers(r.emailBody)));
      if (r.followupDay3) {
        lines.push("");
        lines.push(`**Day 3:** ${appendComplianceFooter(stripSignalMarkers(r.followupDay3))}`);
      }
      if (r.followupDay7) {
        lines.push("");
        lines.push(`**Day 7:** ${appendComplianceFooter(stripSignalMarkers(r.followupDay7))}`);
      }
      if (r.linkedinDm) {
        lines.push("");
        lines.push(`**LinkedIn DM:** ${r.linkedinDm}`);
      }
      lines.push("");
    }
  }
  const skipped = done.filter((r) => r.verdict === "skip");
  if (skipped.length > 0) {
    lines.push(`## Skip — save your shot (${skipped.length})`);
    lines.push("");
    for (const r of skipped) {
      lines.push(`- **${r.companyName}** (${r.domain}) — ${r.disqualifyingSignal ?? r.verdictReason ?? "Not a fit"}`);
    }
  }
  return lines.join("\n");
}

function icsDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** All-day-ish follow-up calendar for Day 3 and Day 7 of every qualified account. */
export function buildFollowupIcs(batch: SavedWeeklyBatch): string {
  const slots = assignWeeklySlots(batch.rows);
  const anchor = new Date(batch.savedAt);
  const base = Number.isNaN(anchor.getTime()) ? new Date() : anchor;
  const qualified = batch.rows
    .filter((r) => r.status === "done" && r.verdict !== "skip")
    .sort((a, b) => b.icpScore - a.icpScore);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Salvo//Weekly Follow-ups//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const r of qualified) {
    const slotLabel = slots[r.id] === "today" ? "Tuesday" : "Thursday";
    const steps: Array<{ day: number; label: string; body: string }> = [
      { day: 3, label: "Day 3 follow-up", body: r.followupDay3 },
      { day: 7, label: "Day 7 follow-up", body: r.followupDay7 },
    ];
    for (const step of steps) {
      if (!step.body) continue;
      const start = new Date(base);
      start.setDate(start.getDate() + step.day);
      start.setHours(9, 0, 0, 0);
      const end = new Date(start.getTime() + 15 * 60 * 1000);
      lines.push("BEGIN:VEVENT");
      lines.push(`UID:salvo-${r.id}-d${step.day}@salvo.local`);
      lines.push(`DTSTAMP:${icsDate(new Date())}`);
      lines.push(`DTSTART:${icsDate(start)}`);
      lines.push(`DTEND:${icsDate(end)}`);
      lines.push(`SUMMARY:${icsEscape(`${step.label}: ${r.companyName} (${slotLabel})`)}`);
      lines.push(
        `DESCRIPTION:${icsEscape(`${r.domain} · ${r.icpScore}/100\n${stripSignalMarkers(step.body)}`)}`,
      );
      lines.push("END:VEVENT");
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

const AUX_BACKUP_KEYS = [
  "salvo_notes_v1",
  "salvo_activity_v1",
  "salvo_contacts_v1",
  "salvo_site_snapshots_v1",
  "salvo_site_changes_v1",
  "salvo_followup_log_v1",
  "salvo_quality_log_v1",
  "salvo_threads_v1",
  "salvo_reminders_v1",
  "salvo_retention_days_v1",
];

export function buildWorkspaceBackup(): string {
  const aux: Record<string, string> = {};
  try {
    for (const key of AUX_BACKUP_KEYS) {
      const v = window.localStorage.getItem(key);
      if (v !== null) aux[key] = v;
    }
  } catch {
    // ignore
  }
  return JSON.stringify(
    {
      version: 2,
      exportedAt: new Date().toISOString(),
      workspace: loadWorkspace(),
      memory: loadAngleMemory(),
      offers: loadOffers(),
      suppressed: loadSuppressed(),
      aux,
    },
    null,
    2,
  );
}

export function restoreWorkspaceBackup(json: string): { ok: boolean; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "Backup file is not valid JSON." };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Backup file is empty or malformed." };
  }
  const rec = parsed as { workspace?: unknown; memory?: unknown };
  const ws = rec.workspace as { savedBatches?: unknown } | undefined;
  if (!ws || !Array.isArray(ws.savedBatches)) {
    return { ok: false, error: "Backup is missing savedBatches." };
  }
  try {
    window.localStorage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(rec.workspace));
    if (rec.memory && typeof rec.memory === "object") {
      window.localStorage.setItem(ANGLE_MEMORY_STORAGE_KEY, JSON.stringify(rec.memory));
    }
    const extras = rec as { offers?: unknown; suppressed?: unknown };
    if (Array.isArray(extras.offers)) {
      window.localStorage.setItem("salvo_offer_library_v1", JSON.stringify(extras.offers));
    }
    if (Array.isArray(extras.suppressed)) {
      window.localStorage.setItem("salvo_suppression_v1", JSON.stringify(extras.suppressed));
    }
    const aux = (rec as { aux?: unknown }).aux;
    if (aux && typeof aux === "object") {
      for (const [key, value] of Object.entries(aux as Record<string, unknown>)) {
        if (AUX_BACKUP_KEYS.includes(key) && typeof value === "string") {
          window.localStorage.setItem(key, value);
        }
      }
    }
    window.localStorage.setItem("salvo_storage_reset_v2", "1");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not write to localStorage." };
  }
}
