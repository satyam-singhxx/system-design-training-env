import type { MissionId, MissionTopology } from '../simulation/missions';
import type { LayoutPosition } from '../simulation/presets';
import type { SimConfig, SimState } from '../simulation/types';
import type { InterviewLevel } from './interviewScenarios';

export const DRAFTS_STORAGE_KEY = 'sdt-drafts-v1';

export type DesignPracticeStep =
  | 'requirements'
  | 'estimates'
  | 'architecture'
  | 'deepDives'
  | 'failures'
  | 'rubric';

export interface DesignDraft {
  mode: 'practice' | 'full';
  fullConfirmed: boolean;
  step: DesignPracticeStep;
  revealedSteps: Record<string, boolean>;
  hintsShown: Record<string, number>;
}

export interface MissionEntryDraft {
  topology: MissionTopology;
  prediction: string;
  predictionNote: string;
}

export interface MissionsDraft {
  selectedId: MissionId;
  byMission: Record<number, MissionEntryDraft>;
}

export interface InterviewEntryDraft {
  stepIdx: number;
  answers: Record<string, string>;
  choices: Record<string, string>;
  components: string[];
  customDiagram: string;
  rubricChecks: boolean[];
  elapsedSec: number;
}

export interface InterviewsDraft {
  levelFilter: 'all' | InterviewLevel;
  selectedId: string;
  byScenario: Record<string, InterviewEntryDraft>;
}

export interface PlaygroundDraft {
  simState: SimState;
  positions: Record<string, LayoutPosition>;
  config: SimConfig;
  paused: boolean;
  nextCounter: number;
}

interface AllDrafts {
  design: Record<string, DesignDraft>;
  missions: MissionsDraft | null;
  interviews: InterviewsDraft | null;
  playground: PlaygroundDraft | null;
}

function emptyDrafts(): AllDrafts {
  return {
    design: {},
    missions: null,
    interviews: null,
    playground: null,
  };
}

function readAllDrafts(): AllDrafts {
  if (typeof window === 'undefined') return emptyDrafts();
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return emptyDrafts();
    const parsed = JSON.parse(raw) as Partial<AllDrafts> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptyDrafts();
    return {
      design:
        parsed.design && typeof parsed.design === 'object' && !Array.isArray(parsed.design)
          ? parsed.design
          : {},
      missions:
        parsed.missions && typeof parsed.missions === 'object' ? parsed.missions : null,
      interviews:
        parsed.interviews && typeof parsed.interviews === 'object' ? parsed.interviews : null,
      playground:
        parsed.playground && typeof parsed.playground === 'object' ? parsed.playground : null,
    };
  } catch {
    return emptyDrafts();
  }
}

function writeAllDrafts(next: AllDrafts): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private browsing failures
  }
}

export function loadDesignDraft(slug: string): DesignDraft | null {
  return readAllDrafts().design[slug] ?? null;
}

export function saveDesignDraft(slug: string, draft: DesignDraft): void {
  const all = readAllDrafts();
  all.design[slug] = draft;
  writeAllDrafts(all);
}

export function clearDesignDraft(slug: string): void {
  const all = readAllDrafts();
  delete all.design[slug];
  writeAllDrafts(all);
}

export function loadMissionsDraft(): MissionsDraft | null {
  return readAllDrafts().missions;
}

export function saveMissionsDraft(draft: MissionsDraft): void {
  const all = readAllDrafts();
  all.missions = draft;
  writeAllDrafts(all);
}

export function loadInterviewsDraft(): InterviewsDraft | null {
  return readAllDrafts().interviews;
}

export function saveInterviewsDraft(draft: InterviewsDraft): void {
  const all = readAllDrafts();
  all.interviews = draft;
  writeAllDrafts(all);
}

export function loadPlaygroundDraft(): PlaygroundDraft | null {
  const pg = readAllDrafts().playground;
  if (!pg || !pg.simState || !Array.isArray(pg.simState.nodes) || !Array.isArray(pg.simState.edges)) {
    return null;
  }
  if (!pg.positions || typeof pg.positions !== 'object' || !pg.config || typeof pg.config !== 'object') {
    return null;
  }
  return pg;
}

export function savePlaygroundDraft(draft: PlaygroundDraft): void {
  const all = readAllDrafts();
  all.playground = draft;
  writeAllDrafts(all);
}

export function clearPlaygroundDraft(): void {
  const all = readAllDrafts();
  all.playground = null;
  writeAllDrafts(all);
}

export function clearAllDrafts(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DRAFTS_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
