#!/usr/bin/env python3
"""Validate the shape and safety properties of a catalog-only JSON snapshot."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

REQUIRED_LISTS = [
    "tables", "columns", "constraints", "indexes", "sequences", "enum_types",
    "table_grants", "column_grants", "default_privileges", "policies",
    "functions", "triggers", "views", "storage_buckets", "extensions",
    "publications", "live_migration_history",
]
SECRET_PATTERNS = {
    "private key": r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
    "JWT": r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.",
    "database URL with credentials": r"postgres(?:ql)?://[^\s\"]+",
}


def unique(rows: list[dict], fields: tuple[str, ...], label: str) -> None:
    values = [tuple(row.get(field) for field in fields) for row in rows]
    if len(values) != len(set(values)):
        raise ValueError(f"Duplicate {label} identities")


def main(path: Path) -> None:
    raw = path.read_text(encoding="utf-8")
    data = json.loads(raw)
    if data.get("format") != "mijedu-live-catalog-v1":
        raise ValueError("Unexpected catalog format")
    if not data.get("server_version") or not data.get("generated_at"):
        raise ValueError("Missing server version or generation time")
    for key in REQUIRED_LISTS:
        if not isinstance(data.get(key), list):
            raise ValueError(f"Missing or invalid collection: {key}")
    forbidden = {"application_rows", "auth_users", "storage_objects", "table_data", "credentials"}
    if forbidden.intersection(data):
        raise ValueError("Snapshot contains a forbidden data collection")
    for label, pattern in SECRET_PATTERNS.items():
        if re.search(pattern, raw):
            raise ValueError(f"Potential {label} detected")

    unique(data["tables"], ("schema", "name"), "table")
    unique(data["columns"], ("schema", "table", "name"), "column")
    unique(data["constraints"], ("schema", "table", "name"), "constraint")
    unique(data["indexes"], ("schema", "table", "name"), "index")
    unique(data["policies"], ("schema", "table", "name"), "policy")
    unique(data["functions"], ("schema", "name", "identity_arguments"), "function")
    unique(data["triggers"], ("schema", "table", "name"), "trigger")

    column_tables = {(c["schema"], c["table"]) for c in data["columns"]}
    missing = {(t["schema"], t["name"]) for t in data["tables"]} - column_tables
    if missing:
        raise ValueError(f"Tables without column definitions: {sorted(missing)}")

    print(f"Valid catalog snapshot: {path}")
    print(f"PostgreSQL {data['server_version']}; generated {data['generated_at']}")
    for key in REQUIRED_LISTS:
        print(f"{key}: {len(data[key])}")
    print("Safety checks: no application-row collections, JWTs, private keys, or credentialed database URLs detected.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(f"Usage: {sys.argv[0]} snapshot.json")
    try:
        main(Path(sys.argv[1]))
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Snapshot validation failed: {exc}") from exc
