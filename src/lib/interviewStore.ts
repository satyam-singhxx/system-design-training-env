export interface SavedInterviewAttempt {
  scenarioId: string;
  title: string;
  level: 'beginner' | 'intermediate' | 'timed';
  score: number;
  total: number;
  rubricChecks: boolean[];
  missedRubric: string[];
  completedAt: string;
}

const INTERVIEWS_STORAGE_KEY = 'sdt-interviews-v1';

export function loadInterviewAttempts(): SavedInterviewAttempt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(INTERVIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedInterviewAttempt[]) : [];
  } catch {
    return [];
  }
}

export function saveInterviewAttempt(attempt: SavedInterviewAttempt): SavedInterviewAttempt[] {
  const existing = loadInterviewAttempts();
  const next = [attempt, ...existing.filter((a) => a.scenarioId !== attempt.scenarioId)].slice(0, 20);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(INTERVIEWS_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}
