#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Salvo Autonomous Nexus Loop (Ralph-style fresh-context builder + red-team QA)
# Runs Claude Code routed 100% through Fireworks Nexus until TASKS.md reaches
# ALL_TASKS_VERIFIED_AND_DONE, with git-commit milestones & stall circuit breaker.
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

MAX_ITERS="${MAX_ITERS:-32}"
MAX_STALLS="${MAX_STALLS:-4}"
COOLDOWN_SEC="${COOLDOWN_SEC:-8}"
LOG_DIR="$ROOT_DIR/.autonomous-logs"
SUMMARY_LOG="$LOG_DIR/summary.log"

mkdir -p "$LOG_DIR"

log() {
  local msg="[$(date '+%Y-%m-%d %H:%M:%S')] $*"
  echo "$msg"
  echo "$msg" >> "$SUMMARY_LOG"
}

count_unchecked() {
  local count
  count=$(grep -cE '^- \[ \]' "$ROOT_DIR/TASKS.md" 2>/dev/null || true)
  echo "${count:-0}"
}

is_all_done() {
  local unchecked
  unchecked=$(count_unchecked)
  if [[ "$unchecked" -eq 0 ]] && grep -q '^STATUS: ALL_TASKS_VERIFIED_AND_DONE$' "$ROOT_DIR/TASKS.md"; then
    return 0
  fi
  return 1
}

# Pre-flight checks
if ! command -v claude >/dev/null 2>&1; then
  echo "ERROR: 'claude' CLI not found in PATH." >&2
  exit 1
fi

if ! command -v nexus >/dev/null 2>&1; then
  echo "ERROR: 'nexus' CLI not found in PATH." >&2
  exit 1
fi

if [[ ! -f "$ROOT_DIR/.env.local" ]]; then
  echo "ERROR: .env.local not found. Add FIREWORKS_API_KEY and FIREWORKS_MODEL=nexus first." >&2
  exit 1
fi

if [[ ! -f "$ROOT_DIR/TASKS.md" ]]; then
  echo "ERROR: TASKS.md not found in $ROOT_DIR." >&2
  exit 1
fi

# Lock Nexus strictly to Fireworks providers so auto-router never throws 400 on missing Anthropic/OpenAI keys
log "Configuring Fireworks Nexus (providers=fireworks) + Claude harness..."
nexus auto --providers fireworks
nexus claude

START_EPOCH=$(date +%s)
START_HEAD=$(git rev-parse --short HEAD)
STALL_COUNT=0

log "======================================================================"
log "Starting Salvo Autonomous Nexus Loop"
log "Repo: $ROOT_DIR | Start HEAD: $START_HEAD | Unchecked tasks: $(count_unchecked)"
log "Safety limits: MAX_ITERS=$MAX_ITERS | MAX_STALLS=$MAX_STALLS"
log "======================================================================"

PROMPT_TEMPLATE='You are running inside an autonomous Fireworks Nexus build-and-QA loop for **Salvo** (Startup Track — market-ready standard, NOT a hackathon toy).

Mandatory reading before editing anything:
1. `AGENTS.md`
2. `docs/product-spec.md`
3. `docs/taste-and-design.md`
4. `docs/architecture.md`
5. `TASKS.md`
6. `QA_FINDINGS.md` (if it exists)

Rules for this iteration:
1. Find the FIRST unchecked `- [ ]` task in `TASKS.md`. Work ONLY on that task thoroughly (do NOT skim or rush through multiple big tasks half-baked; if a task is huge, make real tested progress, commit it, and either finish & check `[x]` OR leave it `[ ]` with concrete progress notes so the next fresh iteration finishes it cleanly).
2. Hold an extremely high bar: every screen (`/`, `/login`, `/app` Dashboard, Researcher, Weekly Plan, Demo Profile) must look and feel like a launchable Linear/Resend-grade product that a solo founder understands in <5 seconds.
3. Verify EVERY change with real evidence:
   - `pnpm typecheck && pnpm build`
   - `pnpm test`
   - Anti-slop gate: `grep -rnE "purple|indigo|violet|backdrop-blur|trusted by|reply rate|🤖|🔥|⚡|🚀|✅|❌" src/ || echo "Taste gate PASS"`
   - Real headless Chromium checks (`1440×900`, `1280×800`, `375×812`) and live Fireworks API tests wherever required by the task.
   - IMPORTANT: if you start a local Next.js server for testing during this iteration, use an isolated port (e.g. `3099`) and ALWAYS kill it cleanly before exiting this iteration!
4. Never commit `.env.local`, `.autonomous-logs/`, or `.qa-screenshots/`.
5. When the task is genuinely verified against every acceptance criterion, mark it `- [x]` in `TASKS.md` with a concise 1-line evidence note, and commit cleanly on `main`.
6. Only when EVERY SINGLE task T01–T12 in `TASKS.md` is `[x]` AND zero High/Medium issues remain in `QA_FINDINGS.md`, update the bottom line of `TASKS.md` to `STATUS: ALL_TASKS_VERIFIED_AND_DONE` and commit.

Start now.'

for ((ITER = 1; ITER <= MAX_ITERS; ITER++)); do
  if is_all_done; then
    log "ALL TASKS VERIFIED AND DONE! Exiting loop cleanly."
    break
  fi

  ITER_PADDED=$(printf "%02d" "$ITER")
  ITER_LOG="$LOG_DIR/iter-${ITER_PADDED}.log"
  HEAD_BEFORE=$(git rev-parse HEAD)
  UNCHECKED_BEFORE=$(count_unchecked)
  WT_BEFORE=$(git status --porcelain | shasum | awk '{print $1}')

  NEXT_TASK=$(grep -m 1 -E '^- \[ \]' "$ROOT_DIR/TASKS.md" || echo "Final verification")
  log "--- Iteration $ITER/$MAX_ITERS | Remaining: $UNCHECKED_BEFORE | Next: $NEXT_TASK ---"

  set +e
  claude -p --dangerously-skip-permissions "$PROMPT_TEMPLATE" 2>&1 | tee "$ITER_LOG"
  CLAUDE_EXIT=${PIPESTATUS[0]}
  set -e

  HEAD_AFTER=$(git rev-parse HEAD)
  UNCHECKED_AFTER=$(count_unchecked)
  WT_AFTER=$(git status --porcelain | shasum | awk '{print $1}')

  if [[ "$CLAUDE_EXIT" -ne 0 ]]; then
    STALL_COUNT=$((STALL_COUNT + 1))
    log "WARN: Iteration $ITER exited with status $CLAUDE_EXIT (stall $STALL_COUNT/$MAX_STALLS). See $ITER_LOG"
  elif [[ "$HEAD_BEFORE" == "$HEAD_AFTER" && "$UNCHECKED_BEFORE" == "$UNCHECKED_AFTER" && "$WT_BEFORE" == "$WT_AFTER" ]]; then
    STALL_COUNT=$((STALL_COUNT + 1))
    log "WARN: Iteration $ITER made zero git/task progress (stall $STALL_COUNT/$MAX_STALLS). See $ITER_LOG"
  else
    STALL_COUNT=0
    log "OK: Iteration $ITER progressed | HEAD: $(git rev-parse --short HEAD) | Remaining unchecked: $UNCHECKED_AFTER"
  fi

  if is_all_done; then
    log "VICTORY: All tasks in TASKS.md are [x] and STATUS is ALL_TASKS_VERIFIED_AND_DONE!"
    break
  fi

  if [[ "$STALL_COUNT" -ge "$MAX_STALLS" ]]; then
    log "CIRCUIT BREAKER TRIGGERED: $MAX_STALLS consecutive stalled/failed iterations. Stopping safely."
    log "Inspect latest log: $ITER_LOG"
    exit 2
  fi

  log "Cooling down ${COOLDOWN_SEC}s before next fresh Nexus iteration..."
  sleep "$COOLDOWN_SEC"
done

END_EPOCH=$(date +%s)
DURATION_MIN=$(( (END_EPOCH - START_EPOCH) / 60 ))
END_HEAD=$(git rev-parse --short HEAD)

log "======================================================================"
log "Autonomous loop finished in ~${DURATION_MIN} min"
log "Commits: $START_HEAD -> $END_HEAD | Remaining unchecked: $(count_unchecked)"
git log --oneline "${START_HEAD}..HEAD" | tee -a "$SUMMARY_LOG" || true
log "======================================================================"
