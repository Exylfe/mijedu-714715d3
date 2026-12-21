#!/usr/bin/env bash
# Validate repository-only recovery materials. No database connection or restore.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$ROOT/../.." && pwd)"

python3 "$ROOT/verify_snapshot.py" "$ROOT/snapshots/live-catalog-2026-12-21.json"
python3 - "$ROOT/snapshots/migration-history-2026-12-21.json" <<'PY'
import json,sys
with open(sys.argv[1]) as f:
    data=json.load(f)
assert data['format']=='mijedu-migration-history-v1'
assert len(data['repository_migrations'])==56
assert len(data['live_migrations'])==56
print('Migration history JSON validated: 56 repository and 56 live entries.')
PY
PYTHONPYCACHEPREFIX="${TMPDIR:-/tmp}/mijedu-recovery-pycache" python3 -m py_compile \
  "$ROOT/verify_snapshot.py" "$ROOT/export-storage.py" "$ROOT/verify-storage.py" "$ROOT/restore-storage.py"
bash -n "$ROOT/export-catalog.sh" "$ROOT/export-pgdump.sh" "$ROOT/verify-pgdump.sh" "$ROOT/verify-package.sh"
(
  cd "$PROJECT_ROOT"
  sha256sum -c "$ROOT/SHA256SUMS"
)
printf 'Recovery package validation passed. No database writes, uploads, or restore occurred.\n'
