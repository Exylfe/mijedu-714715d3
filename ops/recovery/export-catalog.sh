#!/usr/bin/env bash
# Export only catalog definitions. No application rows or storage object contents.
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL in your shell; do not store it in the repository.}"
for tool in psql python3 sha256sum; do
  command -v "$tool" >/dev/null || { printf 'Missing required tool: %s\n' "$tool" >&2; exit 1; }
done

OUT="${1:-$ROOT/snapshots/live-catalog-$(date -u +%F).json}"
mkdir -p "$(dirname "$OUT")"
TMP="$(mktemp "$(dirname "$OUT")/.catalog.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -At -f "$ROOT/catalog-query.sql" >"$TMP"
python3 "$ROOT/verify_snapshot.py" "$TMP"
mv "$TMP" "$OUT"
trap - EXIT
sha256sum "$OUT"
printf 'Catalog snapshot written to %s\n' "$OUT"
