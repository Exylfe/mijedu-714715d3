# MIJEDU recovery package

Captured on 2026-12-21 from the connected live Supabase catalog using a read-only query. This package contains definitions and recovery tooling only. It contains no application records, authentication users, storage object contents, credentials, service-role keys, JWTs, or raw data dumps.

## Status and limits

- **Catalog/schema metadata captured and validated:** PostgreSQL 17.6; 66 public tables, 636 columns, 225 constraints, 169 indexes, 94 public functions, 47 triggers, 215 public/storage-object policies, six public views, eight storage bucket configurations, extensions, grants, column grants, default privileges, publications, sequences, and migration history.
- **No full `pg_dump` was run:** this environment has no database password or connection string. The JSON catalog is not a substitute for a restorable SQL schema dump or a data backup.
- **No personal-data or Storage file export was run:** no approved encrypted destination or owner-supplied export credential is configured here.
- **Offline tooling checks passed:** shell/Python syntax, a mocked schema export, a mocked encrypted data-export round-trip, storage-manifest checksum verification, and no-credential safety guards. Live Storage APIs were not called.
- **No restore test was run:** no disposable local/test database is available. Never test these instructions against production.
- **Supabase backup/PITR status is not confirmed.** Do not rely on platform backups or point-in-time recovery until the owner verifies them in Supabase.
- The repository and live migration history each contain 56 entries, but their version lists are not identical. The snapshot records both lists and their differences. Do not assume repository migrations alone reproduce the live database.

## Repository contents

- `catalog-query.sql`: read-only live catalog query; selects no application rows, `auth.users` rows, or `storage.objects` rows.
- `snapshots/live-catalog-2026-12-21.json`: exact catalog definitions, function bodies, policies, ACLs, grants, views/options, triggers, buckets, extensions, and live migration history.
- `snapshots/migration-history-2026-12-21.json`: repository migration filenames and hashes, live migration versions/names, and version differences. It contains no migration SQL bodies.
- `verify_snapshot.py`: JSON structure, identity, and credential-pattern checks.
- `export-catalog.sh`: repeatable catalog-only export through `psql`.
- `export-pgdump.sh`: owner-run schema-only SQL export or streamed, encrypted full database dump.
- `verify-pgdump.sh`: decrypts to a secure temporary file and validates the custom dump with `pg_restore --list`; does not restore.
- `export-storage.py`: owner-run download of every Storage bucket/object to an approved encrypted volume, with per-file SHA-256 and size manifest.
- `verify-storage.py`: verifies exported object hashes and sizes without uploading anything.
- `restore-storage.py`: guarded, no-overwrite restore to a separately confirmed disposable Supabase project.
- `verify-package.sh`: offline validation of repository materials and checksums.
- `gitignore-snippet.txt`: required exclusions. The platform prevented automatic editing of the root `.gitignore`; the owner must add these rules before placing exports near the repository.
- `manifest.json` and `SHA256SUMS`: package status and file integrity.

The scripts refuse to place database or Storage exports inside this repository. Keep that protection even if the repository is private.

## Prerequisites and compatibility

Use a trusted owner workstation with Bash, Python 3, PostgreSQL client tools, OpenSSL, and a direct database connection. The capture host had `psql`, `pg_dump`, and `pg_restore` 18.7 and OpenSSL 3.5.9; the server is PostgreSQL 17.6. A newer `pg_dump` can read an older supported server, but use the same or newer `pg_restore` as the `pg_dump` that created a custom dump. Test the exact versions before relying on them.

Use a Supabase-compatible PostgreSQL target for schema/restore testing. The live catalog includes `vector 0.8.0`, `pgcrypto 1.3`, `uuid-ossp 1.1`, `pg_stat_statements 1.11`, `supabase_vault 0.3.1`, and `plpgsql 1.0`. Supabase-managed roles, extensions, schemas, and privileges must exist or be recreated deliberately; a generic PostgreSQL container is not automatically equivalent.

Set `SUPABASE_DB_URL` in the shell, preferably without an embedded password. Supply the password through a mode-600 `.pgpass` file or an interactive secret mechanism. Never save the URL, password, service-role key, or passphrase in this repository, shell history, tickets, or chat.

## Verify this repository package

From the repository root:

```bash
bash ops/recovery/verify-package.sh
```

This parses and checks the JSON, compiles Python scripts to a temporary cache, checks shell syntax, and verifies `SHA256SUMS`. It does not connect to Supabase or perform a restore. Automated secret-pattern checks reduce risk but do not replace owner review before publishing any new snapshot.

## Refresh the catalog-only snapshot

```bash
export SUPABASE_DB_URL='the-owner-supplied-direct-connection-without-a-password'
bash ops/recovery/export-catalog.sh /secure/encrypted-location/live-catalog.json
python3 ops/recovery/verify_snapshot.py /secure/encrypted-location/live-catalog.json
sha256sum /secure/encrypted-location/live-catalog.json
```

Only copy a regenerated catalog into `snapshots/` after reviewing it for secrets and updating its checksum. The query is definition-only; it does not export student or business records.

## Owner-run restorable database exports

Provision an encrypted, access-controlled destination outside GitHub, such as an encrypted external volume. Keep an offline second copy and the passphrase separately. Restrict access to the minimum authorized operators, document retention/deletion, and never use a public link.

```bash
export SUPABASE_DB_URL='the-owner-supplied-direct-connection-without-a-password'
export MIJEDU_BACKUP_DIR='/secure/encrypted-location/mijedu'
bash ops/recovery/export-pgdump.sh schema
```

The schema command produces a plain SQL `pg_dump`, including definitions and ACLs, in the external backup directory. It was not run during package preparation.

For the full database, create a strong passphrase file outside the repository and protect it with mode 600. Then run:

```bash
export MIJEDU_BACKUP_PASSPHRASE_FILE='/secure/separate-location/mijedu-passphrase'
bash ops/recovery/export-pgdump.sh data
bash ops/recovery/verify-pgdump.sh "$MIJEDU_BACKUP_DIR/mijedu-data-YYYYMMDDTHHMMSSZ.dump.enc"
```

Replace the example archive name with the actual output. The data command streams a custom-format full database dump directly through OpenSSL AES-256-CBC with PBKDF2, a random salt, and 600,000 iterations. It does not leave an unencrypted database dump in the repository. Treat the encrypted output as highly sensitive: it includes student personal data, contact details, messages, authentication data, and Storage metadata.

**A database dump does not include the binary contents of Supabase Storage objects.** Complete the separate Storage export below.

## Owner-run private-file export

Run only after the owner approves the destination and confirms it is encrypted. Supply the service-role key locally through the environment; it is not stored in this project environment and must never be committed or pasted into chat.

```bash
export SUPABASE_URL='the-source-supabase-url'
export SUPABASE_SERVICE_ROLE_KEY='the-owner-supplied-key'
export MIJEDU_BACKUP_DIR='/secure/encrypted-location/mijedu'
export MIJEDU_STORAGE_BACKUP_ACK='I_UNDERSTAND_THIS_CONTAINS_PERSONAL_DATA'
export MIJEDU_ENCRYPTED_VOLUME_CONFIRMED='YES'
python3 ops/recovery/export-storage.py
python3 ops/recovery/verify-storage.py /secure/encrypted-location/mijedu/storage-TIMESTAMP/manifest.json
unset SUPABASE_SERVICE_ROLE_KEY
```

The exporter downloads without modifying buckets or objects, writes only to the external encrypted volume, and records each bucket/path, size, content type, and SHA-256 in its external manifest. The manifest and paths can themselves be sensitive and must stay outside GitHub. Public buckets (`avatars`, `banners`, `post-media`) and private buckets (`business-contracts`, `campaign-materials`, `course-documents`, `student-ids`, `support-attachments`) are all treated as sensitive backup material.

## Restore validation on a disposable target only

Create a new, empty Supabase-compatible test project/database with the required managed roles and extensions. Do not restore over an existing MIJEDU environment. Record client/server versions and compare the schema to the catalog afterward.

For a schema-only SQL export:

```bash
psql "$DISPOSABLE_DB_URL" -X -v ON_ERROR_STOP=1 -f /secure/encrypted-location/mijedu-schema-TIMESTAMP.sql
```

For an encrypted full database dump, decrypt only inside the secure external directory, validate, then restore to the empty disposable database:

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -pass "file:$MIJEDU_BACKUP_PASSPHRASE_FILE" \
  -in "$MIJEDU_BACKUP_DIR/mijedu-data-TIMESTAMP.dump.enc" \
  -out "$MIJEDU_BACKUP_DIR/disposable-restore.dump"
pg_restore --list "$MIJEDU_BACKUP_DIR/disposable-restore.dump" >/dev/null
pg_restore --exit-on-error --single-transaction \
  --dbname "$DISPOSABLE_DB_URL" "$MIJEDU_BACKUP_DIR/disposable-restore.dump"
rm -f "$MIJEDU_BACKUP_DIR/disposable-restore.dump"
```

For Storage, first verify the external manifest. Create empty buckets in the disposable project with the IDs, public/private settings, size limits, and MIME restrictions recorded in the catalog. Recreate applicable Storage policies separately and review them before testing. Then use the guarded no-overwrite restore:

```bash
export DISPOSABLE_SUPABASE_URL='the-new-test-project-url'
export DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY='the-new-test-project-key'
export MIJEDU_RESTORE_TARGET_CONFIRMED='DISPOSABLE_TEST_PROJECT'
python3 ops/recovery/restore-storage.py /secure/encrypted-location/mijedu/storage-TIMESTAMP/manifest.json
unset DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY
```

The restore script refuses the source URL when both URLs are set and uses `x-upsert: false`. That guard is not a reason to target production: use only a new disposable project. Compare bucket/object counts and hashes, test private-object authorization, and document any extension, role, policy, or version differences.

None of these restore steps was executed during package preparation, so restoration is **not verified**.

## Production recovery and rollback

A catalog JSON snapshot cannot roll back data or object files. A schema-only SQL dump cannot recover rows. Production recovery requires a verified full database backup plus Storage files, or a confirmed Supabase backup/PITR procedure. Before any security remediation, the owner should complete and verify the exports above, record checksums and locations offline, confirm Supabase backup/PITR capabilities separately, and perform a disposable restore test.

Any production restore requires a separate explicit approval, an incident/recovery plan, and Supabase-supported procedures. Never use `--clean`, never overwrite the source buckets, and never treat the repository migration history as a current backup.
