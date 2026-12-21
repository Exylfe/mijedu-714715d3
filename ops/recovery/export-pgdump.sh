#!/usr/bin/env bash
# schema: plain schema-only pg_dump. data: full custom dump encrypted on stream.
set -euo pipefail
umask 077

MODE="${1:-}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL in your shell; do not store it in the repository.}"
: "${MIJEDU_BACKUP_DIR:?Set MIJEDU_BACKUP_DIR to an encrypted destination outside the repository.}"
[[ "$MODE" == "schema" || "$MODE" == "data" ]] || {
  printf 'Usage: %s schema|data\n' "$0" >&2
  exit 2
}
for tool in pg_dump sha256sum python3; do
  command -v "$tool" >/dev/null || { printf 'Missing required tool: %s\n' "$tool" >&2; exit 1; }
done
mkdir -p "$MIJEDU_BACKUP_DIR"

python3 - "$ROOT" "$MIJEDU_BACKUP_DIR" <<'PY'
from pathlib import Path
import sys
root = Path(sys.argv[1]).resolve()
dest = Path(sys.argv[2]).resolve()
if dest == root or root in dest.parents:
    raise SystemExit('Backup destination must be outside the repository.')
PY

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TMP="$(mktemp "$MIJEDU_BACKUP_DIR/.mijedu-$MODE.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

if [[ "$MODE" == "schema" ]]; then
  OUT="$MIJEDU_BACKUP_DIR/mijedu-schema-$STAMP.sql"
  pg_dump --schema-only --format=plain --file="$TMP" "$SUPABASE_DB_URL"
  python3 - "$TMP" <<'PY'
from pathlib import Path
import re, sys
text = Path(sys.argv[1]).read_text(errors='strict')
patterns = [r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----', r'eyJ[A-Za-z0-9_-]{10,}\.', r'postgres(?:ql)?://[^\s]+']
for pattern in patterns:
    if re.search(pattern, text):
        raise SystemExit('Potential credential material detected; do not distribute this export.')
if '-- PostgreSQL database dump' not in text:
    raise SystemExit('pg_dump header missing.')
PY
else
  command -v openssl >/dev/null || { printf 'openssl is required for encrypted data exports.\n' >&2; exit 1; }
  : "${MIJEDU_BACKUP_PASSPHRASE_FILE:?Set this to a mode-600 passphrase file outside the repository.}"
  python3 - "$ROOT" "$MIJEDU_BACKUP_PASSPHRASE_FILE" <<'PY'
from pathlib import Path
import os, sys
root = Path(sys.argv[1]).resolve()
passfile = Path(sys.argv[2]).resolve()
if passfile == root or root in passfile.parents:
    raise SystemExit('Passphrase file must be outside the repository.')
if not passfile.is_file() or (passfile.stat().st_mode & 0o077):
    raise SystemExit('Passphrase file must exist and have mode 600 or stricter.')
if passfile.stat().st_size < 16:
    raise SystemExit('Passphrase file is unexpectedly short.')
PY
  OUT="$MIJEDU_BACKUP_DIR/mijedu-data-$STAMP.dump.enc"
  pg_dump --format=custom --compress=6 "$SUPABASE_DB_URL" \
    | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt \
        -pass "file:$MIJEDU_BACKUP_PASSPHRASE_FILE" -out "$TMP"
fi

mv "$TMP" "$OUT"
trap - EXIT
chmod 600 "$OUT"
sha256sum "$OUT"
printf 'Export written to encrypted backup destination: %s\n' "$OUT"
