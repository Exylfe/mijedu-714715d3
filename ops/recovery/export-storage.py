#!/usr/bin/env python3
"""Owner-run Supabase Storage export to an approved encrypted local volume.

This script is never safe to point at the repository. It requires a service-role
key through the environment and does not print it. It does not upload anything.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path, PurePosixPath

PAGE_SIZE = 1000
ROOT = Path(__file__).resolve().parents[2]


def require(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"Missing environment variable: {name}")
    return value


def request(url: str, key: str, *, body: dict | None = None) -> tuple[bytes, dict]:
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            return response.read(), dict(response.headers)
    except urllib.error.HTTPError as exc:
        # Do not include response bodies or headers: they can contain sensitive data.
        raise RuntimeError(f"Storage API returned HTTP {exc.code}") from exc


def safe_relative(bucket: str, object_name: str) -> Path:
    parts = PurePosixPath(object_name).parts
    if not parts or any(part in ("", ".", "..") for part in parts) or PurePosixPath(object_name).is_absolute():
        raise RuntimeError("Unsafe object path encountered; export stopped")
    if any("\\" in part for part in parts):
        raise RuntimeError("Ambiguous object path encountered; export stopped")
    return Path(bucket, *parts)


def list_page(base: str, key: str, bucket: str, prefix: str, offset: int) -> list[dict]:
    raw, _ = request(
        f"{base}/storage/v1/object/list/{urllib.parse.quote(bucket, safe='')}",
        key,
        body={
            "prefix": prefix,
            "limit": PAGE_SIZE,
            "offset": offset,
            "sortBy": {"column": "name", "order": "asc"},
        },
    )
    result = json.loads(raw)
    if not isinstance(result, list):
        raise RuntimeError("Unexpected Storage list response")
    return result


def export_bucket(base: str, key: str, bucket: str, destination: Path) -> list[dict]:
    records: list[dict] = []

    def walk(prefix: str) -> None:
        offset = 0
        while True:
            entries = list_page(base, key, bucket, prefix, offset)
            for entry in entries:
                name = entry.get("name")
                if not isinstance(name, str) or not name:
                    raise RuntimeError("Invalid Storage object name")
                object_name = f"{prefix}{name}"
                if entry.get("id") is None:
                    walk(f"{object_name}/")
                    continue
                relative = safe_relative(bucket, object_name)
                target = destination.joinpath(relative)
                target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                quoted_bucket = urllib.parse.quote(bucket, safe="")
                quoted_name = urllib.parse.quote(object_name, safe="/")
                content, _ = request(
                    f"{base}/storage/v1/object/authenticated/{quoted_bucket}/{quoted_name}", key
                )
                digest = hashlib.sha256(content).hexdigest()
                with target.open("wb") as output:
                    output.write(content)
                target.chmod(0o600)
                metadata = entry.get("metadata") if isinstance(entry.get("metadata"), dict) else {}
                records.append({
                    "bucket": bucket,
                    "path": object_name,
                    "bytes": len(content),
                    "sha256": digest,
                    "content_type": metadata.get("mimetype") or "application/octet-stream",
                    "cache_control": metadata.get("cacheControl"),
                })
            if len(entries) < PAGE_SIZE:
                return
            offset += PAGE_SIZE

    walk("")
    return records


def main() -> None:
    if os.environ.get("MIJEDU_STORAGE_BACKUP_ACK") != "I_UNDERSTAND_THIS_CONTAINS_PERSONAL_DATA":
        raise RuntimeError("Set MIJEDU_STORAGE_BACKUP_ACK after reading the recovery README")
    if os.environ.get("MIJEDU_ENCRYPTED_VOLUME_CONFIRMED") != "YES":
        raise RuntimeError("Confirm the destination is an encrypted volume with MIJEDU_ENCRYPTED_VOLUME_CONFIRMED=YES")
    base = require("SUPABASE_URL").rstrip("/")
    key = require("SUPABASE_SERVICE_ROLE_KEY")
    destination_root = Path(require("MIJEDU_BACKUP_DIR")).resolve()
    if destination_root == ROOT or ROOT in destination_root.parents:
        raise RuntimeError("Storage export destination must be outside the repository")
    destination_root.mkdir(parents=True, exist_ok=True, mode=0o700)
    destination = destination_root / f"storage-{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}"
    destination.mkdir(mode=0o700)

    raw, _ = request(f"{base}/storage/v1/bucket", key)
    buckets = json.loads(raw)
    if not isinstance(buckets, list):
        raise RuntimeError("Unexpected bucket list response")
    manifest: list[dict] = []
    for bucket_row in buckets:
        bucket = bucket_row.get("id") or bucket_row.get("name")
        if not isinstance(bucket, str) or not bucket:
            raise RuntimeError("Invalid bucket response")
        records = export_bucket(base, key, bucket, destination)
        manifest.extend(records)
        print(f"Exported {len(records)} objects from bucket {bucket}")

    manifest_path = destination / "manifest.json"
    manifest_path.write_text(json.dumps({
        "format": "mijedu-storage-export-v1",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "objects": manifest,
    }, indent=2) + "\n")
    manifest_path.chmod(0o600)
    print(f"Exported {len(manifest)} objects to the approved encrypted volume: {destination}")
    print("No files were uploaded or changed. Keep the manifest and exported files outside GitHub.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, json.JSONDecodeError) as exc:
        print(f"Storage export failed: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
