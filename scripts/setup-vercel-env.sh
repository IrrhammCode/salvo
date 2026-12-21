#!/usr/bin/env bash
# Push Salvo's env vars to a linked Vercel project from .env.local.
#
# Usage:
#   npx vercel login            # once
#   bash scripts/setup-vercel-env.sh https://your-project.vercel.app
#
# Required values: FIREWORKS_API_KEY + FIREWORKS_MODEL (read from .env.local),
# NEXT_PUBLIC_SITE_URL (first argument), UV_THREADPOOL_SIZE=16.
# Optional: UPSTASH_*, SMTP_*, IMAP_*, HUBSPOT_ACCESS_TOKEN, SALVO_* — pushed
# automatically when present in .env.local.
set -euo pipefail

cd "$(dirname "$0")/.."

SITE_URL="${1:-}"
if [[ -z "$SITE_URL" ]]; then
  echo "Usage: bash scripts/setup-vercel-env.sh https://your-project.vercel.app" >&2
  exit 1
fi

if [[ ! -f .env.local ]]; then
  echo "Missing .env.local (copy .env.example and fill FIREWORKS_API_KEY first)." >&2
  exit 1
fi

read_env() {
  local key="$1"
  grep -E "^${key}=" .env.local | tail -1 | cut -d= -f2- | tr -d '\r' || true
}

FW_KEY="$(read_env FIREWORKS_API_KEY)"
FW_MODEL="$(read_env FIREWORKS_MODEL)"
FW_MODEL="${FW_MODEL:-nexus}"

if [[ -z "$FW_KEY" ]]; then
  echo "FIREWORKS_API_KEY is empty in .env.local" >&2
  exit 1
fi

if ! npx --yes vercel whoami >/dev/null 2>&1; then
  echo "Not logged in to Vercel. Run:  npx vercel login" >&2
  exit 1
fi

echo "Linking project (creates .vercel/project.json)…"
npx --yes vercel link --yes --project salvo >/dev/null 2>&1 || npx --yes vercel link --yes

add_var() {
  local name="$1" value="$2"
  for env in production preview; do
    if printf '%s' "$value" | npx --yes vercel env add "$name" "$env" --force >/dev/null 2>&1; then
      echo "  ✓ $name ($env)"
    else
      echo "  ! $name ($env) failed — set it manually in the Vercel dashboard"
    fi
  done
}

echo "Setting required env vars…"
add_var FIREWORKS_API_KEY "$FW_KEY"
add_var FIREWORKS_MODEL "$FW_MODEL"
add_var NEXT_PUBLIC_SITE_URL "$SITE_URL"
add_var UV_THREADPOOL_SIZE "16"

echo "Setting optional env vars from .env.local (if present)…"
for key in $(grep -oE '^(UPSTASH_[A-Z0-9_]+|SMTP_[A-Z0-9_]+|IMAP_[A-Z0-9_]+|HUBSPOT_[A-Z0-9_]+|SALVO_[A-Z0-9_]+)' .env.local 2>/dev/null | sort -u || true); do
  val="$(read_env "$key")"
  [[ -n "$val" ]] && add_var "$key" "$val"
done

echo
echo "Done. Verify with:  npx vercel env ls"
echo "Then deploy:        npx vercel --prod"
