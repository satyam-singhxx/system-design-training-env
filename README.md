# System Design Interview Training Environment

An offline-first, client-side web app built with React, strict TypeScript, Vite, and React Flow for studying and practicing system design interviews.

## Attribution & License

- **Upstream content:** [The System Design Primer](https://github.com/donnemartin/system-design-primer) by **Donne Martin**
- **License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)
- **Source clone:** Stored read-only in `source/` (ignored by git) and never modified.
- **Content layers:** Every screen separates **Original Repo Text**, **My Explanations**, and **Exercises**.

## Setup & Commands

```bash
# 1. Clone the upstream source (if not already present)
git clone https://github.com/donnemartin/system-design-primer.git source

# 2. Install dependencies
npm install

# 3. Start the local dev server
npm run dev

# 4. Run typecheck and production build
npm run build

# 5. Preview the production build
npm run preview
```

## Verification & Content Pipeline

```bash
# Regenerate audit manifest from source/
npm run audit

# Extract verbatim content and verify local images into src/content/ and public/source-images/
npm run extract

# Validate manifest against source/ (file coverage, SHA-256, clean source/ tree)
npm run test:audit

# Validate extracted content against manifest (code, tables, notebooks, Anki decks, 0 external <img>)
npm run test:content

# Run unit tests (search, SM-2, schema v3 export/import & migrations, simulation engine, mission solvability proofs, interview scenarios)
npm test
```

## Documentation

- `PLAN.md` — architecture, audit findings, milestones, and known gaps.
- `SIMULATION_SPEC.md` — deterministic simulation engine parameters, routing rules, formulas, and mission specs.
