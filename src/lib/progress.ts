import type { Sm2CardState, Sm2Quality } from './sm2';
import type { SavedInterviewAttempt } from './interviewStore';

export type ThemeMode = 'light' | 'dark';

export interface CompletedSets {
  primer: string[];
  designs: string[];
  ood: string[];
  cards: string[];
}

export interface QuizTopicResult {
  answers: number[]; // selected option index per question (-1 if unanswered)
  score: number;
  total: number;
  completedAt: string;
}

export interface SavedDesignPractice {
  notes: Record<string, string>;
  estimates: {
    qps: string;
    storage: string;
    bandwidth: string;
  };
  rubricChecks: boolean[];
}

export type AppView =
  | 'overview'
  | 'plan'
  | 'review'
  | 'playground'
  | 'missions'
  | 'interview'
  | 'weak'
  | 'primer'
  | 'design'
  | 'ood'
  | 'cards'
  | 'images'
  | 'manifest'
  | 'backup';

export type PrimerTab = 'source' | 'explain' | 'quiz';

export interface LastVisited {
  view: AppView;
  id?: string;
  deckSlug?: string;
  tab?: PrimerTab;
}

export interface ProgressStateV3 {
  schemaVersion: 3;
  updatedAt: string;
  exportedAt?: string;
  theme: ThemeMode;
  completed: CompletedSets;
  quizResults: Record<string, QuizTopicResult>;
  sm2: Record<string, Sm2CardState>;
  practice: Record<string, SavedDesignPractice>;
  missionsPassed: number[];
  interviews: SavedInterviewAttempt[];
  lastVisited: LastVisited | null;
}

// Legacy aliases kept for minimal churn
export type ProgressStateV2 = ProgressStateV3;
export type ProgressStateV1 = ProgressStateV3;

export interface ValidCourseIds {
  primer: Set<string>;
  designs: Set<string>;
  ood: Set<string>;
  cards: Set<string>;
}

export interface ImportValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  data: ProgressStateV3 | null;
}

export const PROGRESS_STORAGE_KEY = 'sdt-progress-v1';
export const THEME_STORAGE_KEY = 'sdt-theme';
export const CORRUPT_BACKUP_KEY = 'sdt-progress-corrupt-backup';
export const LEGACY_PRACTICE_KEY = 'sdt-practice-v1';
export const LEGACY_MISSIONS_KEY = 'sdt-missions-v1';
export const LEGACY_INTERVIEWS_KEY = 'sdt-interviews-v1';
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB

const VALID_PRIMER_TABS = new Set<string>(['source', 'explain', 'quiz']);

const VALID_VIEWS = new Set<string>([
  'overview',
  'plan',
  'review',
  'playground',
  'missions',
  'interview',
  'weak',
  'primer',
  'design',
  'ood',
  'cards',
  'images',
  'manifest',
  'backup',
]);

const VALID_QUALITIES = new Set<number>([1, 3, 4, 5]);
const VALID_LEVELS = new Set<string>(['beginner', 'intermediate', 'timed']);
const VALID_MISSION_IDS = new Set<number>([1, 2, 3, 4, 5]);

export function createEmptyProgress(theme: ThemeMode = 'light'): ProgressStateV3 {
  return {
    schemaVersion: 3,
    updatedAt: new Date().toISOString(),
    theme,
    completed: {
      primer: [],
      designs: [],
      ood: [],
      cards: [],
    },
    quizResults: {},
    sm2: {},
    practice: {},
    missionsPassed: [],
    interviews: [],
    lastVisited: null,
  };
}

function dedupeSorted(items: string[]): string[] {
  return Array.from(new Set(items)).sort();
}

function dedupeSortedNumbers(items: number[]): number[] {
  return Array.from(new Set(items)).sort((a, b) => a - b);
}

export function toggleCompletion(
  state: ProgressStateV3,
  bucket: keyof CompletedSets,
  id: string
): ProgressStateV3 {
  const current = state.completed[bucket];
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : dedupeSorted([...current, id]);
  return {
    ...state,
    updatedAt: new Date().toISOString(),
    completed: {
      ...state.completed,
      [bucket]: next,
    },
  };
}

function sanitizePracticeMap(
  raw: unknown,
  validDesigns: Set<string>,
  errors: string[],
  warnings: string[]
): Record<string, SavedDesignPractice> {
  const out: Record<string, SavedDesignPractice> = {};
  if (raw === undefined) return out;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    errors.push('Field "practice" must be an object keyed by design slug.');
    return out;
  }
  for (const [slug, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!validDesigns.has(slug)) {
      warnings.push(`Ignored unknown practice design slug: "${slug}".`);
      continue;
    }
    if (typeof val !== 'object' || val === null || Array.isArray(val)) {
      errors.push(`practice.${slug} must be an object.`);
      continue;
    }
    const obj = val as Record<string, unknown>;
    const notes: Record<string, string> = {};
    if (obj['notes'] !== undefined) {
      if (typeof obj['notes'] !== 'object' || obj['notes'] === null || Array.isArray(obj['notes'])) {
        errors.push(`practice.${slug}.notes must be an object of strings.`);
        continue;
      }
      for (const [k, nv] of Object.entries(obj['notes'] as Record<string, unknown>)) {
        if (typeof nv !== 'string') {
          errors.push(`practice.${slug}.notes.${k} must be a string.`);
          break;
        }
        notes[k] = nv;
      }
    }
    const estRaw = obj['estimates'];
    let estimates = { qps: '', storage: '', bandwidth: '' };
    if (estRaw !== undefined) {
      if (typeof estRaw !== 'object' || estRaw === null || Array.isArray(estRaw)) {
        errors.push(`practice.${slug}.estimates must be an object.`);
        continue;
      }
      const e = estRaw as Record<string, unknown>;
      estimates = {
        qps: typeof e['qps'] === 'string' ? e['qps'] : '',
        storage: typeof e['storage'] === 'string' ? e['storage'] : '',
        bandwidth: typeof e['bandwidth'] === 'string' ? e['bandwidth'] : '',
      };
    }
    let rubricChecks: boolean[] = [];
    if (obj['rubricChecks'] !== undefined) {
      if (!Array.isArray(obj['rubricChecks']) || !obj['rubricChecks'].every((x) => typeof x === 'boolean')) {
        errors.push(`practice.${slug}.rubricChecks must be a boolean array.`);
        continue;
      }
      rubricChecks = obj['rubricChecks'] as boolean[];
    }
    out[slug] = { notes, estimates, rubricChecks };
  }
  return out;
}

function sanitizeMissions(
  raw: unknown,
  errors: string[],
  warnings: string[]
): number[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    errors.push('Field "missionsPassed" must be an array of mission IDs (1–5).');
    return [];
  }
  const kept: number[] = [];
  for (const item of raw) {
    if (typeof item !== 'number' || !Number.isInteger(item)) {
      errors.push('Field "missionsPassed" must contain only integer mission IDs.');
      break;
    }
    if (!VALID_MISSION_IDS.has(item)) {
      warnings.push(`Ignored unknown mission ID: ${item}.`);
    } else {
      kept.push(item);
    }
  }
  return dedupeSortedNumbers(kept);
}

function sanitizeInterviews(
  raw: unknown,
  errors: string[]
): SavedInterviewAttempt[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    errors.push('Field "interviews" must be an array.');
    return [];
  }
  const out: SavedInterviewAttempt[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      errors.push(`interviews[${i}] must be an object.`);
      continue;
    }
    const a = item as Record<string, unknown>;
    if (
      typeof a['scenarioId'] !== 'string' ||
      typeof a['title'] !== 'string' ||
      typeof a['level'] !== 'string' ||
      !VALID_LEVELS.has(a['level']) ||
      typeof a['score'] !== 'number' ||
      typeof a['total'] !== 'number' ||
      !Array.isArray(a['rubricChecks']) ||
      !a['rubricChecks'].every((x) => typeof x === 'boolean') ||
      !Array.isArray(a['missedRubric']) ||
      !a['missedRubric'].every((x) => typeof x === 'string') ||
      typeof a['completedAt'] !== 'string' ||
      Number.isNaN(Date.parse(a['completedAt']))
    ) {
      errors.push(`interviews[${i}] has invalid interview attempt fields.`);
      continue;
    }
    out.push({
      scenarioId: a['scenarioId'],
      title: a['title'],
      level: a['level'] as SavedInterviewAttempt['level'],
      score: a['score'],
      total: a['total'],
      rubricChecks: a['rubricChecks'] as boolean[],
      missedRubric: a['missedRubric'] as string[],
      completedAt: a['completedAt'],
    });
  }
  return out;
}

export function validateProgressImport(
  rawText: string,
  validIds: ValidCourseIds
): ImportValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (rawText.trim().length === 0) {
    return { ok: false, errors: ['Input is empty. Provide a JSON backup file.'], warnings, data: null };
  }
  if (rawText.length > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      errors: [`File exceeds maximum allowed size (${MAX_IMPORT_BYTES} bytes).`],
      warnings,
      data: null,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`],
      warnings,
      data: null,
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, errors: ['Top-level JSON value must be an object.'], warnings, data: null };
  }

  const obj = parsed as Record<string, unknown>;
  const ver = obj['schemaVersion'];

  if (ver !== 1 && ver !== 2 && ver !== 3) {
    errors.push(
      `Unsupported or missing schemaVersion: expected 1, 2, or 3, got ${JSON.stringify(ver)}.`
    );
  } else if (ver === 1) {
    warnings.push(
      'Migrated backup from schemaVersion 1 to schemaVersion 3 (empty quiz/SM-2/practice/missions/interviews initialized).'
    );
  } else if (ver === 2) {
    warnings.push(
      'Migrated backup from schemaVersion 2 to schemaVersion 3 (empty practice/missions/interviews initialized).'
    );
  }

  const updatedAtRaw = obj['updatedAt'];
  if (typeof updatedAtRaw !== 'string' || Number.isNaN(Date.parse(updatedAtRaw))) {
    errors.push('Field "updatedAt" must be a valid ISO-8601 date string.');
  }

  const themeRaw = obj['theme'];
  if (themeRaw !== 'light' && themeRaw !== 'dark') {
    errors.push(`Field "theme" must be "light" or "dark", got ${JSON.stringify(themeRaw)}.`);
  }

  const completedRaw = obj['completed'];
  const sanitizedCompleted: CompletedSets = {
    primer: [],
    designs: [],
    ood: [],
    cards: [],
  };

  if (typeof completedRaw !== 'object' || completedRaw === null || Array.isArray(completedRaw)) {
    errors.push('Field "completed" must be an object with primer, designs, ood, and cards arrays.');
  } else {
    const compObj = completedRaw as Record<string, unknown>;
    const buckets: Array<keyof CompletedSets> = ['primer', 'designs', 'ood', 'cards'];
    for (const bucket of buckets) {
      const arr = compObj[bucket];
      if (!Array.isArray(arr)) {
        errors.push(`Field "completed.${bucket}" must be an array of string IDs.`);
        continue;
      }
      const validSet = validIds[bucket];
      const kept: string[] = [];
      for (const item of arr) {
        if (typeof item !== 'string') {
          errors.push(`Field "completed.${bucket}" contains a non-string value.`);
          break;
        }
        if (!validSet.has(item)) {
          warnings.push(`Ignored unknown ID in completed.${bucket}: "${item}".`);
        } else {
          kept.push(item);
        }
      }
      sanitizedCompleted[bucket] = dedupeSorted(kept);
    }
  }

  const sanitizedQuizResults: Record<string, QuizTopicResult> = {};
  if (obj['quizResults'] !== undefined) {
    if (typeof obj['quizResults'] !== 'object' || obj['quizResults'] === null || Array.isArray(obj['quizResults'])) {
      errors.push('Field "quizResults" must be an object.');
    } else {
      for (const [topicId, rawVal] of Object.entries(obj['quizResults'] as Record<string, unknown>)) {
        if (!validIds.primer.has(topicId)) {
          warnings.push(`Ignored unknown quizResults topic ID: "${topicId}".`);
          continue;
        }
        if (typeof rawVal !== 'object' || rawVal === null || Array.isArray(rawVal)) {
          errors.push(`quizResults.${topicId} must be an object.`);
          continue;
        }
        const q = rawVal as Record<string, unknown>;
        if (
          !Array.isArray(q['answers']) ||
          !q['answers'].every((n) => typeof n === 'number' && Number.isInteger(n)) ||
          typeof q['score'] !== 'number' ||
          typeof q['total'] !== 'number' ||
          typeof q['completedAt'] !== 'string' ||
          Number.isNaN(Date.parse(q['completedAt']))
        ) {
          errors.push(`quizResults.${topicId} has invalid shape.`);
          continue;
        }
        sanitizedQuizResults[topicId] = {
          answers: q['answers'] as number[],
          score: q['score'],
          total: q['total'],
          completedAt: q['completedAt'],
        };
      }
    }
  }

  const sanitizedSm2: Record<string, Sm2CardState> = {};
  if (obj['sm2'] !== undefined) {
    if (typeof obj['sm2'] !== 'object' || obj['sm2'] === null || Array.isArray(obj['sm2'])) {
      errors.push('Field "sm2" must be an object.');
    } else {
      for (const [noteId, rawVal] of Object.entries(obj['sm2'] as Record<string, unknown>)) {
        if (!validIds.cards.has(noteId)) {
          warnings.push(`Ignored unknown sm2 noteId: "${noteId}".`);
          continue;
        }
        if (typeof rawVal !== 'object' || rawVal === null || Array.isArray(rawVal)) {
          errors.push(`sm2.${noteId} must be an object.`);
          continue;
        }
        const s = rawVal as Record<string, unknown>;
        if (
          typeof s['repetitions'] !== 'number' ||
          s['repetitions'] < 0 ||
          typeof s['intervalDays'] !== 'number' ||
          s['intervalDays'] < 0 ||
          typeof s['easeFactor'] !== 'number' ||
          s['easeFactor'] < 1.3 ||
          typeof s['dueAt'] !== 'string' ||
          Number.isNaN(Date.parse(s['dueAt'])) ||
          typeof s['lastReviewedAt'] !== 'string' ||
          Number.isNaN(Date.parse(s['lastReviewedAt'])) ||
          typeof s['lastQuality'] !== 'number' ||
          !VALID_QUALITIES.has(s['lastQuality'])
        ) {
          errors.push(`sm2.${noteId} has invalid SM-2 fields.`);
          continue;
        }
        sanitizedSm2[noteId] = {
          repetitions: s['repetitions'],
          intervalDays: s['intervalDays'],
          easeFactor: s['easeFactor'],
          dueAt: s['dueAt'],
          lastReviewedAt: s['lastReviewedAt'],
          lastQuality: s['lastQuality'] as Sm2Quality,
        };
      }
    }
  }

  const sanitizedPractice = sanitizePracticeMap(obj['practice'], validIds.designs, errors, warnings);
  const sanitizedMissions = sanitizeMissions(obj['missionsPassed'], errors, warnings);
  const sanitizedInterviews = sanitizeInterviews(obj['interviews'], errors);

  let sanitizedLastVisited: LastVisited | null = null;
  if (obj['lastVisited'] !== undefined && obj['lastVisited'] !== null) {
    if (typeof obj['lastVisited'] !== 'object' || Array.isArray(obj['lastVisited'])) {
      errors.push('Field "lastVisited" must be null or an object.');
    } else {
      const lv = obj['lastVisited'] as Record<string, unknown>;
      const view = lv['view'];
      if (typeof view !== 'string' || !VALID_VIEWS.has(view)) {
        errors.push(`Field "lastVisited.view" is invalid: ${JSON.stringify(view)}.`);
      } else {
        const nextLv: LastVisited = { view: view as AppView };
        if (lv['id'] !== undefined) {
          if (typeof lv['id'] !== 'string') {
            errors.push('Field "lastVisited.id" must be a string.');
          } else {
            nextLv.id = lv['id'];
          }
        }
        if (lv['deckSlug'] !== undefined) {
          if (typeof lv['deckSlug'] !== 'string') {
            errors.push('Field "lastVisited.deckSlug" must be a string.');
          } else {
            nextLv.deckSlug = lv['deckSlug'];
          }
        }
        if (lv['tab'] !== undefined) {
          if (typeof lv['tab'] !== 'string' || !VALID_PRIMER_TABS.has(lv['tab'])) {
            errors.push(`Field "lastVisited.tab" is invalid: ${JSON.stringify(lv['tab'])}.`);
          } else {
            nextLv.tab = lv['tab'] as PrimerTab;
          }
        }
        sanitizedLastVisited = nextLv;
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings, data: null };
  }

  const result: ProgressStateV3 = {
    schemaVersion: 3,
    updatedAt: updatedAtRaw as string,
    theme: themeRaw as ThemeMode,
    completed: sanitizedCompleted,
    quizResults: sanitizedQuizResults,
    sm2: sanitizedSm2,
    practice: sanitizedPractice,
    missionsPassed: sanitizedMissions,
    interviews: sanitizedInterviews,
    lastVisited: sanitizedLastVisited,
  };
  if (typeof obj['exportedAt'] === 'string' && !Number.isNaN(Date.parse(obj['exportedAt']))) {
    result.exportedAt = obj['exportedAt'];
  }

  return { ok: true, errors: [], warnings, data: result };
}

export function buildExportJson(state: ProgressStateV3): string {
  const payload: ProgressStateV3 = {
    ...state,
    exportedAt: new Date().toISOString(),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Pure helper to merge legacy localStorage keys (sdt-practice-v1, sdt-missions-v1,
 * sdt-interviews-v1) into a v3 ProgressState without losing data.
 */
export function migrateLegacyLocalStorageData(
  base: ProgressStateV3,
  legacyRaw: {
    practice?: string | null;
    missions?: string | null;
    interviews?: string | null;
  },
  validIds: ValidCourseIds
): { state: ProgressStateV3; migrated: boolean } {
  let migrated = false;
  let practice = { ...base.practice };
  let missionsPassed = [...base.missionsPassed];
  let interviews = [...base.interviews];

  if (legacyRaw.practice) {
    try {
      const parsed = JSON.parse(legacyRaw.practice);
      const errs: string[] = [];
      const warns: string[] = [];
      const sanitized = sanitizePracticeMap(parsed, validIds.designs, errs, warns);
      if (errs.length === 0) {
        for (const [slug, val] of Object.entries(sanitized)) {
          if (!practice[slug]) {
            practice[slug] = val;
            migrated = true;
          }
        }
      }
    } catch {
      // Ignore corrupt legacy entry safely
    }
  }

  if (legacyRaw.missions) {
    try {
      const parsed = JSON.parse(legacyRaw.missions);
      const errs: string[] = [];
      const warns: string[] = [];
      const sanitized = sanitizeMissions(parsed, errs, warns);
      if (errs.length === 0 && sanitized.length > 0) {
        const merged = dedupeSortedNumbers([...missionsPassed, ...sanitized]);
        if (merged.length !== missionsPassed.length) {
          missionsPassed = merged;
          migrated = true;
        }
      }
    } catch {
      // Ignore corrupt legacy entry safely
    }
  }

  if (legacyRaw.interviews) {
    try {
      const parsed = JSON.parse(legacyRaw.interviews);
      const errs: string[] = [];
      const sanitized = sanitizeInterviews(parsed, errs);
      if (errs.length === 0 && sanitized.length > 0) {
        const existingIds = new Set(interviews.map((a) => a.scenarioId));
        for (const a of sanitized) {
          if (!existingIds.has(a.scenarioId)) {
            interviews.push(a);
            existingIds.add(a.scenarioId);
            migrated = true;
          }
        }
      }
    } catch {
      // Ignore corrupt legacy entry safely
    }
  }

  if (!migrated) return { state: base, migrated: false };
  return {
    state: {
      ...base,
      schemaVersion: 3,
      updatedAt: new Date().toISOString(),
      practice,
      missionsPassed,
      interviews,
    },
    migrated: true,
  };
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

function salvageCompleted(
  raw: unknown,
  validIds: ValidCourseIds
): CompletedSets {
  const out: CompletedSets = { primer: [], designs: [], ood: [], cards: [] };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  const obj = raw as Record<string, unknown>;
  for (const bucket of ['primer', 'designs', 'ood', 'cards'] as const) {
    const arr = obj[bucket];
    if (!Array.isArray(arr)) continue;
    out[bucket] = dedupeSorted(
      arr.filter((x): x is string => typeof x === 'string' && validIds[bucket].has(x))
    );
  }
  return out;
}

function salvageQuizResults(
  raw: unknown,
  validPrimer: Set<string>
): Record<string, QuizTopicResult> {
  const out: Record<string, QuizTopicResult> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [topicId, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    if (!validPrimer.has(topicId) || typeof rawVal !== 'object' || rawVal === null || Array.isArray(rawVal)) continue;
    const q = rawVal as Record<string, unknown>;
    if (
      Array.isArray(q['answers']) &&
      q['answers'].every((n) => typeof n === 'number' && Number.isInteger(n)) &&
      typeof q['score'] === 'number' &&
      typeof q['total'] === 'number' &&
      typeof q['completedAt'] === 'string' &&
      !Number.isNaN(Date.parse(q['completedAt']))
    ) {
      out[topicId] = {
        answers: q['answers'] as number[],
        score: q['score'],
        total: q['total'],
        completedAt: q['completedAt'],
      };
    }
  }
  return out;
}

function salvageSm2(
  raw: unknown,
  validCards: Set<string>
): Record<string, Sm2CardState> {
  const out: Record<string, Sm2CardState> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [noteId, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    if (!validCards.has(noteId) || typeof rawVal !== 'object' || rawVal === null || Array.isArray(rawVal)) continue;
    const s = rawVal as Record<string, unknown>;
    if (
      typeof s['repetitions'] === 'number' &&
      s['repetitions'] >= 0 &&
      typeof s['intervalDays'] === 'number' &&
      s['intervalDays'] >= 0 &&
      typeof s['easeFactor'] === 'number' &&
      s['easeFactor'] >= 1.3 &&
      typeof s['dueAt'] === 'string' &&
      !Number.isNaN(Date.parse(s['dueAt'])) &&
      typeof s['lastReviewedAt'] === 'string' &&
      !Number.isNaN(Date.parse(s['lastReviewedAt'])) &&
      typeof s['lastQuality'] === 'number' &&
      VALID_QUALITIES.has(s['lastQuality'])
    ) {
      out[noteId] = {
        repetitions: s['repetitions'],
        intervalDays: s['intervalDays'],
        easeFactor: s['easeFactor'],
        dueAt: s['dueAt'],
        lastReviewedAt: s['lastReviewedAt'],
        lastQuality: s['lastQuality'] as Sm2Quality,
      };
    }
  }
  return out;
}

function salvageLastVisited(raw: unknown): LastVisited | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const lv = raw as Record<string, unknown>;
  if (typeof lv['view'] !== 'string' || !VALID_VIEWS.has(lv['view'])) return null;
  const out: LastVisited = { view: lv['view'] as AppView };
  if (typeof lv['id'] === 'string') out.id = lv['id'];
  if (typeof lv['deckSlug'] === 'string') out.deckSlug = lv['deckSlug'];
  if (typeof lv['tab'] === 'string' && VALID_PRIMER_TABS.has(lv['tab'])) {
    out.tab = lv['tab'] as PrimerTab;
  }
  return out;
}

export interface ProgressLoadResult {
  state: ProgressStateV3;
  warning: string | null;
  /** True when localStorage contained unparseable JSON; avoid overwriting on mount. */
  skipInitialSave: boolean;
}

/**
 * Loads progress from localStorage without ever silently wiping saved data.
 * If validation fails on a damaged field, the raw value is copied to
 * CORRUPT_BACKUP_KEY and every valid field is salvaged independently.
 */
export function loadProgressWithWarning(
  validIds: ValidCourseIds,
  fallbackTheme: ThemeMode
): ProgressLoadResult {
  if (typeof window === 'undefined') {
    return { state: createEmptyProgress(fallbackTheme), warning: null, skipInitialSave: false };
  }
  const raw = safeGetItem(PROGRESS_STORAGE_KEY);
  let base: ProgressStateV3;
  let warning: string | null = null;
  let skipInitialSave = false;

  if (!raw) {
    base = createEmptyProgress(fallbackTheme);
  } else {
    const check = validateProgressImport(raw, validIds);
    if (check.ok && check.data) {
      base = check.data;
    } else {
      safeSetItem(CORRUPT_BACKUP_KEY, raw);
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const errs: string[] = [];
        const warns: string[] = [];
        const theme: ThemeMode =
          obj['theme'] === 'light' || obj['theme'] === 'dark' ? obj['theme'] : fallbackTheme;
        const updatedAt =
          typeof obj['updatedAt'] === 'string' && !Number.isNaN(Date.parse(obj['updatedAt']))
            ? obj['updatedAt']
            : new Date().toISOString();
        const missionsRaw = Array.isArray(obj['missionsPassed'])
          ? obj['missionsPassed'].filter(
              (n): n is number => typeof n === 'number' && Number.isInteger(n) && VALID_MISSION_IDS.has(n)
            )
          : [];
        base = {
          schemaVersion: 3,
          updatedAt,
          theme,
          completed: salvageCompleted(obj['completed'], validIds),
          quizResults: salvageQuizResults(obj['quizResults'], validIds.primer),
          sm2: salvageSm2(obj['sm2'], validIds.cards),
          practice: sanitizePracticeMap(obj['practice'], validIds.designs, errs, warns),
          missionsPassed: dedupeSortedNumbers(missionsRaw),
          interviews: sanitizeInterviews(obj['interviews'], errs),
          lastVisited: salvageLastVisited(obj['lastVisited']),
        };
        warning =
          'Some saved progress fields were damaged and skipped. Valid progress was preserved and the raw copy was backed up to localStorage ("sdt-progress-corrupt-backup").';
      } else {
        base = createEmptyProgress(fallbackTheme);
        skipInitialSave = true;
        warning =
          'Saved progress JSON could not be parsed. The original value was preserved in localStorage ("sdt-progress-corrupt-backup").';
      }
    }
  }

  const { state, migrated } = migrateLegacyLocalStorageData(
    base,
    {
      practice: safeGetItem(LEGACY_PRACTICE_KEY),
      missions: safeGetItem(LEGACY_MISSIONS_KEY),
      interviews: safeGetItem(LEGACY_INTERVIEWS_KEY),
    },
    validIds
  );
  if (migrated && !skipInitialSave) {
    if (saveProgressToStorage(state)) {
      // Remove legacy keys only after v3 save succeeded (lossless migration)
      safeRemoveItem(LEGACY_PRACTICE_KEY);
      safeRemoveItem(LEGACY_MISSIONS_KEY);
      safeRemoveItem(LEGACY_INTERVIEWS_KEY);
    }
  }
  return { state, warning, skipInitialSave };
}

export function loadProgressFromStorage(
  validIds: ValidCourseIds,
  fallbackTheme: ThemeMode
): ProgressStateV3 {
  return loadProgressWithWarning(validIds, fallbackTheme).state;
}

export function saveProgressToStorage(state: ProgressStateV3): boolean {
  if (typeof window === 'undefined') return false;
  const ok = safeSetItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  safeSetItem(THEME_STORAGE_KEY, state.theme);
  return ok;
}
