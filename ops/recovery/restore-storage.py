#!/usr/bin/env python3
"""Restore a verified storage export to a NEW disposable Supabase project only."""
from __future__ import annotations

import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path, PurePosixPath


def main(manifest_path: Path) -> None:
    if os.environ.get("MIJEDU_RESTORE_TARGET_CONFIRMED") != "DISPOSABLE_TEST_PROJECT":
        raise RuntimeError("Set MIJEDU_RESTORE_TARGET_CONFIRMED=DISPOSABLE_TEST_PROJECT after checking the target")
    base = os.environ.get("DISPOSABLE_SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY", "")
    if not base or not key:
        raise RuntimeError("Set DISPOSABLE_SUPABASE_URL and DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY")
    if os.environ.get("SUPABASE_URL", "").rstrip("/") == base:
        raise RuntimeError("Refusing to restore to the source SUPABASE_URL")

    root = manifest_path.resolve().parent
    manifest = json.loads(manifest_path.read_text())
    if manifest.get("format") != "mijedu-storage-export-v1" or not isinstance(manifest.get("objects"), list):
        raise RuntimeError("Unexpected storage manifest")

    verified = []
    for row in manifest["objects"]:
        parts = PurePosixPath(row["path"]).parts
        if any(part in ("", ".", "..") for part in parts):
            raise RuntimeError("Unsafe path in manifest")
        path = root.joinpath(row["bucket"], *parts)
        if root not in path.resolve().parents or not path.is_file():
            raise RuntimeError("Missing or unsafe exported file")
        content = path.read_bytes()
        if len(content) != row["bytes"] or hashlib.sha256(content).hexdigest() != row["sha256"]:
            raise RuntimeError("Checksum mismatch; restore stopped before any upload")
        verified.append((row, path))

    for row, path in verified:
        content = path.read_bytes()
        bucket = urllib.parse.quote(row["bucket"], safe="")
        object_name = urllib.parse.quote(row["path"], safe="/")
        headers = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": row.get("content_type") or "application/octet-stream",
            "x-upsert": "false",
        }
        if row.get("cache_control"):
            headers["cache-control"] = str(row["cache_control"])
        req = urllib.request.Request(
            f"{base}/storage/v1/object/{bucket}/{object_name}", data=content, headers=headers, method="POST"
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as response:
                response.read()
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f"Disposable restore returned HTTP {exc.code}; no overwrite was requested") from exc
    print(f"Restored {len(verified)} objects to the confirmed disposable project. Verify bucket policies separately.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(f"Usage: {sys.argv[0]} /secure/export/manifest.json")
    try:
        main(Path(sys.argv[1]))
    except (OSError, RuntimeError, ValueError, KeyError, json.JSONDecodeError) as exc:
        print(f"Disposable storage restore failed: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
