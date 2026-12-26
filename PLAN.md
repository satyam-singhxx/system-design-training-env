# System Design Interview Training Environment — Plan

## Attribution & License

- **Upstream source:** [The System Design Primer](https://github.com/donnemartin/system-design-primer) by **Donne Martin**
- **License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)
- **Source location:** Local read-only clone at `source/` (commit `ae9bbd7b02d90b9866215de185217d33f39ab733`, 2026-03-20: *"Fix link for UDP vs TCP (#1153)"*). Never modified.
- **Statement of changes (Final Fix Pass):** Unified all saved state (completions, quizzes, SM-2, practice drafts, passed missions, interview attempts, theme) into `schemaVersion: 3` export/import with lossless migration from `v1`/`v2` files and legacy `localStorage` keys (`sdt-practice-v1`, `sdt-missions-v1`, `sdt-interviews-v1`). Adjusted Mission 3 starter (`0` replicas instead of `1`) so cache flush fails clearly at `33.00%` peak errors (up from `1.50%`) while passing at `0.00%` with Request Coalescing ON. Added interview scenarios for all 5 remaining Primer design problems (`mint`, `social_graph`, `query_cache`, `sales_rank`, `scaling_aws`) and explicitly labeled `High-Throughput Order & Payment Pipeline` as a custom exercise. Added `README.md` and `.gitignore` and initialized git commit. No files inside `source/` were modified.

## Rules & Three-Layer Content Policy

Every learning screen in Milestones 1A–4 will visibly label its three distinct content layers:

1. **Original Repo Text** — Verbatim content extracted from `donnemartin/system-design-primer` (CC BY 4.0), linked to its exact file path in `source/`. Never silently omitted or summarized.
2. **My Explanations** — Plain-language explanations, real-world examples, trade-offs, and interview phrasing authored specifically for this training environment.
3. **Exercises** — Quizzes, SM-2 flashcard reviews, step-by-step design practice prompts, simulation missions, and interview-mode scenarios.

Operational rules:
- One milestone at a time. Run, test, verify desktop and mobile in a browser with screenshots, list failures and gaps, then **STOP for approval**.
- No placeholder buttons, no stub actions, no fake metrics.
- No external images or external fonts (system font stack only).
- Keep the simulation engine strictly separate from the UI (pure TypeScript module).
- Maintain **only two planning/spec docs** (`PLAN.md` and `SIMULATION_SPEC.md`) plus `README.md` (run instructions requested in final pass).

## Tech Stack

- **UI:** React 19 + strict TypeScript + Vite
- **Diagram Canvas (Milestone 2+):** React Flow (deferred until Milestone 2 to avoid unused dependencies)
- **Persistence:** Client-side `localStorage` + versioned JSON export/import validated on import (zero backend)
- **Code Execution:** None (static display only)
- **Audit Script:** Python 3 standard library (`scripts/audit_source.py` — zero external packages)

## Milestone 0 Audit Summary

All numbers below come directly from `audit/manifest.json` (generated from `source/`):

- **Total non-`.git` files in `source/`:** 139 files (13,584,837 bytes / ~13.0 MB)
- **Included:** 92 files
  - `README.md` (1 primary English markdown, 1,839 lines, 29 `##` sections, 9 code fences, 129 markdown table rows)
  - `LICENSE.txt` (1 license notice)
  - `solutions/system_design/*/README.md` (8 English worked solutions: mint, pastebin, query_cache, sales_rank, scaling_aws, social_graph, twitter, web_crawler)
  - `solutions/system_design/*/*.py` (8 non-empty companion Python snippet/MapReduce files)
  - `solutions/object_oriented_design/*/*.ipynb` (6 notebooks: call_center, deck_of_cards, hash_table/hash_map, lru_cache, online_chat, parking_lot — each has 4 markdown cells, 1 code cell, and 1 saved `stream` output)
  - `solutions/object_oriented_design/*/*.py` (6 companion Python source files)
  - `resources/flash_cards/*.apkg` (3 Anki SQLite decks, 56 total notes / 56 cards, 0 embedded media files):
    - `System Design.apkg`: 42 notes / 42 cards
    - `System Design Exercises.apkg`: 8 notes / 8 cards
    - `OO Design.apkg`: 6 notes / 6 cards
  - `images/*` (36 raster diagrams referenced by `README.md`)
  - `resources/study_guide.png` (1 PNG, 1128x906 — same dimensions as `images/OfVllex.png`, flagged for visual verification)
  - `solutions/system_design/*/*.png` (22 local solution PNGs, flagged for visual matching against imgur URLs)
- **Excluded:** 47 files
  - 11 non-English translations (`README-ja.md`, `README-zh-Hans.md`, `README-zh-TW.md`, 8 `solutions/system_design/*/README-zh-Hans.md`)
  - 17 proprietary OmniGraffle `.graffle` archives (gzip XML; rendered PNG exports exist for all non-template diagrams)
  - 12 empty 0-byte `__init__.py` package marker files
  - 7 repo maintenance/build metadata files (`CONTRIBUTING.md`, `TRANSLATIONS.md`, `epub-metadata.yaml`, `generate-epub.sh`, `.gitattributes`, `.gitignore`, `.github/PULL_REQUEST_TEMPLATE.md`)
- **Hotlinked images audit (45 unique decoded URLs across MD + `.apkg`):**
  - 31 exact filename matches in `source/images/`
  - 12 solution imgur URLs requiring visual verification against local `solutions/system_design/*/*.png`
  - **2 missing locally:**
    - `http://i.imgur.com/k0t1e.png` (referenced via GitHub camo proxy in `README.md` line 1639 under *Latency numbers visualized*, and in `System Design.apkg`)
    - `http://i.imgur.com/p7xHS4Z.png` (referenced in `System Design.apkg` card *Reverse proxy (web server)*; `README.md` uses local `images/n41Azff.png` for that topic)
- **Duplicate image binaries:** 0 (all 59 image files have distinct SHA-256 digests).

## Known Gaps & Items Requiring Attention in Milestone 1A

1. **Missing hotlinked image `k0t1e.png`:** Cannot be loaded offline from `source/`. Because external images are forbidden, Milestone 1A must report it honestly and show an explicit missing-asset notice (linking back to the original source citation) rather than substituting a fake or external image.
2. **Missing hotlinked image `p7xHS4Z.png`:** Referenced only in `System Design.apkg` for *Reverse proxy (web server)*. In Milestone 1A, visually confirm whether `images/n41Azff.png` is an equivalent replacement or keep it flagged as missing from the deck.
3. **12 unverified solution imgur URLs:** Local PNGs exist in each solution directory (2 PNGs each for 7 solutions; 8 PNGs for `scaling_aws` vs 6 imgur refs in `scaling_aws/README.md`). Must be visually checked in Milestone 1A before replacing URLs.
4. **`resources/study_guide.png` vs `images/OfVllex.png`:** Identical dimensions (`1128x906`) but different SHA-256 bytes (171,187 B vs 170,685 B). Visually compare in Milestone 1A.
5. **`b4YtAEN.png` in `README.md`:** Banner for Donne Martin's sister repo (`interactive-coding-challenges`); included faithfully for source fidelity.
6. **Extra cards in `System Design.apkg`:** Contains cards `MD5`, `Base 62`, and `What is HATEOAS?`, which are not top-level headings in `README.md`. Preserve them as distinct Anki cards in Milestone 1A/1C.
7. **Attached reference archive (`System_Design_Interview_Course.zip`):** Present in the conversation upload as a separate earlier static prototype. Not part of `source/`, not included in `audit/manifest.json`, and not mixed into source extraction.
8. **Root path convention:** The workspace uses `source/` inside the project folder (`/Users/satyamsinghxx/Desktop/System Design cource/source`), not macOS filesystem root `/source`.

## Milestone 1A Verification Status

- **Extraction script:** `scripts/extract_content.py` (`npm run extract`)
- **Validation scripts:** `scripts/validate_content.py` (`npm run test:content`) & `scripts/validate_manifest.py` (`npm run test:audit`)
- **Extracted outputs:**
  - `public/source-images/` — 59 images copied byte-for-byte (SHA-256 verified)
  - `src/content/primer.json` — 29 `README.md` sections verbatim (code blocks & table rows verified)
  - `src/content/designs.json` — 8 system design solutions + 8 companion `.py` files + extra local PNGs documented
  - `src/content/ood.json` — 6 OOD `.ipynb` notebooks (all markdown, code, and saved `stream` outputs verbatim) + 6 companion `.py` files
  - `src/content/cards.json` — 3 Anki decks (56 notes / 56 cards verbatim from SQLite)
  - `src/content/image-map.json` — 45 hotlinked URLs mapped (31 exact filename match, 12 visually verified match, 2 missing locally)
  - `src/content/meta/license.json` — verbatim `LICENSE.txt`
- **Visual matches confirmed in Milestone 1A:**
  - `resources/study_guide.png` visually matches `images/OfVllex.png` (different PNG encoding/SHA-256).
  - `scaling_aws_1..5.png` visually match Step 2, Users+, Users++, Users+++, Users++++ respectively; `images/jj3A5N8.png` visually matches `scaling_aws_7.png` (Users+++++). `scaling_aws_6.png` and `scaling_aws.png` are alternate/earlier variants retained in the Solutions view.
  - All 7 `*_basic.png` diagrams visually match Step 2 of their respective solution READMEs (`mint`, `pastebin`, `query_cache`, `sales_rank`, `social_graph`, `twitter`, `web_crawler`).
- **Missing images reported honestly:** `k0t1e.png` (`README.md:1639`, `System Design.apkg`) and `p7xHS4Z.png` (`System Design.apkg` Reverse proxy card).

## Milestones

- **Milestone 0 — Audit (Approved):** Read-only inspection, `audit/manifest.json`, `scripts/audit_source.py`, `PLAN.md`, `SIMULATION_SPEC.md`, and Audit Explorer UI.
- **Milestone 1A — Content Extraction (Approved):** Scripted verbatim extraction, manifest validation, visual verification of all 12 imgur-to-local solution mappings, missing-asset notices, source-file citations, internal link routing, Light/Dark theme toggle.
- **Milestone 1B — Course Shell (Approved):** Unified sidebar (responsive mobile drawer), `Cmd/Ctrl+K` full-text search across topics/designs/code/notebooks/cards, normalized internal links, live completion progress, 8-week study plan (labeled under *My Explanations*), versioned JSON export/import (`schemaVersion: 1`), Vitest unit tests, and slimmed `cards.json`.
- **Milestone 1C — Learning Layer (Approved):** Per core topic (17 topics: approach + 15 technical + appendix): plain explanation, real example, trade-offs, interview phrasing (`My Explanations`), and 3-question quiz (`Exercises`, 51 total). Full SM-2 flashcard review trainer over all 56 extracted Anki cards. Backup upgraded to `schemaVersion: 2` with automatic `v1` migration.
- **Milestone 1D — Design Practice (Approved):** All 8 system design problems open in Practice Mode with solution hidden by default, 40-minute countdown timer, progressive hints, persistent scratchpads, stepwise verbatim reveal (`Requirements`, `Estimates`, `Architecture`, `Deep Dives`, `Failures`, `Rubric`), spoiler-gated Full Original Solution tab, and inline markdown polish in `TopicLearningPanel`.
- **Milestone 2 — Playground (Approved):** React Flow interactive architecture sandbox backed by a pure TypeScript fixed-timestep simulation engine (`src/simulation/`) implementing all rules in `SIMULATION_SPEC.md`, unit-tested (10 simulation tests), with mobile tap-to-add/connect, pinch zoom, bottom config panel, and keyboard accessibility.
- **Milestone 3 — Missions (Approved):** 5 prediction-first engineering missions with Request Coalescing, Sync Replication, Replica Lag (`0.1 / (1 - min(util, 0.95))`), `crashPrimary()` write-loss tracking, and automated Vitest proofs proving all 5 are solvable. Both M2 polish items fixed.
- **Milestone 4 — Interview Mode (Current, awaiting approval):** Beginner (untimed), Intermediate (35m), and Timed Senior (40m) scripted interviews with one question at a time, trade-off choices, requirement changes, failure injections, rubric self-scoring, Copy-as-AI-grading-prompt button, live Weak Topics dashboard, and M3 mission tab label polish.
