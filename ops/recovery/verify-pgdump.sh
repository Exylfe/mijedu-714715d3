#!/usr/bin/env bash
# Validate an encrypted custom-format dump without restoring it.
set -euo pipefail
umask 077

ARCHIVE="${1:-}"
: "${MIJEDU_BACKUP_DIR:?Set to the encrypted backup directory outside the repository.}"
: "${MIJEDU_BACKUP_PASSPHRASE_FILE:?Set to the mode-600 passphrase file outside the repository.}"
[[ -f "$ARCHIVE" ]] || { printf 'Usage: %s path/to/mijedu-data-....dump.enc\n' "$0" >&2; exit 2; }
for tool in openssl pg_restore sha256sum; do
  command -v "$tool" >/dev/null || { printf 'Missing required tool: %s\n' "$tool" >&2; exit 1; }
done

TMP="$(mktemp "$MIJEDU_BACKUP_DIR/.verify-dump.XXXXXX")"
trap 'rm -f "$TMP"' EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -pass "file:$MIJEDU_BACKUP_PASSPHRASE_FILE" -in "$ARCHIVE" -out "$TMP"
pg_restore --list "$TMP" >/dev/null
sha256sum "$ARCHIVE"
printf 'Encrypted archive decrypted successfully and pg_restore validated its table of contents. No restore occurred.\n'
