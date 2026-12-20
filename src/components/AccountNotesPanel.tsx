"use client";

import { useState } from "react";
import { Clock, StickyNote, Trash2 } from "lucide-react";
import {
  addNote,
  deleteNote,
  loadActivity,
  loadNotes,
  type ActivityEntry,
  type AccountNote,
} from "@/lib/activity";

interface AccountNotesPanelProps {
  domain: string;
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function AccountNotesPanel({ domain }: AccountNotesPanelProps) {
  const [notes, setNotes] = useState<AccountNote[]>(() => loadNotes(domain));
  const [draft, setDraft] = useState("");
  const [activity, setActivity] = useState<ActivityEntry[]>(() => loadActivity(domain));

  const refresh = () => {
    setNotes(loadNotes(domain));
    setActivity(loadActivity(domain));
  };

  const submit = () => {
    if (draft.trim().length < 2) return;
    setNotes(addNote(domain, draft));
    setDraft("");
    setActivity(loadActivity(domain));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border border-border bg-canvas p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <StickyNote className="h-3.5 w-3.5" />
          Notes (local)
        </div>
        <div className="flex items-start gap-2">
          <textarea
            aria-label="Add a note"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="e.g. Spoke with owner — asked to follow up after July."
            className="min-w-0 flex-1 resize-none rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs leading-relaxed text-ink outline-none focus:border-ink"
          />
          <button
            type="button"
            onClick={submit}
            disabled={draft.trim().length < 2}
            className="shrink-0 cursor-pointer rounded-md bg-ink px-2.5 py-1.5 text-[11px] font-bold text-canvas transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Add note
          </button>
        </div>
        {notes.length > 0 && (
          <ul className="mt-2.5 space-y-1.5">
            {notes.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="text-xs leading-relaxed text-ink">{n.text}</p>
                  <p className="mt-0.5 font-mono text-[9px] text-ink-subtle">{formatWhen(n.at)}</p>
                </div>
                <button
                  type="button"
                  aria-label="Delete note"
                  onClick={() => {
                    setNotes(deleteNote(domain, n.id));
                    refresh();
                  }}
                  className="shrink-0 cursor-pointer text-ink-subtle transition hover:text-red-700"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-border bg-canvas p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <Clock className="h-3.5 w-3.5" />
          Activity timeline (local)
        </div>
        {activity.length === 0 ? (
          <p className="text-[11px] text-ink-subtle">
            No activity recorded yet — status changes, notes, and follow-ups show up here.
          </p>
        ) : (
          <ol className="space-y-1.5 border-l border-border pl-3">
            {activity.slice(0, 12).map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute -left-[17px] top-1 h-1.5 w-1.5 rounded-full bg-ink" />
                <p className="text-[11px] leading-snug text-ink">{a.label}</p>
                <p className="font-mono text-[9px] text-ink-subtle">{formatWhen(a.at)}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
