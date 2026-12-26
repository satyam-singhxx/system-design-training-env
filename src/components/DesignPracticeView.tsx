import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { parseDesignSolution } from '../lib/designParser';
import { DESIGN_PRACTICE_META } from '../lib/designPracticeMeta';
import type { SavedDesignPractice } from '../lib/progress';
import {
  clearDesignDraft,
  loadDesignDraft,
  saveDesignDraft,
  type DesignPracticeStep,
} from '../lib/viewDrafts';
import type { DesignSolutionContent } from '../types/content';
import { MarkdownView, type InternalLinkTarget } from './MarkdownView';
import { PencilSketchCanvas } from './PencilSketchOverlay';

type PracticeStep = DesignPracticeStep;

const STEPS: Array<{ id: PracticeStep; label: string; short: string }> = [
  { id: 'requirements', label: '1. Requirements', short: 'Reqs' },
  { id: 'estimates', label: '2. Estimates', short: 'Est' },
  { id: 'architecture', label: '3. Architecture', short: 'Arch' },
  { id: 'deepDives', label: '4. Deep Dives', short: 'Deep' },
  { id: 'failures', label: '5. Failures', short: 'Fail' },
  { id: 'rubric', label: '6. Rubric', short: 'Rubric' },
];

const FORTY_MIN_SECONDS = 40 * 60;

function makeEmptyPractice(rubricLen: number): SavedDesignPractice {
  return {
    notes: {},
    estimates: { qps: '', storage: '', bandwidth: '' },
    rubricChecks: Array.from({ length: rubricLen }, () => false),
  };
}

function normalizePractice(saved: SavedDesignPractice | undefined, rubricLen: number): SavedDesignPractice {
  if (!saved) return makeEmptyPractice(rubricLen);
  return {
    notes: { ...saved.notes },
    estimates: { ...saved.estimates },
    rubricChecks: Array.from({ length: rubricLen }, (_, i) => Boolean(saved.rubricChecks[i])),
  };
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface DesignPracticeViewProps {
  design: DesignSolutionContent;
  savedPractice: SavedDesignPractice | undefined;
  onPracticeChange: (slug: string, next: SavedDesignPractice) => void;
  isCompleted: boolean;
  onToggleComplete: () => void;
  onInternalLink: (target: InternalLinkTarget) => void;
  theme?: 'light' | 'dark';
  prevButton: React.ReactNode;
  nextButton: React.ReactNode;
}

export function DesignPracticeView({
  design,
  savedPractice,
  onPracticeChange,
  isCompleted,
  onToggleComplete,
  onInternalLink,
  theme = 'light',
  prevButton,
  nextButton,
}: DesignPracticeViewProps) {
  const meta = DESIGN_PRACTICE_META[design.slug];
  const parsed = useMemo(
    () => parseDesignSolution(design.markdown, design.title),
    [design.markdown, design.title]
  );

  // Practice mode keeps solution hidden by default, restoring any saved draft for this problem
  const initialDraft = useMemo(() => loadDesignDraft(design.slug), [design.slug]);
  const [mode, setMode] = useState<'practice' | 'full'>(() => initialDraft?.mode ?? 'practice');
  const [fullConfirmed, setFullConfirmed] = useState<boolean>(() => initialDraft?.fullConfirmed ?? false);
  const [step, setStep] = useState<PracticeStep>(() => initialDraft?.step ?? 'requirements');
  const [revealedSteps, setRevealedSteps] = useState<Record<string, boolean>>(
    () => initialDraft?.revealedSteps ?? {}
  );
  const [hintsShown, setHintsShown] = useState<Record<string, number>>(
    () => initialDraft?.hintsShown ?? {}
  );
  const [confirmResetPractice, setConfirmResetPractice] = useState(false);

  const rubricLen = meta?.rubric.length ?? 0;
  const practice = useMemo(
    () => normalizePractice(savedPractice, rubricLen),
    [savedPractice, rubricLen]
  );

  const updatePractice = (updater: (prev: SavedDesignPractice) => SavedDesignPractice) => {
    onPracticeChange(design.slug, updater(practice));
  };

  // 40-minute drift-free countdown timer
  const [remainingSec, setRemainingSec] = useState(FORTY_MIN_SECONDS);
  const [running, setRunning] = useState(false);
  const endTimeRef = useRef<number | null>(null);

  // Restore per-problem draft state and reset timer when switching problems
  const loadedSlugRef = useRef(design.slug);
  useEffect(() => {
    if (loadedSlugRef.current === design.slug) return;
    loadedSlugRef.current = design.slug;
    const d = loadDesignDraft(design.slug);
    setMode(d?.mode ?? 'practice');
    setFullConfirmed(d?.fullConfirmed ?? false);
    setStep(d?.step ?? 'requirements');
    setRevealedSteps(d?.revealedSteps ?? {});
    setHintsShown(d?.hintsShown ?? {});
    setConfirmResetPractice(false);
    setRunning(false);
    endTimeRef.current = null;
    setRemainingSec(FORTY_MIN_SECONDS);
  }, [design.slug]);

  useEffect(() => {
    saveDesignDraft(design.slug, {
      mode,
      fullConfirmed,
      step,
      revealedSteps,
      hintsShown,
    });
  }, [design.slug, mode, fullConfirmed, step, revealedSteps, hintsShown]);

  useEffect(() => {
    if (!running) {
      endTimeRef.current = null;
      return;
    }
    endTimeRef.current = Date.now() + remainingSec * 1000;
    const id = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const left = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) {
        setRunning(false);
        endTimeRef.current = null;
      }
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const timerTone = remainingSec === 0 ? 'err' : remainingSec <= 300 ? 'warn' : 'info';

  const revealStep = (s: PracticeStep) => {
    setRevealedSteps((prev) => ({ ...prev, [s]: true }));
  };

  const showNextHint = (s: Exclude<PracticeStep, 'rubric'>, maxHints: number) => {
    setHintsShown((prev) => ({
      ...prev,
      [s]: Math.min(maxHints, (prev[s] ?? 0) + 1),
    }));
  };

  const stepIndex = STEPS.findIndex((x) => x.id === step);
  const rubricChecked = practice.rubricChecks.filter(Boolean).length;

  const solutionMarkdownForStep = (s: Exclude<PracticeStep, 'rubric'>): string => {
    switch (s) {
      case 'requirements':
        return parsed.requirements;
      case 'estimates':
        return parsed.estimates;
      case 'architecture':
        return parsed.architecture;
      case 'deepDives':
        return parsed.deepDives;
      case 'failures':
        return parsed.scalingAndFailures;
    }
  };

  const handleResetPractice = () => {
    onPracticeChange(design.slug, makeEmptyPractice(rubricLen));
    clearDesignDraft(design.slug);
    setRevealedSteps({});
    setHintsShown({});
    setFullConfirmed(false);
    setStep('requirements');
    setRunning(false);
    setRemainingSec(FORTY_MIN_SECONDS);
    setConfirmResetPractice(false);
  };

  return (
    <article className="panel">
      <div className="source-banner">
        <span className="layer-chip source">Original Repo Text</span>
        <span className="mono">source/{design.sourcePath}</span>
        <span>{design.lineCount} lines</span>
        <span className="mono">sha256:{design.sha256.slice(0, 10)}</span>
        <button
          type="button"
          className={`btn${isCompleted ? ' complete-active' : ''}`}
          style={{ marginLeft: 'auto' }}
          onClick={onToggleComplete}
        >
          {isCompleted ? '✓ Completed' : 'Mark Complete'}
        </button>
      </div>

      <div className="practice-header">
        <div>
          <h2 className="panel-title" style={{ fontSize: 19 }}>
            {design.title}
          </h2>
          {meta && <p className="panel-sub">{meta.promptSummary}</p>}
        </div>

        <div className="timer-box" aria-label="40-minute interview timer">
          <span className={`badge ${timerTone} timer-readout`} aria-live="off">
            {formatTimer(remainingSec)}
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => setRunning((r) => !r)}
            disabled={remainingSec === 0}
          >
            {running ? 'Pause' : 'Start 40m'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRunning(false);
              setRemainingSec(FORTY_MIN_SECONDS);
            }}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="layer-tabs" role="tablist" aria-label="Design practice modes">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'practice'}
          className={`layer-tab${mode === 'practice' ? ' active' : ''}`}
          onClick={() => setMode('practice')}
        >
          <span className="layer-chip exercise">Exercises</span>
          <span className="muted-inline">Stepwise Practice (Solution Hidden)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'full'}
          className={`layer-tab${mode === 'full' ? ' active' : ''}`}
          onClick={() => setMode('full')}
        >
          <span className="layer-chip source">Original Repo Text</span>
          <span className="muted-inline">
            {fullConfirmed ? 'Full Solution' : 'Full Solution (Hidden)'}
          </span>
        </button>
      </div>

      {mode === 'full' ? (
        <div className="content-pad">
          {!fullConfirmed ? (
            <div className="spoiler-gate">
              <h3 style={{ margin: '0 0 8px' }}>Solution Hidden</h3>
              <p className="muted-p">
                Try working through the 6 stepwise prompts first with the 40-minute timer. Reveal
                the complete original solution when you are ready.
              </p>
              <button
                type="button"
                className="btn primary"
                onClick={() => setFullConfirmed(true)}
              >
                Reveal Full Original Solution
              </button>
            </div>
          ) : (
            <>
              <MarkdownView markdown={design.markdown} onInternalLink={onInternalLink} />
              {design.codeFiles.length > 0 && (
                <div className="sub-section" style={{ padding: '18px 0 0', marginTop: 18 }}>
                  <h3>Companion Python Files ({design.codeFiles.length})</h3>
                  {design.codeFiles.map((cf) => (
                    <div key={cf.sourcePath} style={{ marginBottom: 16 }}>
                      <div className="mono" style={{ color: 'var(--ink-secondary)', marginBottom: 4 }}>
                        source/{cf.sourcePath} · {cf.lineCount} lines
                      </div>
                      <pre className="code-block">
                        <code>{cf.content}</code>
                      </pre>
                    </div>
                  ))}
                </div>
              )}
              {design.extraLocalImages.length > 0 && (
                <div className="sub-section" style={{ padding: '18px 0 0', marginTop: 18 }}>
                  <h3>Additional Local Diagrams</h3>
                  <div className="image-grid" style={{ padding: 0 }}>
                    {design.extraLocalImages.map((extra) => (
                      <div key={extra.sourcePath} className="image-card">
                        <div className="image-card-media">
                          <img src={extra.publicUrl} alt={extra.sourcePath} loading="lazy" />
                        </div>
                        <div className="image-card-body">
                          <div className="mono" style={{ fontWeight: 700 }}>
                            source/{extra.sourcePath}
                          </div>
                          <div style={{ color: 'var(--ink-secondary)' }}>{extra.note}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="content-pad">
          <div className="practice-stepper" role="tablist" aria-label="Practice steps">
            {STEPS.map((st) => {
              const revealed = Boolean(revealedSteps[st.id]);
              return (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={step === st.id}
                  className={`step-pill${step === st.id ? ' active' : ''}${revealed ? ' revealed' : ''}`}
                  onClick={() => setStep(st.id)}
                >
                  <span className="step-label-full">{st.label}</span>
                  <span className="step-label-short">{st.short}</span>
                  {revealed && st.id !== 'rubric' && <span aria-hidden="true">✓</span>}
                  {st.id === 'rubric' && rubricLen > 0 && (
                    <span className="nav-count">
                      {rubricChecked}/{rubricLen}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {step !== 'rubric' && meta && (
            <div className="learning-stack">
              <div className="learning-card">
                <div className="learning-card-head">
                  <span className="layer-chip exercise">Exercises</span>
                  <h3>Your {STEPS[stepIndex]?.label.replace(/^\d+\.\s*/, '')} Scratchpad</h3>
                </div>

                {step === 'estimates' ? (
                  <div className="estimates-grid">
                    <label className="field-block">
                      <span className="detail-item-label">QPS (Read / Write req/s)</span>
                      <input
                        type="text"
                        className="input"
                        style={{ minWidth: 0, width: '100%' }}
                        placeholder="e.g., 40 writes/s, 400 reads/s"
                        value={practice.estimates.qps}
                        onChange={(e) =>
                          updatePractice((prev) => ({
                            ...prev,
                            estimates: { ...prev.estimates, qps: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="field-block">
                      <span className="detail-item-label">Storage (GB / TB)</span>
                      <input
                        type="text"
                        className="input"
                        style={{ minWidth: 0, width: '100%' }}
                        placeholder="e.g., 12.7 GB/mo, 450 GB / 3 yrs"
                        value={practice.estimates.storage}
                        onChange={(e) =>
                          updatePractice((prev) => ({
                            ...prev,
                            estimates: { ...prev.estimates, storage: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="field-block">
                      <span className="detail-item-label">Bandwidth (MB/s / GB/day)</span>
                      <input
                        type="text"
                        className="input"
                        style={{ minWidth: 0, width: '100%' }}
                        placeholder="e.g., ~0.5 MB/s ingress"
                        value={practice.estimates.bandwidth}
                        onChange={(e) =>
                          updatePractice((prev) => ({
                            ...prev,
                            estimates: { ...prev.estimates, bandwidth: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </div>
                ) : (
                  <textarea
                    className="json-textarea"
                    rows={5}
                    placeholder="Draft your answer before revealing hints or the original solution..."
                    aria-label={`Scratchpad for ${step}`}
                    value={practice.notes[step] ?? ''}
                    onChange={(e) =>
                      updatePractice((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, [step]: e.target.value },
                      }))
                    }
                  />
                )}

                {step === 'architecture' && (
                  <div style={{ marginTop: 12 }}>
                    <div className="detail-item-label" style={{ marginBottom: 6 }}>
                      Apple Pencil / Touch Architecture Whiteboard
                    </div>
                    <PencilSketchCanvas
                      sketchId={`design:${design.slug}`}
                      theme={theme}
                      active
                      variant="board"
                    />
                  </div>
                )}

                {step === 'failures' && meta.failureDrills.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div className="detail-item-label" style={{ marginBottom: 6 }}>
                      Failure-Mode Prompts to Answer
                    </div>
                    <ul className="drill-list">
                      {meta.failureDrills.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="btn-row" style={{ marginTop: 12 }}>
                  {(hintsShown[step] ?? 0) < meta.hints[step].length && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => showNextHint(step, meta.hints[step].length)}
                    >
                      Show Hint ({(hintsShown[step] ?? 0) + 1}/{meta.hints[step].length})
                    </button>
                  )}
                  {!revealedSteps[step] ? (
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => revealStep(step)}
                    >
                      Reveal Original Solution Step
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        setRevealedSteps((prev) => ({ ...prev, [step]: false }))
                      }
                    >
                      Hide Solution Step
                    </button>
                  )}
                </div>
              </div>

              {(hintsShown[step] ?? 0) > 0 && (
                <div className="learning-card">
                  <div className="learning-card-head">
                    <span className="layer-chip explain">My Explanations</span>
                    <h3>Hints ({hintsShown[step]}/{meta.hints[step].length})</h3>
                  </div>
                  <ul className="drill-list">
                    {meta.hints[step].slice(0, hintsShown[step]).map((h, i) => (
                      <li key={i}>
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{ p: ({ children }) => <>{children}</> }}
                        >
                          {h}
                        </ReactMarkdown>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {revealedSteps[step] && (
                <div className="learning-card">
                  <div className="learning-card-head">
                    <span className="layer-chip source">Original Repo Text</span>
                    <h3>
                      Revealed from <span className="mono">source/{design.sourcePath}</span>
                    </h3>
                  </div>
                  <MarkdownView
                    markdown={solutionMarkdownForStep(step)}
                    onInternalLink={onInternalLink}
                  />
                  {step === 'deepDives' && design.codeFiles.length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <h4 style={{ margin: '0 0 8px' }}>
                        Companion Python Files ({design.codeFiles.length})
                      </h4>
                      {design.codeFiles.map((cf) => (
                        <div key={cf.sourcePath} style={{ marginBottom: 14 }}>
                          <div className="mono" style={{ color: 'var(--ink-secondary)', marginBottom: 4 }}>
                            source/{cf.sourcePath} · {cf.lineCount} lines
                          </div>
                          <pre className="code-block">
                            <code>{cf.content}</code>
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                  {step === 'failures' && design.extraLocalImages.length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <h4 style={{ margin: '0 0 8px' }}>Additional Local Diagrams</h4>
                      <div className="image-grid" style={{ padding: 0 }}>
                        {design.extraLocalImages.map((extra) => (
                          <div key={extra.sourcePath} className="image-card">
                            <div className="image-card-media">
                              <img src={extra.publicUrl} alt={extra.sourcePath} loading="lazy" />
                            </div>
                            <div className="image-card-body">
                              <div className="mono" style={{ fontWeight: 700 }}>
                                source/{extra.sourcePath}
                              </div>
                              <div style={{ color: 'var(--ink-secondary)' }}>{extra.note}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 'rubric' && meta && (
            <div className="learning-stack">
              <div className="quiz-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="layer-chip exercise">Exercises</span>
                  <strong>Self-Grading Rubric</strong>
                </div>
                <span
                  className={`badge ${
                    rubricChecked >= 5 ? 'ok' : rubricChecked >= 3 ? 'warn' : 'neutral'
                  }`}
                >
                  {rubricChecked} / {rubricLen}{' '}
                  {rubricChecked >= 5
                    ? '· Strong Signal'
                    : rubricChecked >= 3
                      ? '· Solid, Review Gaps'
                      : '· Keep Practicing'}
                </span>
              </div>

              <div className="learning-card">
                <ul className="plan-items" style={{ marginTop: 0, gap: 10 }}>
                  {meta.rubric.map((crit, i) => (
                    <li key={i} className={`plan-item${practice.rubricChecks[i] ? ' done' : ''}`}>
                      <input
                        type="checkbox"
                        checked={Boolean(practice.rubricChecks[i])}
                        aria-label={crit}
                        onChange={() =>
                          updatePractice((prev) => {
                            const next = [...prev.rubricChecks];
                            next[i] = !next[i];
                            return { ...prev, rubricChecks: next };
                          })
                        }
                      />
                      <span className="plan-link" style={{ cursor: 'default', textDecoration: practice.rubricChecks[i] ? 'line-through' : 'none' }}>
                        {crit}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="btn-row" style={{ marginTop: 16 }}>
                  {!confirmResetPractice ? (
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => setConfirmResetPractice(true)}
                    >
                      Reset Practice Notes &amp; Timer
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn danger-solid"
                        onClick={handleResetPractice}
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setConfirmResetPractice(false)}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="step-nav-row">
            <button
              type="button"
              className="btn"
              disabled={stepIndex <= 0}
              onClick={() => {
                const prev = STEPS[stepIndex - 1];
                if (prev) setStep(prev.id);
              }}
            >
              ← Prev Step
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={stepIndex >= STEPS.length - 1}
              onClick={() => {
                const next = STEPS[stepIndex + 1];
                if (next) setStep(next.id);
              }}
            >
              Next Step →
            </button>
          </div>
        </div>
      )}

      <div className="lesson-toolbar">
        <div className="btn-row">
          {prevButton}
          {nextButton}
        </div>
        <button
          type="button"
          className={`btn${isCompleted ? ' complete-active' : ' primary'}`}
          onClick={onToggleComplete}
        >
          {isCompleted ? '✓ Completed' : 'Mark Complete'}
        </button>
      </div>
    </article>
  );
}
