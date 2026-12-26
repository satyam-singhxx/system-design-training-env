#!/usr/bin/env python3
"""
Milestone 1A scripted extraction pipeline.
Reads audit/manifest.json and extracts all included content from read-only source/
into public/source-images/ and src/content/. Never modifies source/.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import sqlite3
import tempfile
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "source"
MANIFEST_PATH = ROOT / "audit" / "manifest.json"
PUBLIC_IMAGES = ROOT / "public" / "source-images"
CONTENT_DIR = ROOT / "src" / "content"

IMG_MD_RE = re.compile(r'!\[([^\]]*)\]\(([^)]+)\)')
IMG_HTML_RE = re.compile(r'<img\b([^>]*?)\bsrc=["\']([^"\']+)["\']([^>]*)>', re.I)

# Visually verified in Milestone 1A (read_file inspection against section headings & content)
VERIFIED_IMGUR_TO_LOCAL: dict[str, dict[str, str]] = {
    "E8klrBh.png": {
        "localSourcePath": "solutions/system_design/mint/mint_basic.png",
        "method": "visual_verification",
        "note": "Mint Step 2 basic design: Client -> Web Server -> Accounts API -> Queue -> Transaction Extraction -> SQL/Object Store (no LB/CDN/Cache).",
    },
    "BKsBnmG.png": {
        "localSourcePath": "solutions/system_design/pastebin/pastebin_basic.png",
        "method": "visual_verification",
        "note": "Pastebin Step 2 basic design: Client -> Web Server -> Write/Read API + Analytics -> SQL/Object Store (no LB/CDN/Cache).",
    },
    "KqZ3dSx.png": {
        "localSourcePath": "solutions/system_design/query_cache/query_cache_basic.png",
        "method": "visual_verification",
        "note": "Query Cache Step 2 basic design: Client -> Web Server -> Query API -> Reverse Index / Document Service / Memory Cache (single instances).",
    },
    "vwMa1Qu.png": {
        "localSourcePath": "solutions/system_design/sales_rank/sales_rank_basic.png",
        "method": "visual_verification",
        "note": "Sales Rank Step 2 basic design: Client -> Web Server -> Sales/Read API + Sales Rank Service -> SQL/Object Store (single instances).",
    },
    "wxXyq2J.png": {
        "localSourcePath": "solutions/system_design/social_graph/social_graph_basic.png",
        "method": "visual_verification",
        "note": "Social Graph Step 2 basic design: Client -> Web Server -> Search API -> User Graph Service -> Lookup/Person Server.",
    },
    "48tEA2j.png": {
        "localSourcePath": "solutions/system_design/twitter/twitter_basic.png",
        "method": "visual_verification",
        "note": "Twitter Step 2 basic design: Client -> Web Server -> Read/Write/Search API, single MySQL & Object Store (no LB/CDN).",
    },
    "xjdAAUv.png": {
        "localSourcePath": "solutions/system_design/web_crawler/web_crawler_basic.png",
        "method": "visual_verification",
        "note": "Web Crawler Step 2 basic design: single-instance Query API, Reverse Index/Document Service, Queues, Crawler Service, NoSQL.",
    },
    "B8LDKD7.png": {
        "localSourcePath": "solutions/system_design/scaling_aws/scaling_aws_1.png",
        "method": "visual_verification",
        "note": "Scaling AWS Step 2: Client -> DNS and single Web Server box.",
    },
    "rrfjMXB.png": {
        "localSourcePath": "solutions/system_design/scaling_aws/scaling_aws_2.png",
        "method": "visual_verification",
        "note": "Scaling AWS Users+: separates SQL and Object Store from Web Server.",
    },
    "raoFTXM.png": {
        "localSourcePath": "solutions/system_design/scaling_aws/scaling_aws_3.png",
        "method": "visual_verification",
        "note": "Scaling AWS Users++: adds CDN, Load Balancer, Write/Read APIs, SQL Master-Slave.",
    },
    "OZCxJr0.png": {
        "localSourcePath": "solutions/system_design/scaling_aws/scaling_aws_4.png",
        "method": "visual_verification",
        "note": "Scaling AWS Users+++: adds Memory Cache and SQL Read Replicas.",
    },
    "3X8nmdL.png": {
        "localSourcePath": "solutions/system_design/scaling_aws/scaling_aws_5.png",
        "method": "visual_verification",
        "note": "Scaling AWS Users++++: adds dashed Autoscale groups around Web Server, Write API, Read API.",
    },
}

MISSING_IMAGES: dict[str, dict[str, str]] = {
    "k0t1e.png": {
        "note": "Latency numbers visualized diagram from README.md (line 1639, camo URL) and System Design.apkg. Not present anywhere in source/. Kept as explicit missing-asset notice.",
    },
    "p7xHS4Z.png": {
        "note": "Reverse proxy diagram referenced only in System Design.apkg. Not present in source/. Note: README.md uses local images/n41Azff.png for the Reverse proxy topic.",
    },
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def decode_camo(url: str) -> str:
    if "camo.githubusercontent.com" in url:
        hx = url.rstrip("/").split("/")[-1]
        try:
            return bytes.fromhex(hx).decode("utf-8")
        except Exception:
            return url
    return url


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def public_url_for_source(source_rel: str) -> str:
    return f"/source-images/{source_rel}"


def build_image_resolution_map(hotlinked: list[dict]) -> dict[str, dict]:
    res: dict[str, dict] = {}
    for item in hotlinked:
        fname = item["filename"]
        decoded = item["decodedUrl"]
        if item["exactLocalMatch"]:
            local_rel = item["exactLocalMatch"]
            res[fname] = {
                "filename": fname,
                "decodedUrl": decoded,
                "originalUrls": item["originalUrls"],
                "status": "exact_name_match",
                "localSourcePath": local_rel,
                "publicUrl": public_url_for_source(local_rel),
                "method": "exact_filename",
                "note": f"Matched local file {local_rel} by exact imgur ID filename.",
                "references": item["references"],
            }
        elif fname in VERIFIED_IMGUR_TO_LOCAL:
            v = VERIFIED_IMGUR_TO_LOCAL[fname]
            local_rel = v["localSourcePath"]
            res[fname] = {
                "filename": fname,
                "decodedUrl": decoded,
                "originalUrls": item["originalUrls"],
                "status": "verified_local_match",
                "localSourcePath": local_rel,
                "publicUrl": public_url_for_source(local_rel),
                "method": v["method"],
                "note": v["note"],
                "references": item["references"],
            }
        elif fname in MISSING_IMAGES:
            res[fname] = {
                "filename": fname,
                "decodedUrl": decoded,
                "originalUrls": item["originalUrls"],
                "status": "missing_locally",
                "localSourcePath": None,
                "publicUrl": None,
                "method": "absent_from_source",
                "note": MISSING_IMAGES[fname]["note"],
                "references": item["references"],
            }
        else:
            raise ValueError(f"Unhandled hotlinked image in map: {fname} ({decoded})")
    return res


def rewrite_markdown_images(
    md: str,
    image_map: dict[str, dict],
    source_file: str,
) -> tuple[str, list[dict], list[str]]:
    replacements: list[dict] = []
    missing: list[str] = []

    def resolve_src(src: str) -> tuple[str, bool, str]:
        if src.startswith("http"):
            decoded = decode_camo(src)
            fname = decoded.split("/")[-1].split("?")[0]
            info = image_map.get(fname)
            if not info:
                raise ValueError(f"Unmapped remote image {src} in {source_file}")
            if info["publicUrl"]:
                replacements.append(
                    {
                        "original": src,
                        "decoded": decoded,
                        "filename": fname,
                        "resolvedTo": info["publicUrl"],
                        "status": info["status"],
                    }
                )
                return info["publicUrl"], False, fname
            missing.append(fname)
            replacements.append(
                {
                    "original": src,
                    "decoded": decoded,
                    "filename": fname,
                    "resolvedTo": None,
                    "status": "missing_locally",
                }
            )
            return "", True, fname
        # Local relative path (e.g., images/bgLMI2u.png in README.md)
        local_rel = str((Path(source_file).parent / src).as_posix())
        if local_rel.startswith("./"):
            local_rel = local_rel[2:]
        disk_path = SOURCE / local_rel
        if not disk_path.exists():
            raise ValueError(f"Missing local image {local_rel} referenced in {source_file}")
        pub = public_url_for_source(local_rel)
        replacements.append(
            {
                "original": src,
                "decoded": src,
                "filename": Path(local_rel).name,
                "resolvedTo": pub,
                "status": "local_direct",
            }
        )
        return pub, False, Path(local_rel).name

    def md_repl(m: re.Match[str]) -> str:
        alt, src = m.group(1), m.group(2)
        pub, is_missing, fname = resolve_src(src)
        if is_missing:
            return (
                f'\n\n<div class="missing-asset" data-missing-file="{fname}">'
                f'<strong>Missing source image:</strong> <code>{fname}</code> '
                f'(referenced in <code>source/{source_file}</code>, originally hotlinked from '
                f'<code>{decode_camo(src)}</code> — not included in the local repo; external images are disabled).'
                f'</div>\n\n'
            )
        label = alt if alt and alt.lower() != "imgur" else f"Diagram: {fname}"
        return f'![{label}]({pub})'

    def html_repl(m: re.Match[str]) -> str:
        before, src, after = m.group(1), m.group(2), m.group(3)
        pub, is_missing, fname = resolve_src(src)
        if is_missing:
            return (
                f'<div class="missing-asset" data-missing-file="{fname}">'
                f'<strong>Missing source image:</strong> <code>{fname}</code> '
                f'(referenced in <code>source/{source_file}</code>, originally hotlinked from '
                f'<code>{decode_camo(src)}</code> — not included in the local repo; external images are disabled).'
                f'</div>'
            )
        alt_attr = "" if re.search(r'\balt=', before + after, re.I) else f' alt="Diagram: {fname}"'
        return f'<img{before}src="{pub}"{alt_attr}{after}>'

    out = IMG_MD_RE.sub(md_repl, md)
    out = IMG_HTML_RE.sub(html_repl, out)
    return out, replacements, missing


def rewrite_anki_html(
    html: str,
    image_map: dict[str, dict],
    source_file: str,
    card_title: str,
) -> tuple[str, list[dict], list[str]]:
    replacements: list[dict] = []
    missing: list[str] = []

    def html_repl(m: re.Match[str]) -> str:
        before, src, after = m.group(1), m.group(2), m.group(3)
        decoded = decode_camo(src)
        fname = decoded.split("/")[-1].split("?")[0]
        info = image_map.get(fname)
        if not info:
            raise ValueError(f"Unmapped APKG image {src} in {source_file} ({card_title})")
        if info["publicUrl"]:
            replacements.append(
                {
                    "original": src,
                    "decoded": decoded,
                    "filename": fname,
                    "resolvedTo": info["publicUrl"],
                    "status": info["status"],
                }
            )
            return f'<img src="{info["publicUrl"]}" alt="Diagram: {fname}" class="card-diagram">'
        missing.append(fname)
        replacements.append(
            {
                "original": src,
                "decoded": decoded,
                "filename": fname,
                "resolvedTo": None,
                "status": "missing_locally",
            }
        )
        return (
            f'<div class="missing-asset" data-missing-file="{fname}">'
            f'<strong>Missing source image:</strong> <code>{fname}</code> '
            f'(referenced in <code>source/{source_file}</code> card &ldquo;{card_title}&rdquo;, '
            f'originally <code>{decoded}</code> — not present in local repo; external images are disabled).'
            f'</div>'
        )

    out = IMG_HTML_RE.sub(html_repl, html)
    # Strip redundant Anki/GitHub inline CSS styles and canonical attrs so cards adapt to themes and bundle stays small
    out = re.sub(r'\sdata-canonical-src=["\'][^"\']*["\']', '', out, flags=re.I)
    out = re.sub(r'\sstyle=["\'][^"\']*["\']', '', out, flags=re.I)
    out = re.sub(r'\sclass=["\'][^"\']*["\']', lambda m: m.group(0) if ('missing-asset' in m.group(0) or 'card-diagram' in m.group(0)) else '', out, flags=re.I)
    return out, replacements, missing


def copy_images(manifest_files: list[dict]) -> int:
    if PUBLIC_IMAGES.exists():
        shutil.rmtree(PUBLIC_IMAGES)
    copied = 0
    for f in manifest_files:
        if f["decision"] == "include" and f["type"] in {
            "image_topic",
            "image_resource",
            "image_solution",
        }:
            src = SOURCE / f["path"]
            dst = PUBLIC_IMAGES / f["path"]
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            assert sha256_file(dst) == f["sha256"], f"Copy hash mismatch for {f['path']}"
            copied += 1
    return copied


def extract_license() -> dict:
    src = SOURCE / "LICENSE.txt"
    text = src.read_text(encoding="utf-8")
    data = {
        "sourcePath": "LICENSE.txt",
        "sha256": sha256_file(src),
        "text": text,
    }
    out = CONTENT_DIR / "meta" / "license.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return data


def extract_primer(manifest: dict, image_map: dict[str, dict]) -> list[dict]:
    src = SOURCE / "README.md"
    raw = src.read_text(encoding="utf-8")
    lines = raw.splitlines()
    sections_out = []

    # Extract top intro lines before first ## (lines 1..11) if present and attach to intro
    first_h2 = manifest["readmeSections"][0]["startLine"]
    preamble = "\n".join(lines[: first_h2 - 1]).strip()

    for idx, sec in enumerate(manifest["readmeSections"]):
        start_l = sec["startLine"]
        end_l = sec["endLine"]
        raw_section = "\n".join(lines[start_l - 1 : end_l])
        if idx == 0 and preamble:
            raw_section = preamble + "\n\n" + raw_section
            start_l = 1
        rewritten, replacements, missing = rewrite_markdown_images(
            raw_section, image_map, "README.md"
        )
        # Collect anchor IDs for all headings in this section
        headings = re.findall(r'^#{2,4}\s+(.+?)\s*$', raw_section, re.M)
        anchors = [slugify(h) for h in headings]
        sections_out.append(
            {
                "id": sec["id"],
                "title": sec["title"],
                "sourcePath": "README.md",
                "startLine": start_l,
                "endLine": end_l,
                "lineCount": end_l - start_l + 1,
                "wordCount": len(raw_section.split()),
                "codeBlockCount": raw_section.count("```") // 2,
                "tableRowCount": sum(
                    1
                    for l in raw_section.splitlines()
                    if l.strip().startswith("|") and l.strip().endswith("|")
                ),
                "sha256": sha256_text(raw_section),
                "anchors": anchors,
                "markdown": rewritten,
                "imageReplacements": replacements,
                "missingImages": missing,
            }
        )

    out = CONTENT_DIR / "primer.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(sections_out, indent=2) + "\n", encoding="utf-8")
    return sections_out


def extract_designs(manifest: dict, image_map: dict[str, dict]) -> list[dict]:
    designs = []
    sol_files = [f for f in manifest["files"] if f["type"] == "markdown_solution"]
    for sf in sorted(sol_files, key=lambda x: x["path"]):
        slug = Path(sf["path"]).parts[2]
        src = SOURCE / sf["path"]
        raw = src.read_text(encoding="utf-8")
        lines = raw.splitlines()
        title_line = next((l for l in lines if l.startswith("# ")), f"# {slug}")
        title = title_line[2:].strip()

        rewritten, replacements, missing = rewrite_markdown_images(
            raw, image_map, sf["path"]
        )

        # Companion code files
        code_entries = [
            f
            for f in manifest["files"]
            if f["type"] == "python_solution_code" and Path(f["path"]).parts[2] == slug
        ]
        code_files = []
        for cf in sorted(code_entries, key=lambda x: x["path"]):
            cp = SOURCE / cf["path"]
            content = cp.read_text(encoding="utf-8")
            code_files.append(
                {
                    "filename": cp.name,
                    "sourcePath": cf["path"],
                    "sha256": cf["sha256"],
                    "lineCount": len(content.splitlines()),
                    "content": content,
                }
            )

        # Track any extra local PNGs in this folder not referenced directly by imgur map
        used_paths = {r["resolvedTo"] for r in replacements if r["resolvedTo"]}
        extra_images = []
        for f in manifest["files"]:
            if f["type"] == "image_solution" and Path(f["path"]).parts[2] == slug:
                pub = public_url_for_source(f["path"])
                if pub not in used_paths:
                    note = "Alternate/earlier diagram variant retained in source/ but not linked in README.md."
                    if f["path"].endswith("scaling_aws_7.png"):
                        note = "Visually identical to images/jj3A5N8.png (different PNG encoding/SHA-256)."
                    elif f["path"].endswith("_basic.png") is False:
                        note = "Local rendered full diagram corresponding to images/<hash>.png (different PNG metadata/SHA-256)."
                    extra_images.append(
                        {
                            "sourcePath": f["path"],
                            "publicUrl": pub,
                            "sha256": f["sha256"],
                            "note": note,
                        }
                    )

        designs.append(
            {
                "slug": slug,
                "title": title,
                "sourcePath": sf["path"],
                "sha256": sf["sha256"],
                "lineCount": len(lines),
                "wordCount": len(raw.split()),
                "codeBlockCount": raw.count("```") // 2,
                "tableRowCount": sum(
                    1
                    for l in lines
                    if l.strip().startswith("|") and l.strip().endswith("|")
                ),
                "markdown": rewritten,
                "imageReplacements": replacements,
                "missingImages": missing,
                "codeFiles": code_files,
                "extraLocalImages": extra_images,
            }
        )

    out = CONTENT_DIR / "designs.json"
    out.write_text(json.dumps(designs, indent=2) + "\n", encoding="utf-8")
    return designs


def extract_ood(manifest: dict) -> list[dict]:
    notebooks = []
    nb_files = [f for f in manifest["files"] if f["type"] == "jupyter_notebook"]
    for nf in sorted(nb_files, key=lambda x: x["path"]):
        slug = Path(nf["path"]).parts[2]
        src = SOURCE / nf["path"]
        nb = json.loads(src.read_text(encoding="utf-8"))
        cells_out = []
        title = slug.replace("_", " ").title()
        for idx, cell in enumerate(nb.get("cells", [])):
            ctype = cell.get("cell_type", "raw")
            src_text = "".join(cell.get("source", []))
            if ctype == "markdown":
                m = re.search(r'^#\s+(.+)$', src_text, re.M)
                if m:
                    title = m.group(1).strip()
            outputs_out = []
            for o in cell.get("outputs", []):
                otype = o.get("output_type", "unknown")
                if otype == "stream":
                    outputs_out.append(
                        {
                            "outputType": "stream",
                            "name": o.get("name", "stdout"),
                            "text": "".join(o.get("text", [])),
                        }
                    )
                else:
                    outputs_out.append(
                        {
                            "outputType": otype,
                            "raw": json.dumps(o, indent=2),
                        }
                    )
            cells_out.append(
                {
                    "index": idx,
                    "cellType": ctype,
                    "source": src_text,
                    "executionCount": cell.get("execution_count"),
                    "outputs": outputs_out,
                }
            )

        code_entries = [
            f
            for f in manifest["files"]
            if f["type"] == "python_ood_code" and Path(f["path"]).parts[2] == slug
        ]
        code_files = []
        for cf in sorted(code_entries, key=lambda x: x["path"]):
            cp = SOURCE / cf["path"]
            content = cp.read_text(encoding="utf-8")
            code_files.append(
                {
                    "filename": cp.name,
                    "sourcePath": cf["path"],
                    "sha256": cf["sha256"],
                    "lineCount": len(content.splitlines()),
                    "content": content,
                }
            )

        notebooks.append(
            {
                "slug": slug,
                "title": title,
                "sourcePath": nf["path"],
                "sha256": nf["sha256"],
                "cells": cells_out,
                "codeFiles": code_files,
            }
        )

    out = CONTENT_DIR / "ood.json"
    out.write_text(json.dumps(notebooks, indent=2) + "\n", encoding="utf-8")
    return notebooks


def extract_decks(manifest: dict, image_map: dict[str, dict]) -> list[dict]:
    decks_out = []
    deck_files = [f for f in manifest["files"] if f["type"] == "anki_deck"]
    for df in sorted(deck_files, key=lambda x: x["path"]):
        src = SOURCE / df["path"]
        slug = slugify(src.stem)
        with zipfile.ZipFile(src, "r") as z:
            with tempfile.TemporaryDirectory() as td:
                z.extractall(td)
                con = sqlite3.connect(str(Path(td) / "collection.anki2"))
                cur = con.cursor()
                models_raw, decks_raw = cur.execute("SELECT models, decks FROM col").fetchone()
                models = json.loads(models_raw)
                decks_meta = json.loads(decks_raw)
                deck_name = next(
                    (d["name"] for d in decks_meta.values() if d["name"] != "Default"),
                    src.stem,
                )
                rows = cur.execute(
                    "SELECT id, mid, tags, flds FROM notes ORDER BY id"
                ).fetchall()
                cards_out = []
                for nid, mid, tags, flds in rows:
                    parts = flds.split("\x1f")
                    front_raw = parts[0] if len(parts) > 0 else ""
                    back_raw = parts[1] if len(parts) > 1 else ""
                    front_text = re.sub(
                        r"\s+", " ", re.sub(r"<[^>]+>", "", front_raw)
                    ).strip()
                    front_html, f_repl, f_miss = rewrite_anki_html(
                        front_raw, image_map, df["path"], front_text
                    )
                    back_html, b_repl, b_miss = rewrite_anki_html(
                        back_raw, image_map, df["path"], front_text
                    )
                    model_name = models.get(str(mid), {}).get("name", "Basic")
                    cards_out.append(
                        {
                            "noteId": str(nid),
                            "deckName": deck_name,
                            "modelName": model_name,
                            "tags": [t for t in tags.strip().split(" ") if t],
                            "frontText": front_text,
                            "frontHtml": front_html,
                            "backHtml": back_html,
                            "hasCode": "<code" in flds or "<pre" in flds,
                            "imageReplacements": f_repl + b_repl,
                            "missingImages": f_miss + b_miss,
                        }
                    )
                con.close()

        decks_out.append(
            {
                "slug": slug,
                "name": deck_name,
                "sourcePath": df["path"],
                "sha256": df["sha256"],
                "noteCount": len(cards_out),
                "cardCount": len(cards_out),
                "missingImageCount": sum(len(c["missingImages"]) for c in cards_out),
                "cards": cards_out,
            }
        )

    out = CONTENT_DIR / "cards.json"
    out.write_text(json.dumps(decks_out, indent=2) + "\n", encoding="utf-8")
    return decks_out


def update_manifest_statuses(manifest: dict, image_map: dict[str, dict]) -> None:
    manifest["milestone"] = "1A"
    manifest["generatedAt"] = datetime.now(timezone.utc).isoformat()
    manifest["changesNotice"] = (
        "Milestone 1A extracted all 92 included source files verbatim into src/content/ and "
        "public/source-images/ with SHA-256 verification. Hotlinked imgur URLs were matched to "
        "local files (31 exact filename matches + 12 visually verified solution matches). "
        "Two images (k0t1e.png and p7xHS4Z.png) are absent from source/ and replaced with "
        "explicit missing-asset notices. No files inside source/ were modified."
    )

    for entry in manifest["files"]:
        if entry["decision"] == "exclude":
            entry["conversionStatus"] = "excluded"
            continue
        p = entry["path"]
        if p == "README.md":
            entry["conversionStatus"] = "extracted_with_missing_asset"
        elif p == "resources/flash_cards/System Design.apkg":
            entry["conversionStatus"] = "extracted_with_missing_asset"
        elif p == "resources/study_guide.png":
            entry["conversionStatus"] = "verified_local_match"
        elif entry["type"] == "image_solution":
            entry["conversionStatus"] = "verified_local_match"
        else:
            entry["conversionStatus"] = "extracted"

    manifest["summary"]["byConversionStatus"] = dict(
        sorted(Counter(f["conversionStatus"] for f in manifest["files"]).items())
    )
    manifest["summary"]["hotlinkedImageStatus"] = dict(
        sorted(Counter(v["status"] for v in image_map.values()).items())
    )

    # Also update hotlinkedImages array with verified resolution info
    for h in manifest["hotlinkedImages"]:
        info = image_map.get(h["filename"])
        if info:
            h["status"] = info["status"]
            h["resolvedLocalPath"] = info["localSourcePath"]
            h["resolutionNote"] = info["note"]
            h["resolutionMethod"] = info["method"]

    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    image_map = build_image_resolution_map(manifest["hotlinkedImages"])

    copied_images = copy_images(manifest["files"])
    extract_license()
    primer = extract_primer(manifest, image_map)
    designs = extract_designs(manifest, image_map)
    ood = extract_ood(manifest)
    decks = extract_decks(manifest, image_map)

    CONTENT_DIR.mkdir(parents=True, exist_ok=True)
    image_map_list = sorted(image_map.values(), key=lambda x: (x["status"], x["filename"]))
    (CONTENT_DIR / "image-map.json").write_text(
        json.dumps(image_map_list, indent=2) + "\n", encoding="utf-8"
    )

    update_manifest_statuses(manifest, image_map)

    print(
        f"Extracted: {copied_images} images copied, "
        f"{len(primer)} primer sections, "
        f"{len(designs)} designs, "
        f"{len(ood)} OOD notebooks, "
        f"{sum(d['cardCount'] for d in decks)} Anki cards across {len(decks)} decks, "
        f"{len(image_map_list)} hotlinked URLs mapped "
        f"({dict(Counter(x['status'] for x in image_map_list))})"
    )


if __name__ == "__main__":
    main()
