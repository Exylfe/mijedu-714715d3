#!/usr/bin/env python3
"""Verify SHA-256 and size for every file in an external storage export."""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path, PurePosixPath


def main(manifest_path: Path) -> None:
    root = manifest_path.resolve().parent
    manifest = json.loads(manifest_path.read_text())
    if manifest.get("format") != "mijedu-storage-export-v1":
        raise ValueError("Unexpected storage manifest format")
    objects = manifest.get("objects")
    if not isinstance(objects, list):
        raise ValueError("Missing objects list")
    for row in objects:
        parts = PurePosixPath(row["path"]).parts
        if any(part in ("", ".", "..") for part in parts):
            raise ValueError("Unsafe path in manifest")
        path = root.joinpath(row["bucket"], *parts)
        if root not in path.resolve().parents or not path.is_file():
            raise ValueError("Missing or unsafe exported file")
        content = path.read_bytes()
        if len(content) != row["bytes"] or hashlib.sha256(content).hexdigest() != row["sha256"]:
            raise ValueError(f"Checksum mismatch for bucket {row['bucket']}")
    print(f"Verified {len(objects)} exported storage objects; no upload or restore occurred.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(f"Usage: {sys.argv[0]} /secure/export/manifest.json")
    try:
        main(Path(sys.argv[1]))
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Storage verification failed: {exc}") from exc
