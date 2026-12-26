import { describe, expect, it } from 'vitest';
import {
  ankiDecks,
  buildSearchIndex,
  designs,
  oodNotebooks,
  primerSections,
  validCourseIds,
} from '../courseData';
import {
  buildExportJson,
  CORRUPT_BACKUP_KEY,
  createEmptyProgress,
  loadProgressWithWarning,
  MAX_IMPORT_BYTES,
  migrateLegacyLocalStorageData,
  PROGRESS_STORAGE_KEY,
  saveProgressToStorage,
  toggleCompletion,
  validateProgressImport,
} from '../progress';
import { highlightParts, searchDocuments, stripMarkupForSearch } from '../search';
import { EIGHT_WEEK_PLAN } from '../studyPlan';
import { LEARNING_GUIDES, TOTAL_QUIZ_QUESTIONS } from '../learning';
import { parseDesignSolution } from '../designParser';
import { DESIGN_PRACTICE_META } from '../designPracticeMeta';
import {
  buildAiGradingPrompt,
  formatArchitectureDiagram,
  INTERVIEW_SCENARIOS,
} from '../interviewScenarios';
import {
  formatIntervalLabel,
  getSm2Bucket,
  isCardDue,
  previewNextIntervals,
  reviewSm2Card,
  SM2_MIN_EASE,
} from '../sm2';

describe('full-text search engine', () => {
  const docs = buildSearchIndex();

  it('indexes topics, designs, code, notebooks, and flashcards', () => {
    const cats = new Set(docs.map((d) => d.category));
    expect(cats).toEqual(new Set(['topic', 'design', 'code', 'notebook', 'card']));
    expect(docs.filter((d) => d.category === 'topic')).toHaveLength(29);
    expect(docs.filter((d) => d.category === 'design')).toHaveLength(8);
    expect(docs.filter((d) => d.category === 'notebook')).toHaveLength(6);
    expect(docs.filter((d) => d.category === 'code')).toHaveLength(14);
    expect(docs.filter((d) => d.category === 'card')).toHaveLength(56);
  });

  it('finds Primer topics by keyword and prioritizes title matches', () => {
    const res = searchDocuments(docs, 'sharding', 'topic');
    expect(res.length).toBeGreaterThan(0);
    expect(res[0]?.doc.target).toEqual({ view: 'primer', id: 'database' });
  });

  it('finds Python code symbols in companion files', () => {
    const res = searchDocuments(docs, 'class LinkedList', 'code');
    expect(res.length).toBeGreaterThan(0);
    expect(res.some((r) => r.doc.title === 'lru_cache.py')).toBe(true);
  });

  it('finds Anki-only card content such as HATEOAS', () => {
    const res = searchDocuments(docs, 'HATEOAS', 'card');
    expect(res.length).toBeGreaterThan(0);
    expect(res[0]?.doc.title).toContain('HATEOAS');
  });

  it('returns empty list for blank queries and highlights matched tokens', () => {
    expect(searchDocuments(docs, '   ')).toEqual([]);
    const parts = highlightParts('Master-slave replication and sharding', 'sharding');
    expect(parts.some((p) => p.match && p.text.toLowerCase() === 'sharding')).toBe(true);
  });
});

describe('versioned progress export/import validation', () => {
  it('round-trips a valid schemaVersion 3 export including practice, missions, and interviews', () => {
    let state = createEmptyProgress('dark');
    state = toggleCompletion(state, 'primer', 'database');
    state = toggleCompletion(state, 'designs', 'pastebin');
    state = toggleCompletion(state, 'ood', 'lru_cache');
    const firstCard = ankiDecks[0]?.cards[0]?.noteId;
    expect(firstCard).toBeTruthy();
    state = toggleCompletion(state, 'cards', firstCard!);
    state.quizResults['database'] = {
      answers: [1, 1, 3],
      score: 3,
      total: 3,
      completedAt: '2026-01-01T00:00:00.000Z',
    };
    state.sm2[firstCard!] = reviewSm2Card(undefined, 4, new Date('2026-01-01T00:00:00.000Z'));
    state.practice['pastebin'] = {
      notes: { requirements: 'Read-heavy 10:1', architecture: 'CDN -> LB -> App' },
      estimates: { qps: '400 r/s', storage: '12 GB/mo', bandwidth: '0.5 MB/s' },
      rubricChecks: [true, true, true, false, true, false],
    };
    state.missionsPassed = [1, 3, 5];
    state.interviews = [
      {
        scenarioId: 'int-pastebin',
        title: 'Design Pastebin.com (or Bit.ly)',
        level: 'beginner',
        score: 4,
        total: 6,
        rubricChecks: [true, true, true, true, false, false],
        missedRubric: ['Failure recovery', 'Security'],
        completedAt: '2026-01-02T00:00:00.000Z',
      },
    ];

    const exported = buildExportJson(state);
    const check = validateProgressImport(exported, validCourseIds);
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
    expect(check.warnings).toEqual([]);
    expect(check.data?.schemaVersion).toBe(3);
    expect(check.data?.theme).toBe('dark');
    expect(check.data?.completed.primer).toEqual(['database']);
    expect(check.data?.quizResults['database']?.score).toBe(3);
    expect(check.data?.sm2[firstCard!]?.intervalDays).toBe(1);
    expect(check.data?.practice['pastebin']?.estimates.qps).toBe('400 r/s');
    expect(check.data?.practice['pastebin']?.rubricChecks).toEqual([true, true, true, false, true, false]);
    expect(check.data?.missionsPassed).toEqual([1, 3, 5]);
    expect(check.data?.interviews).toHaveLength(1);
    expect(check.data?.interviews[0]?.score).toBe(4);
  });

  it('migrates valid schemaVersion 2 backups cleanly to schemaVersion 3 without data loss', () => {
    const firstCard = ankiDecks[0]?.cards[0]?.noteId!;
    const check = validateProgressImport(
      JSON.stringify({
        schemaVersion: 2,
        updatedAt: '2026-01-01T00:00:00.000Z',
        theme: 'dark',
        completed: { primer: ['cache'], designs: ['mint'], ood: [], cards: [firstCard] },
        quizResults: {
          cache: { answers: [1, 1, 1], score: 3, total: 3, completedAt: '2026-01-01T00:00:00.000Z' },
        },
        sm2: {
          [firstCard]: {
            repetitions: 1,
            intervalDays: 1,
            easeFactor: 2.5,
            dueAt: '2026-01-02T00:00:00.000Z',
            lastReviewedAt: '2026-01-01T00:00:00.000Z',
            lastQuality: 4,
          },
        },
        lastVisited: null,
      }),
      validCourseIds
    );
    expect(check.ok).toBe(true);
    expect(check.data?.schemaVersion).toBe(3);
    expect(check.warnings.some((w) => w.includes('schemaVersion 2'))).toBe(true);
    expect(check.data?.completed.primer).toEqual(['cache']);
    expect(check.data?.quizResults['cache']?.score).toBe(3);
    expect(check.data?.sm2[firstCard]?.intervalDays).toBe(1);
    expect(check.data?.practice).toEqual({});
    expect(check.data?.missionsPassed).toEqual([]);
    expect(check.data?.interviews).toEqual([]);
  });

  it('migrates valid schemaVersion 1 backups cleanly to schemaVersion 3', () => {
    const check = validateProgressImport(
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        theme: 'light',
        completed: { primer: ['cache'], designs: [], ood: [], cards: [] },
        lastVisited: null,
      }),
      validCourseIds
    );
    expect(check.ok).toBe(true);
    expect(check.data?.schemaVersion).toBe(3);
    expect(check.warnings.some((w) => w.includes('schemaVersion 1'))).toBe(true);
    expect(check.data?.completed.primer).toEqual(['cache']);
    expect(check.data?.quizResults).toEqual({});
    expect(check.data?.sm2).toEqual({});
  });

  it('migrates legacy localStorage keys (practice, missions, interviews) without data loss', () => {
    const base = createEmptyProgress('light');
    const migrated = migrateLegacyLocalStorageData(
      base,
      {
        practice: JSON.stringify({
          twitter: {
            notes: { requirements: 'Fan-out' },
            estimates: { qps: '5k', storage: '1 TB', bandwidth: '10 MB/s' },
            rubricChecks: [true, false, true, false, false, false],
          },
        }),
        missions: JSON.stringify([4, 2, 4]),
        interviews: JSON.stringify([
          {
            scenarioId: 'int-payments',
            title: 'High-Throughput Order & Payment Pipeline',
            level: 'timed',
            score: 5,
            total: 6,
            rubricChecks: [true, true, true, true, true, false],
            missedRubric: ['Security'],
            completedAt: '2026-01-03T00:00:00.000Z',
          },
        ]),
      },
      validCourseIds
    );
    expect(migrated.migrated).toBe(true);
    expect(migrated.state.schemaVersion).toBe(3);
    expect(migrated.state.practice['twitter']?.notes['requirements']).toBe('Fan-out');
    expect(migrated.state.missionsPassed).toEqual([2, 4]);
    expect(migrated.state.interviews[0]?.scenarioId).toBe('int-payments');
  });

  it('rejects invalid JSON, unsupported schemaVersion, bad theme, and oversized files', () => {
    expect(validateProgressImport('{bad json', validCourseIds).ok).toBe(false);
    expect(validateProgressImport('[]', validCourseIds).ok).toBe(false);
    expect(
      validateProgressImport(
        JSON.stringify({
          schemaVersion: 99,
          updatedAt: '2026-01-01T00:00:00.000Z',
          theme: 'light',
          completed: { primer: [], designs: [], ood: [], cards: [] },
        }),
        validCourseIds
      ).ok
    ).toBe(false);
    expect(
      validateProgressImport(
        JSON.stringify({
          schemaVersion: 3,
          updatedAt: 'not-a-date',
          theme: 'neon',
          completed: { primer: [123], designs: [], ood: [], cards: [] },
        }),
        validCourseIds
      ).errors.length
    ).toBeGreaterThanOrEqual(3);
    expect(
      validateProgressImport('x'.repeat(MAX_IMPORT_BYTES + 10), validCourseIds).ok
    ).toBe(false);
  });

  it('warns and drops unknown IDs while preserving valid IDs', () => {
    const check = validateProgressImport(
      JSON.stringify({
        schemaVersion: 3,
        updatedAt: '2026-01-01T00:00:00.000Z',
        theme: 'light',
        completed: {
          primer: ['database', 'ghost-topic'],
          designs: [],
          ood: [],
          cards: [],
        },
        missionsPassed: [1, 99],
        lastVisited: null,
      }),
      validCourseIds
    );
    expect(check.ok).toBe(true);
    expect(check.warnings).toHaveLength(2);
    expect(check.data?.completed.primer).toEqual(['database']);
    expect(check.data?.missionsPassed).toEqual([1]);
  });

  it('round-trips lastVisited including primer tab and rejects invalid tab values', () => {
    const state = createEmptyProgress('light');
    state.lastVisited = { view: 'primer', id: 'cache', tab: 'explain' };
    const check = validateProgressImport(buildExportJson(state), validCourseIds);
    expect(check.ok).toBe(true);
    expect(check.data?.lastVisited).toEqual({ view: 'primer', id: 'cache', tab: 'explain' });

    const bad = validateProgressImport(
      JSON.stringify({
        schemaVersion: 3,
        updatedAt: '2026-01-01T00:00:00.000Z',
        theme: 'light',
        completed: { primer: [], designs: [], ood: [], cards: [] },
        lastVisited: { view: 'primer', id: 'cache', tab: 'bogus' },
      }),
      validCourseIds
    );
    expect(bad.ok).toBe(false);
    expect(bad.errors.some((e) => e.includes('lastVisited.tab'))).toBe(true);
  });

  it('salvages valid fields and backs up raw data instead of wiping localStorage on partial corruption', () => {
    const map = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => {
          map.set(k, v);
        },
        removeItem: (k: string) => {
          map.delete(k);
        },
      },
    };
    try {
      const corruptRaw = JSON.stringify({
        schemaVersion: 3,
        updatedAt: '2026-01-02T00:00:00.000Z',
        theme: 'dark',
        completed: { primer: ['cache', 42], designs: ['pastebin'], ood: [], cards: [] },
        missionsPassed: [1, 3],
        interviews: [{ bad: true }],
        lastVisited: { view: 'primer', id: 'cache', tab: 'quiz' },
      });
      map.set(PROGRESS_STORAGE_KEY, corruptRaw);

      const loaded = loadProgressWithWarning(validCourseIds, 'light');
      expect(loaded.warning).toBeTruthy();
      expect(loaded.skipInitialSave).toBe(false);
      expect(map.get(CORRUPT_BACKUP_KEY)).toBe(corruptRaw);
      expect(loaded.state.theme).toBe('dark');
      expect(loaded.state.completed.primer).toEqual(['cache']);
      expect(loaded.state.completed.designs).toEqual(['pastebin']);
      expect(loaded.state.missionsPassed).toEqual([1, 3]);
      expect(loaded.state.lastVisited).toEqual({ view: 'primer', id: 'cache', tab: 'quiz' });

      // Completely unparseable JSON must not overwrite sdt-progress-v1 on mount
      map.set(PROGRESS_STORAGE_KEY, '{corrupt-json');
      const unparseable = loadProgressWithWarning(validCourseIds, 'light');
      expect(unparseable.skipInitialSave).toBe(true);
      expect(unparseable.warning).toBeTruthy();
      expect(map.get(CORRUPT_BACKUP_KEY)).toBe('{corrupt-json');

      // Full round-trip save + load preserves everything
      saveProgressToStorage(loaded.state);
      const reloaded = loadProgressWithWarning(validCourseIds, 'light');
      expect(reloaded.warning).toBeNull();
      expect(reloaded.state.lastVisited).toEqual({ view: 'primer', id: 'cache', tab: 'quiz' });
      expect(reloaded.state.completed.designs).toEqual(['pastebin']);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});

describe('SM-2 spaced repetition scheduler', () => {
  const t0 = new Date('2026-01-01T12:00:00.000Z');

  it('follows SM-2 progression 1d -> 6d -> interval * EF on Good (q=4)', () => {
    const r1 = reviewSm2Card(undefined, 4, t0);
    expect(r1.repetitions).toBe(1);
    expect(r1.intervalDays).toBe(1);
    expect(isCardDue(r1, t0)).toBe(false);
    expect(isCardDue(r1, new Date(t0.getTime() + 2 * 86400_000))).toBe(true);

    const r2 = reviewSm2Card(r1, 4, new Date(r1.dueAt));
    expect(r2.repetitions).toBe(2);
    expect(r2.intervalDays).toBe(6);

    const r3 = reviewSm2Card(r2, 4, new Date(r2.dueAt));
    expect(r3.repetitions).toBe(3);
    expect(r3.intervalDays).toBe(Math.round(6 * r3.easeFactor));
  });

  it('resets repetitions on Again (q=1) and respects minimum ease factor 1.3', () => {
    let s = reviewSm2Card(undefined, 4, t0);
    s = reviewSm2Card(s, 4, t0);
    expect(s.repetitions).toBe(2);
    const lapsed = reviewSm2Card(s, 1, t0);
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(1);

    let low = lapsed;
    for (let i = 0; i < 15; i++) {
      low = reviewSm2Card(low, 1, t0);
    }
    expect(low.easeFactor).toBe(SM2_MIN_EASE);
  });

  it('previews intervals, formats labels, and buckets mastered cards >= 21d', () => {
    const p = previewNextIntervals(undefined, t0);
    expect(p[1]).toBe(1);
    expect(p[4]).toBe(1);
    expect(p[5]).toBe(4);
    expect(formatIntervalLabel(30)).toBe('1mo');
    const mastered = {
      repetitions: 4,
      intervalDays: 25,
      easeFactor: 2.5,
      dueAt: new Date(t0.getTime() + 25 * 86400_000).toISOString(),
      lastReviewedAt: t0.toISOString(),
      lastQuality: 5 as const,
    };
    expect(getSm2Bucket(mastered, t0)).toBe('mastered');
  });
});

describe('Milestone 1C learning guides & search snippet polish', () => {
  it('covers 17 valid Primer topics with 3 valid quiz questions each (51 total)', () => {
    expect(LEARNING_GUIDES).toHaveLength(17);
    expect(TOTAL_QUIZ_QUESTIONS).toBe(51);
    for (const g of LEARNING_GUIDES) {
      expect(validCourseIds.primer.has(g.topicId)).toBe(true);
      expect(g.quiz).toHaveLength(3);
      for (const q of g.quiz) {
        expect(q.options).toHaveLength(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThanOrEqual(3);
      }
    }
  });

  it('unwraps markdown link syntax in search snippets', () => {
    const cleaned = stripMarkupForSearch(
      'See [Sharding](https://github.com/donnemartin/system-design-primer#sharding) now.'
    );
    expect(cleaned).toBe('See Sharding now.');
    expect(cleaned).not.toContain('https://');
  });
});

describe('Milestone 1D design practice parser & metadata', () => {
  it('parses all 8 design solutions into 5 non-empty verbatim sections', () => {
    for (const d of designs) {
      const parsed = parseDesignSolution(d.markdown, d.title);
      expect(parsed.requirements.length).toBeGreaterThan(50);
      expect(parsed.estimates.length).toBeGreaterThan(20);
      expect(parsed.architecture.length).toBeGreaterThan(20);
      expect(parsed.deepDives.length).toBeGreaterThan(50);
      expect(parsed.scalingAndFailures.length).toBeGreaterThan(50);
      // Confirm no solution text disappears inside the 5 slices
      expect(parsed.estimates).toContain('Calculate usage');
      expect(parsed.architecture).toContain('Step 2');
      expect(parsed.deepDives).toContain('Step 3');
      expect(parsed.scalingAndFailures).toContain('Step 4');
    }
  });

  it('provides hints, failure drills, and 6-item rubrics for all 8 design problems', () => {
    for (const d of designs) {
      const meta = DESIGN_PRACTICE_META[d.slug];
      expect(meta).toBeDefined();
      expect(meta!.hints.requirements.length).toBeGreaterThan(0);
      expect(meta!.hints.estimates.length).toBeGreaterThan(0);
      expect(meta!.hints.architecture.length).toBeGreaterThan(0);
      expect(meta!.hints.deepDives.length).toBeGreaterThan(0);
      expect(meta!.hints.failures.length).toBeGreaterThan(0);
      expect(meta!.failureDrills.length).toBeGreaterThan(0);
      expect(meta!.rubric).toHaveLength(6);
    }
  });
});

describe('Milestone 4 interview scenarios & AI grading prompt', () => {
  it('covers all 8 primer design problems and explicitly labels custom exercises', () => {
    const levels = new Set(INTERVIEW_SCENARIOS.map((s) => s.level));
    expect(levels).toEqual(new Set(['beginner', 'intermediate', 'timed']));
    const coveredSlugs = new Set(
      INTERVIEW_SCENARIOS.filter((s) => s.sourceOrigin === 'primer').map((s) => s.primerSlug)
    );
    for (const d of designs) {
      expect(coveredSlugs.has(d.slug)).toBe(true);
    }
    const customs = INTERVIEW_SCENARIOS.filter((s) => s.sourceOrigin === 'custom_exercise');
    expect(customs.length).toBeGreaterThanOrEqual(1);
    expect(customs.some((s) => s.id === 'int-payments')).toBe(true);
    for (const sc of INTERVIEW_SCENARIOS) {
      expect(sc.steps.some((st) => st.kind === 'requirement_change')).toBe(true);
      expect(sc.steps.some((st) => st.kind === 'failure_injection')).toBe(true);
      expect(sc.rubric).toHaveLength(6);
      for (const tid of sc.relatedTopicIds) {
        expect(validCourseIds.primer.has(tid)).toBe(true);
      }
    }
  });

  it('builds a complete AI grading prompt with question, answer, diagram, and rubric', () => {
    const sc = INTERVIEW_SCENARIOS[0]!;
    const prompt = buildAiGradingPrompt({
      scenario: sc,
      elapsedLabel: 'Untimed (05:12 elapsed)',
      answers: { [sc.steps[0]!.id]: 'Read-heavy 10:1, ~400 reads/s, ~40 writes/s.' },
      choices: { [sc.steps[1]!.id]: sc.steps[1]!.choices![1]!.id },
      components: ['Client', 'CDN', 'App Servers', 'Primary DB (SQL)'],
      customDiagram: 'Client -> CDN -> App -> SQL',
      rubricChecks: [true, true, false, false, false, false],
    });
    expect(prompt).toContain(sc.title);
    expect(prompt).toContain('Read-heavy 10:1');
    expect(prompt).toContain('Client -> CDN -> App -> SQL');
    expect(prompt).toContain('Self-Score Rubric (2/6)');
    expect(prompt).toContain('- [x]');
    expect(prompt).toContain('- [ ]');
    expect(formatArchitectureDiagram(['Client', 'CDN'], '')).toContain('Client -> CDN');
  });
});

describe('8-week study plan & internal links integrity', () => {
  it('references only real extracted items in every week', () => {
    const deckSlugs = new Set(ankiDecks.map((d) => d.slug));
    expect(EIGHT_WEEK_PLAN).toHaveLength(8);
    for (const week of EIGHT_WEEK_PLAN) {
      expect(week.items.length).toBeGreaterThan(0);
      for (const item of week.items) {
        if (item.bucket === 'primer') expect(validCourseIds.primer.has(item.id)).toBe(true);
        else if (item.bucket === 'designs') expect(validCourseIds.designs.has(item.id)).toBe(true);
        else if (item.bucket === 'ood') expect(validCourseIds.ood.has(item.id)).toBe(true);
        else expect(deckSlugs.has(item.deckSlug)).toBe(true);
      }
    }
    expect(designs).toHaveLength(8);
    expect(oodNotebooks).toHaveLength(6);
  });

  it('normalizes GitHub triple-hyphen anchors to extracted primer headings', () => {
    const allNormalized = new Set<string>();
    for (const sec of primerSections) {
      allNormalized.add(sec.id.toLowerCase().replace(/-+/g, '-'));
      for (const a of sec.anchors) {
        allNormalized.add(a.toLowerCase().replace(/-+/g, '-'));
      }
    }
    expect(allNormalized.has('cp---consistency-and-partition-tolerance'.replace(/-+/g, '-'))).toBe(
      true
    );
    expect(allNormalized.has('ap---availability-and-partition-tolerance'.replace(/-+/g, '-'))).toBe(
      true
    );
  });
});
