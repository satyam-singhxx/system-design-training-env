#!/usr/bin/env python3
"""
Validates audit/manifest.json against the read-only source/ repository:
- Every non-.git file in source/ appears exactly once in manifest.files
- No extra/phantom paths exist in manifest.files
- SHA-256 and file sizes match disk byte-for-byte
- source/ git working tree is clean (unmodified)
- Required fields are populated on every entry
- Summary totals match computed counts
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "source"
MANIFEST = ROOT / "audit" / "manifest.json"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    files = data["files"]

    # 1. Exact path coverage
    disk_paths = sorted(
        str(p.relative_to(SOURCE))
        for p in SOURCE.rglob("*")
        if p.is_file() and ".git" not in p.relative_to(SOURCE).parts
    )
    manifest_paths = [f["path"] for f in files]
    assert len(manifest_paths) == len(set(manifest_paths)), "Duplicate paths in manifest!"
    assert sorted(manifest_paths) == disk_paths, (
        f"Path mismatch! missing={set(disk_paths) - set(manifest_paths)}, "
        f"extra={set(manifest_paths) - set(disk_paths)}"
    )

    # 2. Field integrity, size, sha256
    required_keys = {
        "path",
        "type",
        "sizeBytes",
        "sha256",
        "decision",
        "reason",
        "destination",
        "conversionStatus",
    }
    for entry in files:
        missing = required_keys - set(entry.keys())
        assert not missing, f"{entry.get('path')} missing keys {missing}"
        assert entry["decision"] in {"include", "exclude"}, f"Bad decision: {entry['path']}"
        assert entry["reason"].strip(), f"Empty reason: {entry['path']}"
        if entry["decision"] == "include":
            assert entry["destination"], f"Included file missing destination: {entry['path']}"
            assert entry["conversionStatus"] != "excluded", f"Bad status: {entry['path']}"
        else:
            assert entry["destination"] is None, f"Excluded file has destination: {entry['path']}"
            assert entry["conversionStatus"] == "excluded", f"Bad status: {entry['path']}"

        p = SOURCE / entry["path"]
        assert p.stat().st_size == entry["sizeBytes"], f"Size mismatch: {entry['path']}"
        assert sha256_file(p) == entry["sha256"], f"SHA-256 mismatch: {entry['path']}"

    # 3. Summary consistency
    s = data["summary"]
    dec = Counter(f["decision"] for f in files)
    assert s["totalFiles"] == len(files)
    assert s["totalBytes"] == sum(f["sizeBytes"] for f in files)
    assert s["includedFiles"] == dec["include"]
    assert s["excludedFiles"] == dec["exclude"]
    assert s["byType"] == dict(sorted(Counter(f["type"] for f in files).items()))
    assert s["byConversionStatus"] == dict(
        sorted(Counter(f["conversionStatus"] for f in files).items())
    )
    assert s["ankiTotalNotes"] == sum(d["noteCount"] for d in data["ankiDecks"])
    assert s["ankiTotalCards"] == sum(d["cardCount"] for d in data["ankiDecks"])
    assert s["uniqueHotlinkedImages"] == len(data["hotlinkedImages"])
    assert s["hotlinkedImageStatus"] == dict(
        sorted(Counter(h["status"] for h in data["hotlinkedImages"]).items())
    )

    # 4. Ensure source/ repo is unmodified
    git_status = subprocess.check_output(
        ["git", "-C", str(SOURCE), "status", "--short"], text=True
    ).strip()
    assert git_status == "", f"source/ was modified!\n{git_status}"

    # 5. Ensure only PLAN.md, SIMULATION_SPEC.md, and README.md exist as root markdown docs
    root_mds = sorted(p.name for p in ROOT.glob("*.md"))
    assert root_mds == ["PLAN.md", "README.md", "SIMULATION_SPEC.md"], f"Unexpected root docs: {root_mds}"

    print(
        f"PASS: {len(files)} files verified (size + SHA-256), "
        f"{dec['include']} include / {dec['exclude']} exclude, "
        f"{s['uniqueHotlinkedImages']} hotlinked URLs audited, "
        f"source/ clean, root docs = {root_mds}"
    )


if __name__ == "__main__":
    main()
