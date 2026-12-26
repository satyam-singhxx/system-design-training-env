#!/usr/bin/env python3
"""
Milestone 0 audit script for donnemartin/system-design-primer.
Read-only against source/. Generates audit/manifest.json with every
non-.git file classified, hashed, and cross-referenced with hotlinked
image URLs, Anki deck stats, Jupyter notebook stats, and README sections.
"""

from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import struct
import subprocess
import tempfile
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "source"
OUT = ROOT / "audit" / "manifest.json"

IMG_TAG_RE = re.compile(r'!\[([^\]]*)\]\(([^)]+)\)|<img[^>]+?\bsrc=["\']([^"\']+)["\']')
SRC_ATTR_RE = re.compile(r'(?<![-\w])src=["\']([^"\']+)["\']')


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def decode_camo(url: str) -> str:
    if "camo.githubusercontent.com" in url:
        hx = url.rstrip("/").split("/")[-1]
        try:
            return bytes.fromhex(hx).decode("utf-8")
        except Exception:
            return url
    return url


def image_dimensions(path: Path) -> dict[str, int | str] | None:
    b = path.read_bytes()
    if b[:8] == b"\x89PNG\r\n\x1a\n" and len(b) >= 24:
        w, h = struct.unpack(">II", b[16:24])
        return {"format": "PNG", "width": w, "height": h}
    if b[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(b):
            while i < len(b) and b[i] == 0xFF:
                i += 1
            if i >= len(b):
                break
            marker = b[i]
            i += 1
            if marker in (0xC0, 0xC1, 0xC2) and i + 7 <= len(b):
                h, w = struct.unpack(">HH", b[i + 3 : i + 7])
                return {"format": "JPEG", "width": w, "height": h}
            if i + 2 > len(b):
                break
            length = struct.unpack(">H", b[i : i + 2])[0]
            i += length
    return None


def git_info() -> dict[str, str]:
    def run(args: list[str]) -> str:
        return subprocess.check_output(["git", "-C", str(SOURCE), *args], text=True).strip()

    return {
        "remoteUrl": run(["remote", "get-url", "origin"]),
        "commitSha": run(["rev-parse", "HEAD"]),
        "commitDate": run(["log", "-n", "1", "--format=%aI"]),
        "commitSubject": run(["log", "-n", "1", "--format=%s"]),
        "workingTreeClean": run(["status", "--short"]) == "",
    }


def classify_file(rel: str, path: Path) -> dict:
    parts = Path(rel).parts
    size = path.stat().st_size
    suffix = path.suffix.lower()
    name = path.name

    # License
    if rel == "LICENSE.txt":
        return {
            "type": "license",
            "decision": "include",
            "reason": "Required CC BY 4.0 license and copyright notice by Donne Martin.",
            "destination": "src/content/meta/license.json",
            "conversionStatus": "pending",
        }

    # Main English README
    if rel == "README.md":
        return {
            "type": "markdown_primary",
            "decision": "include",
            "reason": "Primary English source: topics, study guide, approach framework, appendix, links, and credits.",
            "destination": "src/content/primer/",
            "conversionStatus": "pending",
        }

    # Translated root READMEs
    if name.startswith("README-") and suffix == ".md":
        return {
            "type": "markdown_translation",
            "decision": "exclude",
            "reason": "Non-English translation; scope is English source content only.",
            "destination": None,
            "conversionStatus": "excluded",
        }

    # Repo meta / packaging
    if rel in {
        "CONTRIBUTING.md",
        "TRANSLATIONS.md",
        "epub-metadata.yaml",
        "generate-epub.sh",
        ".gitattributes",
        ".gitignore",
        ".github/PULL_REQUEST_TEMPLATE.md",
    }:
        t = {
            ".md": "repo_docs",
            ".yaml": "repo_config",
            ".sh": "repo_script",
        }.get(suffix, "repo_meta")
        return {
            "type": t,
            "decision": "exclude",
            "reason": "Repository maintenance, translation status, or EPUB build metadata; not interview study content.",
            "destination": None,
            "conversionStatus": "excluded",
        }

    # OmniGraffle source files
    if suffix == ".graffle":
        return {
            "type": "omnigraffle_source",
            "decision": "exclude",
            "reason": "Gzipped proprietary OmniGraffle diagram source; rendered PNG exports are included instead (template.graffle is a blank diagram template).",
            "destination": None,
            "conversionStatus": "excluded",
        }

    # Empty Python __init__.py markers
    if name == "__init__.py" and size == 0:
        return {
            "type": "python_package_init",
            "decision": "exclude",
            "reason": "Empty 0-byte Python package marker file with no code or comments.",
            "destination": None,
            "conversionStatus": "excluded",
        }

    # Root images/
    if parts[0] == "images" and suffix in {".png", ".jpg", ".jpeg", ".gif"}:
        extra = ""
        if name == "b4YtAEN.png":
            extra = " (Banner referencing Donne Martin's sister repo interactive-coding-challenges.)"
        elif name == "zdCAkB3.png":
            extra = " (Screenshot illustrating the Anki flashcard decks in README.md.)"
        return {
            "type": "image_topic",
            "decision": "include",
            "reason": f"Local raster diagram referenced directly in README.md.{extra}",
            "destination": f"public/source-images/images/{name}",
            "conversionStatus": "pending",
        }

    # Study guide PNG
    if rel == "resources/study_guide.png":
        return {
            "type": "image_resource",
            "decision": "include",
            "reason": "Local study guide diagram export (same dimensions 1128x906 as images/OfVllex.png; verify visually in Milestone 1A).",
            "destination": "public/source-images/resources/study_guide.png",
            "conversionStatus": "needs_visual_match",
        }

    # Anki flashcard decks
    if parts[:2] == ("resources", "flash_cards") and suffix == ".apkg":
        slug = re.sub(r"[^a-z0-9]+", "-", path.stem.lower()).strip("-")
        return {
            "type": "anki_deck",
            "decision": "include",
            "reason": "Anki flashcard deck (.apkg zip containing SQLite collection.anki2) in English scope.",
            "destination": f"src/content/cards/{slug}.json",
            "conversionStatus": "pending",
        }

    # System design solutions
    if parts[:2] == ("solutions", "system_design") and len(parts) == 4:
        slug = parts[2]
        if name == "README.md":
            return {
                "type": "markdown_solution",
                "decision": "include",
                "reason": "English system design worked solution walkthrough (contains hotlinked imgur URLs to map in M1A).",
                "destination": f"src/content/designs/{slug}/solution.json",
                "conversionStatus": "pending",
            }
        if suffix == ".py":
            return {
                "type": "python_solution_code",
                "decision": "include",
                "reason": "Companion Python snippet/MapReduce code for system design solution.",
                "destination": f"src/content/designs/{slug}/code/{name}",
                "conversionStatus": "pending",
            }
        if suffix in {".png", ".jpg", ".jpeg"}:
            return {
                "type": "image_solution",
                "decision": "include",
                "reason": "Local diagram asset for system design solution; candidate match for hotlinked imgur URLs (verify visually in M1A).",
                "destination": f"public/source-images/solutions/{slug}/{name}",
                "conversionStatus": "needs_visual_match",
            }

    # Object-oriented design solutions
    if parts[:2] == ("solutions", "object_oriented_design") and len(parts) == 4:
        slug = parts[2]
        if suffix == ".ipynb":
            return {
                "type": "jupyter_notebook",
                "decision": "include",
                "reason": "English OOD Jupyter notebook containing markdown explanations, Python code, and saved cell outputs.",
                "destination": f"src/content/ood/{slug}/notebook.json",
                "conversionStatus": "pending",
            }
        if suffix == ".py":
            return {
                "type": "python_ood_code",
                "decision": "include",
                "reason": "Companion Python source file for OOD problem.",
                "destination": f"src/content/ood/{slug}/code/{name}",
                "conversionStatus": "pending",
            }

    raise ValueError(f"Unclassified file in source/: {rel}")


def parse_readme_sections(readme_path: Path) -> list[dict]:
    lines = readme_path.read_text(encoding="utf-8").splitlines()
    h2_indices: list[tuple[int, str]] = []
    for i, line in enumerate(lines, 1):
        m = re.match(r"^##\s+(.+?)\s*$", line)
        if m:
            h2_indices.append((i, m.group(1)))

    sections = []
    for idx, (start_line, title) in enumerate(h2_indices):
        end_line = h2_indices[idx + 1][0] - 1 if idx + 1 < len(h2_indices) else len(lines)
        block = "\n".join(lines[start_line - 1 : end_line])
        subheadings = re.findall(r"^###\s+(.+?)\s*$", block, re.M)
        img_refs = [m.group(2) or m.group(3) for m in IMG_TAG_RE.finditer(block)]
        code_fences = block.count("```") // 2
        md_table_rows = sum(
            1
            for l in block.splitlines()
            if l.strip().startswith("|") and l.strip().endswith("|")
        )
        slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
        sections.append(
            {
                "id": slug,
                "title": title,
                "startLine": start_line,
                "endLine": end_line,
                "lineCount": end_line - start_line + 1,
                "subheadingCount": len(subheadings),
                "subheadings": subheadings,
                "imageRefs": img_refs,
                "codeBlockCount": code_fences,
                "tableRowCount": md_table_rows,
            }
        )
    return sections


def audit_notebook(path: Path) -> dict:
    nb = json.loads(path.read_text(encoding="utf-8"))
    cells = nb.get("cells", [])
    md_cells = [c for c in cells if c.get("cell_type") == "markdown"]
    code_cells = [c for c in cells if c.get("cell_type") == "code"]
    code_with_outputs = sum(1 for c in code_cells if c.get("outputs"))
    total_outputs = sum(len(c.get("outputs", [])) for c in code_cells)
    output_types = sorted({o.get("output_type", "unknown") for c in code_cells for o in c.get("outputs", [])})
    return {
        "cellCount": len(cells),
        "markdownCells": len(md_cells),
        "codeCells": len(code_cells),
        "codeCellsWithOutputs": code_with_outputs,
        "totalOutputs": total_outputs,
        "outputTypes": output_types,
        "attachmentCount": sum(len(c.get("attachments", {})) for c in cells),
    }


def audit_apkg(path: Path) -> tuple[dict, list[dict]]:
    refs: list[dict] = []
    with zipfile.ZipFile(path, "r") as z:
        entries = [{"name": info.filename, "sizeBytes": info.file_size} for info in z.infolist()]
        with tempfile.TemporaryDirectory() as td:
            z.extractall(td)
            media_path = Path(td) / "media"
            media_map = json.loads(media_path.read_text(encoding="utf-8")) if media_path.exists() else {}
            db_path = Path(td) / "collection.anki2"
            con = sqlite3.connect(str(db_path))
            cur = con.cursor()
            tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
            note_count = cur.execute("SELECT COUNT(*) FROM notes").fetchone()[0]
            card_count = cur.execute("SELECT COUNT(*) FROM cards").fetchone()[0]
            models_raw, decks_raw = cur.execute("SELECT models, decks FROM col").fetchone()
            models = json.loads(models_raw)
            decks = json.loads(decks_raw)
            titles = []
            code_notes = 0
            for nid, flds in cur.execute("SELECT id, flds FROM notes ORDER BY id").fetchall():
                parts = flds.split("\x1f")
                front_text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", parts[0])).strip()
                titles.append(front_text)
                if "<code" in flds or "<pre" in flds:
                    code_notes += 1
                for m in SRC_ATTR_RE.finditer(flds):
                    refs.append(
                        {
                            "sourceFile": str(path.relative_to(SOURCE)),
                            "context": f"Anki card: {front_text}",
                            "originalUrl": m.group(1),
                        }
                    )
            con.close()
    return (
        {
            "sourcePath": str(path.relative_to(SOURCE)),
            "fileSizeBytes": path.stat().st_size,
            "zipEntries": entries,
            "embeddedMediaCount": len(media_map),
            "sqliteTables": tables,
            "noteCount": note_count,
            "cardCount": card_count,
            "notesWithCodeMarkup": code_notes,
            "decks": [d["name"] for d in decks.values() if d["name"] != "Default"],
            "models": [m["name"] for m in models.values()],
            "cardTitles": titles,
        },
        refs,
    )


def build_hotlinked_image_audit(raw_refs: list[dict]) -> list[dict]:
    local_images = {p.name: str(p.relative_to(SOURCE)) for p in (SOURCE / "images").iterdir() if p.is_file()}
    solution_pngs_by_slug: dict[str, list[str]] = {}
    for d in sorted((SOURCE / "solutions/system_design").iterdir()):
        if d.is_dir() and d.name != "template":
            solution_pngs_by_slug[d.name] = sorted(
                str(p.relative_to(SOURCE)) for p in d.glob("*.png")
            )

    grouped: dict[str, dict] = {}
    for ref in raw_refs:
        orig = ref["originalUrl"]
        decoded = decode_camo(orig)
        fname = decoded.split("/")[-1].split("?")[0]
        entry = grouped.setdefault(
            decoded,
            {
                "decodedUrl": decoded,
                "filename": fname,
                "originalUrls": [],
                "references": [],
                "exactLocalMatch": local_images.get(fname),
                "candidateLocalMatches": [],
                "status": "missing_locally",
            },
        )
        if orig not in entry["originalUrls"]:
            entry["originalUrls"].append(orig)
        entry["references"].append(
            {"sourceFile": ref["sourceFile"], "context": ref["context"]}
        )

    for decoded, entry in grouped.items():
        if entry["exactLocalMatch"]:
            entry["status"] = "exact_name_match"
            # Also list companion solution PNG if referenced from a solution README
            for r in entry["references"]:
                if r["sourceFile"].startswith("solutions/system_design/"):
                    slug = Path(r["sourceFile"]).parts[2]
                    for sp in solution_pngs_by_slug.get(slug, []):
                        if sp not in entry["candidateLocalMatches"]:
                            entry["candidateLocalMatches"].append(sp)
        else:
            candidates: list[str] = []
            for r in entry["references"]:
                if r["sourceFile"].startswith("solutions/system_design/"):
                    slug = Path(r["sourceFile"]).parts[2]
                    candidates.extend(solution_pngs_by_slug.get(slug, []))
            # Deduplicate preserving order
            seen = set()
            unique_candidates = []
            for c in candidates:
                if c not in seen:
                    seen.add(c)
                    unique_candidates.append(c)
            entry["candidateLocalMatches"] = unique_candidates
            if unique_candidates:
                entry["status"] = "needs_visual_match"
            else:
                entry["status"] = "missing_locally"

    return sorted(grouped.values(), key=lambda x: (x["status"], x["filename"]))


def main() -> None:
    if not SOURCE.is_dir():
        raise SystemExit(f"source/ directory not found at {SOURCE}")

    all_paths = sorted(
        p for p in SOURCE.rglob("*") if p.is_file() and ".git" not in p.relative_to(SOURCE).parts
    )

    files_manifest = []
    decks_summary = []
    notebooks_summary = []
    raw_remote_refs: list[dict] = []
    image_hashes: dict[str, list[str]] = {}

    for p in all_paths:
        rel = str(p.relative_to(SOURCE))
        meta = classify_file(rel, p)
        digest = sha256_file(p)
        details: dict = {}

        if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif"}:
            dims = image_dimensions(p)
            if dims:
                details["image"] = dims
            image_hashes.setdefault(digest, []).append(rel)

        if p.suffix.lower() == ".py":
            details["lineCount"] = len(p.read_text(encoding="utf-8", errors="replace").splitlines())

        if meta["type"] in {"markdown_primary", "markdown_solution"}:
            text = p.read_text(encoding="utf-8")
            lines = text.splitlines()
            details["lineCount"] = len(lines)
            details["wordCount"] = len(text.split())
            details["codeBlockCount"] = text.count("```") // 2
            details["tableRowCount"] = sum(
                1 for l in lines if l.strip().startswith("|") and l.strip().endswith("|")
            )
            local_img_count = 0
            remote_img_count = 0
            for idx, line in enumerate(lines, 1):
                for m in IMG_TAG_RE.finditer(line):
                    src = m.group(2) or m.group(3)
                    if src.startswith("http"):
                        remote_img_count += 1
                        raw_remote_refs.append(
                            {
                                "sourceFile": rel,
                                "context": f"Line {idx}",
                                "originalUrl": src,
                            }
                        )
                    else:
                        local_img_count += 1
            details["localImageRefCount"] = local_img_count
            details["remoteImageRefCount"] = remote_img_count

        if meta["type"] == "jupyter_notebook":
            nb_info = audit_notebook(p)
            details["notebook"] = nb_info
            notebooks_summary.append({"sourcePath": rel, **nb_info})

        if meta["type"] == "anki_deck":
            deck_info, deck_refs = audit_apkg(p)
            details["anki"] = {
                "noteCount": deck_info["noteCount"],
                "cardCount": deck_info["cardCount"],
                "embeddedMediaCount": deck_info["embeddedMediaCount"],
                "decks": deck_info["decks"],
            }
            decks_summary.append(deck_info)
            raw_remote_refs.extend(deck_refs)

        files_manifest.append(
            {
                "path": rel,
                "type": meta["type"],
                "sizeBytes": p.stat().st_size,
                "sha256": digest,
                "decision": meta["decision"],
                "reason": meta["reason"],
                "destination": meta["destination"],
                "conversionStatus": meta["conversionStatus"],
                "details": details,
            }
        )

    hotlinked = build_hotlinked_image_audit(raw_remote_refs)
    sections = parse_readme_sections(SOURCE / "README.md")
    duplicate_images = [paths for paths in image_hashes.values() if len(paths) > 1]

    type_counts = Counter(f["type"] for f in files_manifest)
    decision_counts = Counter(f["decision"] for f in files_manifest)
    status_counts = Counter(f["conversionStatus"] for f in files_manifest)
    hotlink_status_counts = Counter(h["status"] for h in hotlinked)

    manifest = {
        "schemaVersion": "1.0.0",
        "milestone": "0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": {
            "name": "The System Design Primer",
            "author": "Donne Martin",
            "license": "CC BY 4.0",
            "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
            "localPath": "source/",
            "git": git_info(),
        },
        "changesNotice": (
            "Milestone 0 performs a read-only audit of the upstream repository. "
            "No files inside source/ were modified. No source content has been extracted, "
            "summarized, or rewritten yet."
        ),
        "summary": {
            "totalFiles": len(files_manifest),
            "totalBytes": sum(f["sizeBytes"] for f in files_manifest),
            "includedFiles": decision_counts["include"],
            "excludedFiles": decision_counts["exclude"],
            "byType": dict(sorted(type_counts.items())),
            "byConversionStatus": dict(sorted(status_counts.items())),
            "readmeTopLevelSections": len(sections),
            "systemDesignSolutions": sum(1 for f in files_manifest if f["type"] == "markdown_solution"),
            "oodNotebooks": len(notebooks_summary),
            "ankiDecks": len(decks_summary),
            "ankiTotalNotes": sum(d["noteCount"] for d in decks_summary),
            "ankiTotalCards": sum(d["cardCount"] for d in decks_summary),
            "uniqueHotlinkedImages": len(hotlinked),
            "hotlinkedImageStatus": dict(sorted(hotlink_status_counts.items())),
            "duplicateImageBinaries": len(duplicate_images),
        },
        "readmeSections": sections,
        "ankiDecks": decks_summary,
        "notebooks": notebooks_summary,
        "hotlinkedImages": hotlinked,
        "duplicateImageBinaries": duplicate_images,
        "files": files_manifest,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # Sanity assertions
    assert len(files_manifest) == len(all_paths)
    assert decision_counts["include"] + decision_counts["exclude"] == len(files_manifest)
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")
    print(json.dumps(manifest["summary"], indent=2))


if __name__ == "__main__":
    main()
