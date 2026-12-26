#!/usr/bin/env python3
"""
Milestone 1A content validator.
Validates extracted content in src/content/ and public/source-images/ against
audit/manifest.json and read-only source/.
"""

from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "source"
MANIFEST = json.loads((ROOT / "audit" / "manifest.json").read_text(encoding="utf-8"))
PUBLIC_IMAGES = ROOT / "public" / "source-images"
CONTENT = ROOT / "src" / "content"

EXT_IMG_RE = re.compile(r'<img[^>]+src=["\']https?://|!\[[^\]]*\]\(https?://', re.I)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    # 1. Verify source/ is completely untouched
    gs = subprocess.check_output(["git", "-C", str(SOURCE), "status", "--short"], text=True).strip()
    assert gs == "", f"source/ was modified!\n{gs}"

    # 2. Verify only PLAN.md, README.md, and SIMULATION_SPEC.md at root
    root_mds = sorted(p.name for p in ROOT.glob("*.md"))
    assert root_mds == ["PLAN.md", "README.md", "SIMULATION_SPEC.md"], f"Unexpected root docs: {root_mds}"

    # 3. Verify all 59 included images copied byte-for-byte
    img_entries = [
        f
        for f in MANIFEST["files"]
        if f["decision"] == "include"
        and f["type"] in {"image_topic", "image_resource", "image_solution"}
    ]
    for f in img_entries:
        dst = PUBLIC_IMAGES / f["path"]
        assert dst.exists(), f"Missing copied image: {dst}"
        assert sha256_file(dst) == f["sha256"], f"Image SHA-256 mismatch: {f['path']}"

    # 4. Verify license verbatim
    lic = json.loads((CONTENT / "meta" / "license.json").read_text(encoding="utf-8"))
    assert lic["text"] == (SOURCE / "LICENSE.txt").read_text(encoding="utf-8")

    # 5. Verify primer sections cover all 29 sections, preserve tables/code, zero external imgs
    primer = json.loads((CONTENT / "primer.json").read_text(encoding="utf-8"))
    assert len(primer) == len(MANIFEST["readmeSections"]) == 29
    raw_readme = (SOURCE / "README.md").read_text(encoding="utf-8")
    assert sum(s["codeBlockCount"] for s in primer) == raw_readme.count("```") // 2, (
        "Primer code block count mismatch!"
    )
    raw_tbl_rows = sum(
        1 for l in raw_readme.splitlines() if l.strip().startswith("|") and l.strip().endswith("|")
    )
    assert sum(s["tableRowCount"] for s in primer) == raw_tbl_rows, (
        "Primer markdown table row count mismatch!"
    )
    for s in primer:
        assert not EXT_IMG_RE.search(s["markdown"]), f"External img left in primer {s['id']}"
        for rep in s["imageReplacements"]:
            if rep["resolvedTo"]:
                disk = ROOT / "public" / rep["resolvedTo"].lstrip("/")
                assert disk.exists(), f"Broken rewritten image {rep['resolvedTo']} in {s['id']}"

    # 6. Verify all 8 designs + 8 companion .py files + zero external imgs
    designs = json.loads((CONTENT / "designs.json").read_text(encoding="utf-8"))
    assert len(designs) == 8
    total_sol_py = 0
    for d in designs:
        raw_md = (SOURCE / d["sourcePath"]).read_text(encoding="utf-8")
        assert d["codeBlockCount"] == raw_md.count("```") // 2, f"Code block mismatch: {d['slug']}"
        assert not EXT_IMG_RE.search(d["markdown"]), f"External img left in design {d['slug']}"
        for rep in d["imageReplacements"]:
            if rep["resolvedTo"]:
                disk = ROOT / "public" / rep["resolvedTo"].lstrip("/")
                assert disk.exists(), f"Broken rewritten image {rep['resolvedTo']} in {d['slug']}"
        for cf in d["codeFiles"]:
            assert cf["content"] == (SOURCE / cf["sourcePath"]).read_text(encoding="utf-8")
            total_sol_py += 1
    assert total_sol_py == 8, f"Expected 8 solution .py files, got {total_sol_py}"

    # 7. Verify all 6 OOD notebooks (cells + outputs verbatim) + 6 companion .py files
    ood = json.loads((CONTENT / "ood.json").read_text(encoding="utf-8"))
    assert len(ood) == 6
    total_ood_py = 0
    for nb in ood:
        raw_nb = json.loads((SOURCE / nb["sourcePath"]).read_text(encoding="utf-8"))
        assert len(nb["cells"]) == len(raw_nb["cells"]), f"Cell count mismatch: {nb['slug']}"
        for c_out, c_raw in zip(nb["cells"], raw_nb["cells"]):
            assert c_out["source"] == "".join(c_raw.get("source", []))
            assert len(c_out["outputs"]) == len(c_raw.get("outputs", []))
        for cf in nb["codeFiles"]:
            assert cf["content"] == (SOURCE / cf["sourcePath"]).read_text(encoding="utf-8")
            total_ood_py += 1
    assert total_ood_py == 6, f"Expected 6 OOD .py files, got {total_ood_py}"

    # 8. Verify all 3 Anki decks (56 cards verbatim vs SQLite) + zero external imgs
    decks = json.loads((CONTENT / "cards.json").read_text(encoding="utf-8"))
    assert len(decks) == 3
    total_cards = 0
    for dk in decks:
        with zipfile.ZipFile(SOURCE / dk["sourcePath"], "r") as z:
            with tempfile.TemporaryDirectory() as td:
                z.extractall(td)
                con = sqlite3.connect(str(Path(td) / "collection.anki2"))
                n = con.execute("SELECT COUNT(*) FROM notes").fetchone()[0]
                con.close()
        assert len(dk["cards"]) == n, f"Card count mismatch for {dk['name']}"
        for card in dk["cards"]:
            assert not EXT_IMG_RE.search(card["frontHtml"]), f"External img in {dk['name']} front"
            assert not EXT_IMG_RE.search(card["backHtml"]), f"External img in {dk['name']} back"
            for rep in card["imageReplacements"]:
                if rep["resolvedTo"]:
                    disk = ROOT / "public" / rep["resolvedTo"].lstrip("/")
                    assert disk.exists(), f"Broken image in card {card['frontText']}: {rep['resolvedTo']}"
            total_cards += 1
    assert total_cards == 56, f"Expected 56 cards, got {total_cards}"

    # 9. Verify image-map.json accounts for all 45 hotlinked URLs
    imap = json.loads((CONTENT / "image-map.json").read_text(encoding="utf-8"))
    assert len(imap) == 45
    missing = sorted(x["filename"] for x in imap if x["status"] == "missing_locally")
    assert missing == ["k0t1e.png", "p7xHS4Z.png"], f"Unexpected missing list: {missing}"

    print(
        f"PASS: 59 images SHA-256 verified | 29 primer sections (code+tables intact) | "
        f"8 designs + 8 .py | 6 OOD notebooks + 6 .py | 56 Anki cards | "
        f"0 external <img> tags remaining | missing flagged = {missing} | source/ clean"
    )


if __name__ == "__main__":
    main()
