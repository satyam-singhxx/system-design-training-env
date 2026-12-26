import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_DIAGRAM_COMPONENTS,
  buildAiGradingPrompt,
  formatArchitectureDiagram,
  INTERVIEW_SCENARIOS,
  type InterviewLevel,
  type InterviewScenario,
} from '../lib/interviewScenarios';
import type { SavedInterviewAttempt } from '../lib/interviewStore';
import { loadInterviewsDraft, saveInterviewsDraft } from '../lib/viewDrafts';

interface InterviewModeViewProps {
  attempts: SavedInterviewAttempt[];
  onSaveAttempt: (attempt: SavedInterviewAttempt) => void;
  onOpenWeakTopics: () => void;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function InterviewModeView({
  attempts,
  onSaveAttempt,
  onOpenWeakTopics,
}: InterviewModeViewProps) {
  const initialDraft = useMemo(() => loadInterviewsDraft(), []);
  const initialLevel = initialDraft?.levelFilter ?? 'all';
  const initialSelectedId =
    initialDraft && INTERVIEW_SCENARIOS.some((s) => s.id === initialDraft.selectedId)
      ? initialDraft.selectedId
      : INTERVIEW_SCENARIOS[0]!.id;
  const [levelFilter, setLevelFilter] = useState<'all' | InterviewLevel>(initialLevel);
  const [selectedId, setSelectedId] = useState<string>(initialSelectedId);

  const visibleScenarios = useMemo(
    () =>
      levelFilter === 'all'
        ? INTERVIEW_SCENARIOS
        : INTERVIEW_SCENARIOS.filter((s) => s.level === levelFilter),
    [levelFilter]
  );

  const scenario: InterviewScenario = useMemo(
    () =>
      INTERVIEW_SCENARIOS.find((s) => s.id === selectedId) ??
      visibleScenarios[0] ??
      INTERVIEW_SCENARIOS[0]!,
    [selectedId, visibleScenarios]
  );

  const initialEntry = initialDraft?.byScenario[scenario.id];
  const [stepIdx, setStepIdx] = useState(() =>
    initialEntry ? Math.min(initialEntry.stepIdx, scenario.steps.length) : 0
  ); // 0..steps.length (steps.length = rubric summary)
  const [answers, setAnswers] = useState<Record<string, string>>(
    () => initialEntry?.answers ?? {}
  );
  const [choices, setChoices] = useState<Record<string, string>>(
    () => initialEntry?.choices ?? {}
  );
  const [components, setComponents] = useState<string[]>(
    () => initialEntry?.components ?? scenario.defaultComponents
  );
  const [customDiagram, setCustomDiagram] = useState(() => initialEntry?.customDiagram ?? '');
  const [rubricChecks, setRubricChecks] = useState<boolean[]>(() =>
    initialEntry && initialEntry.rubricChecks.length === scenario.rubric.length
      ? initialEntry.rubricChecks
      : scenario.rubric.map(() => false)
  );
  const [showGuidance, setShowGuidance] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [showPromptPreview, setShowPromptPreview] = useState(false);

  // Timer (counts down when timed, counts up when untimed)
  const [elapsedSec, setElapsedSec] = useState(() => initialEntry?.elapsedSec ?? 0);
  const [running, setRunning] = useState(false);
  const lastTickRef = useRef<number | null>(null);

  const loadedScenarioIdRef = useRef<string>(scenario.id);
  useEffect(() => {
    if (loadedScenarioIdRef.current === scenario.id) return;
    loadedScenarioIdRef.current = scenario.id;
    const saved = loadInterviewsDraft()?.byScenario[scenario.id];
    setStepIdx(saved ? Math.min(saved.stepIdx, scenario.steps.length) : 0);
    setAnswers(saved?.answers ?? {});
    setChoices(saved?.choices ?? {});
    setComponents(saved?.components ?? scenario.defaultComponents);
    setCustomDiagram(saved?.customDiagram ?? '');
    setRubricChecks(
      saved && saved.rubricChecks.length === scenario.rubric.length
        ? saved.rubricChecks
        : scenario.rubric.map(() => false)
    );
    setShowGuidance(false);
    setCopiedMsg(null);
    setShowPromptPreview(false);
    setElapsedSec(saved?.elapsedSec ?? 0);
    setRunning(false);
    lastTickRef.current = null;
  }, [scenario]);

  const elapsedWholeSec = Math.floor(elapsedSec);
  useEffect(() => {
    const existing = loadInterviewsDraft()?.byScenario ?? {};
    saveInterviewsDraft({
      levelFilter,
      selectedId: scenario.id,
      byScenario: {
        ...existing,
        [scenario.id]: {
          stepIdx,
          answers,
          choices,
          components,
          customDiagram,
          rubricChecks,
          elapsedSec: elapsedWholeSec,
        },
      },
    });
  }, [levelFilter, scenario.id, stepIdx, answers, choices, components, customDiagram, rubricChecks, elapsedWholeSec]);

  useEffect(() => {
    if (!running) {
      lastTickRef.current = null;
      return;
    }
    lastTickRef.current = Date.now();
    const id = window.setInterval(() => {
      if (lastTickRef.current === null) return;
      const now = Date.now();
      const delta = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setElapsedSec((prev) => {
        const next = prev + delta;
        if (scenario.timeLimitMin !== null && next >= scenario.timeLimitMin * 60) {
          setRunning(false);
          return scenario.timeLimitMin * 60;
        }
        return next;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [running, scenario.timeLimitMin]);

  const timeLabel = useMemo(() => {
    if (scenario.timeLimitMin === null) return `Untimed (${formatClock(elapsedSec)} elapsed)`;
    const left = Math.max(0, scenario.timeLimitMin * 60 - elapsedSec);
    return `${formatClock(left)} left / ${scenario.timeLimitMin}:00`;
  }, [scenario.timeLimitMin, elapsedSec]);

  const isRubricStep = stepIdx >= scenario.steps.length;
  const activeStep = isRubricStep ? null : scenario.steps[stepIdx]!;
  const score = rubricChecks.filter(Boolean).length;

  const aiPrompt = useMemo(
    () =>
      buildAiGradingPrompt({
        scenario,
        elapsedLabel: timeLabel,
        answers,
        choices,
        components,
        customDiagram,
        rubricChecks,
      }),
    [scenario, timeLabel, answers, choices, components, customDiagram, rubricChecks]
  );

  const toggleComponent = (comp: string) => {
    setComponents((prev) =>
      prev.includes(comp) ? prev.filter((c) => c !== comp) : [...prev, comp]
    );
  };

  const handleSaveScore = () => {
    const missedRubric = scenario.rubric.filter((_, i) => !rubricChecks[i]);
    onSaveAttempt({
      scenarioId: scenario.id,
      title: scenario.title,
      level: scenario.level,
      score,
      total: scenario.rubric.length,
      rubricChecks: [...rubricChecks],
      missedRubric,
      completedAt: new Date().toISOString(),
    });
    setCopiedMsg(`Saved self-score (${score}/${scenario.rubric.length}) to Weak Topics dashboard.`);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPrompt);
      setCopiedMsg('Copied full AI grading prompt (question, answers, diagram, rubric) to clipboard.');
    } catch {
      setCopiedMsg('Clipboard blocked — open Preview Prompt below to copy manually.');
      setShowPromptPreview(true);
    }
  };

  const chosenOption = activeStep?.choices?.find((c) => c.id === choices[activeStep.id]);

  return (
    <div className="overview-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="layer-chip exercise">Exercises</span>
              <span className="badge neutral">Scripted Mock Interviews</span>
            </div>
            <h2 className="panel-title">Interview Mode</h2>
            <p className="panel-sub">
              One scripted question at a time from Beginner (untimed) to Timed Senior — with
              requirement shifts, injected failures, rubric self-scoring, and an AI grading prompt
              exporter.
            </p>
          </div>
          <div className="btn-row">
            <select
              className="select"
              aria-label="Filter interview level"
              value={levelFilter}
              onChange={(e) => {
                const val = e.target.value as 'all' | InterviewLevel;
                setLevelFilter(val);
                const list =
                  val === 'all'
                    ? INTERVIEW_SCENARIOS
                    : INTERVIEW_SCENARIOS.filter((s) => s.level === val);
                if (list[0] && !list.some((s) => s.id === selectedId)) {
                  setSelectedId(list[0].id);
                }
              }}
            >
              <option value="all">All levels ({INTERVIEW_SCENARIOS.length})</option>
              <option value="beginner">Beginner (untimed)</option>
              <option value="intermediate">Intermediate (35m)</option>
              <option value="timed">Timed Senior (40m)</option>
            </select>
            <button type="button" className="btn" onClick={onOpenWeakTopics}>
              Weak Topics
            </button>
          </div>
        </div>

        <div className="interview-selector">
          {visibleScenarios.map((sc) => {
            const last = attempts.find((a) => a.scenarioId === sc.id);
            return (
              <button
                key={sc.id}
                type="button"
                className={`tool-card${sc.id === scenario.id ? ' int-active' : ''}`}
                onClick={() => setSelectedId(sc.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className={`badge ${sc.level === 'timed' ? 'err' : sc.level === 'intermediate' ? 'warn' : 'ok'}`}>
                      {sc.level}
                    </span>
                    <span className={`badge ${sc.sourceOrigin === 'primer' ? 'info' : 'neutral'}`}>
                      {sc.sourceOrigin === 'primer' ? 'Primer Problem' : 'My Exercise'}
                    </span>
                  </div>
                  {last && (
                    <span className="mono" style={{ fontSize: 11.5 }}>
                      {last.score}/{last.total}
                    </span>
                  )}
                </div>
                <strong>{sc.title}</strong>
                <span>{sc.timeLimitMin ? `${sc.timeLimitMin} min` : 'Untimed'} · {sc.steps.length} questions</span>
              </button>
            );
          })}
        </div>
      </section>

      <article className="panel">
        <div className="practice-header">
          <div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
              <span className={`badge ${scenario.sourceOrigin === 'primer' ? 'info' : 'neutral'}`}>
                {scenario.sourceOrigin === 'primer'
                  ? `From Primer: ${scenario.sourcePath}`
                  : 'My Exercise (not from Primer)'}
              </span>
            </div>
            <h3 className="panel-title" style={{ fontSize: 18 }}>
              {scenario.title}
            </h3>
            <p className="panel-sub">{scenario.summary}</p>
          </div>
          <div className="timer-box">
            <span className={`badge ${scenario.level === 'timed' ? 'info' : 'neutral'} timer-readout`}>
              {timeLabel}
            </span>
            <button type="button" className="btn" onClick={() => setRunning((r) => !r)}>
              {running ? 'Pause' : 'Start Timer'}
            </button>
          </div>
        </div>

        <div className="content-pad">
          <div className="interview-progress-dots" role="tablist" aria-label="Interview steps">
            {scenario.steps.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={stepIdx === idx}
                className={`step-pill${stepIdx === idx ? ' active' : ''}${
                  (answers[st.id] ?? '').trim() || choices[st.id] ? ' revealed' : ''
                }`}
                onClick={() => {
                  setStepIdx(idx);
                  setShowGuidance(false);
                }}
              >
                <span>Q{idx + 1}</span>
                {st.kind === 'requirement_change' && <span aria-label="Requirement change">⚡</span>}
                {st.kind === 'failure_injection' && <span aria-label="Failure injection">!</span>}
              </button>
            ))}
            <button
              type="button"
              role="tab"
              aria-selected={isRubricStep}
              className={`step-pill${isRubricStep ? ' active' : ''}`}
              onClick={() => setStepIdx(scenario.steps.length)}
            >
              Rubric ({score}/{scenario.rubric.length})
            </button>
          </div>

          {copiedMsg && (
            <div className="inline-notice ok" role="status">
              {copiedMsg}
            </div>
          )}

          {activeStep && (
            <div className="learning-stack">
              <div
                className={`learning-card${
                  activeStep.kind === 'failure_injection'
                    ? ' int-alert-err'
                    : activeStep.kind === 'requirement_change'
                      ? ' int-alert-warn'
                      : ''
                }`}
              >
                <div className="learning-card-head">
                  <span
                    className={`badge ${
                      activeStep.kind === 'failure_injection'
                        ? 'err'
                        : activeStep.kind === 'requirement_change'
                          ? 'warn'
                          : 'info'
                    }`}
                  >
                    {activeStep.kind === 'failure_injection'
                      ? 'FAILURE INJECTED'
                      : activeStep.kind === 'requirement_change'
                        ? 'REQUIREMENT CHANGED'
                        : activeStep.phase}
                  </span>
                  {activeStep.kind !== 'question' && (
                    <span className="muted-inline">{activeStep.phase}</span>
                  )}
                </div>
                <p className="learning-prose" style={{ fontWeight: 600 }}>
                  {activeStep.prompt}
                </p>
              </div>

              {activeStep.choices && (
                <div className="learning-card">
                  <div className="learning-card-head">
                    <span className="layer-chip exercise">Exercises</span>
                    <h3>Choose Your Approach</h3>
                  </div>
                  <div className="quiz-options">
                    {activeStep.choices.map((ch) => (
                      <label
                        key={ch.id}
                        className={`quiz-opt${choices[activeStep.id] === ch.id ? ' selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name={activeStep.id}
                          checked={choices[activeStep.id] === ch.id}
                          onChange={() =>
                            setChoices((prev) => ({ ...prev, [activeStep.id]: ch.id }))
                          }
                        />
                        <span>{ch.label}</span>
                      </label>
                    ))}
                  </div>
                  {chosenOption && (
                    <div
                      className={`inline-notice ${
                        chosenOption.tag === 'strong'
                          ? 'ok'
                          : chosenOption.tag === 'risky'
                            ? 'err'
                            : 'warn'
                      }`}
                      style={{ marginTop: 10, marginBottom: 0 }}
                    >
                      <strong>Interviewer follow-up:</strong> {chosenOption.followUp}
                    </div>
                  )}
                </div>
              )}

              <div className="learning-card">
                <div className="learning-card-head">
                  <span className="layer-chip exercise">Exercises</span>
                  <h3>Your Answer</h3>
                </div>
                <textarea
                  className="json-textarea"
                  rows={5}
                  placeholder="Write what you would say aloud in the interview..."
                  aria-label="Your interview answer"
                  value={answers[activeStep.id] ?? ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [activeStep.id]: e.target.value }))
                  }
                />
                <div className="btn-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowGuidance((g) => !g)}
                  >
                    {showGuidance ? 'Hide Coach Hint' : 'Show Coach Hint'}
                  </button>
                </div>
                {showGuidance && (
                  <div className="inline-notice ok" style={{ marginTop: 10, marginBottom: 0 }}>
                    <span className="layer-chip explain" style={{ marginRight: 6 }}>
                      My Explanations
                    </span>
                    {activeStep.guidance}
                  </div>
                )}
              </div>

              <div className="learning-card">
                <div className="learning-card-head">
                  <span className="layer-chip exercise">Diagram</span>
                  <h3>Architecture Diagram (Included in AI Grading Prompt)</h3>
                </div>
                <div className="pg-palette" style={{ padding: 0, border: 'none', background: 'transparent', marginBottom: 10 }}>
                  {ALL_DIAGRAM_COMPONENTS.map((comp) => {
                    const active = components.includes(comp);
                    return (
                      <button
                        key={comp}
                        type="button"
                        className={`cat-pill${active ? ' active' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleComponent(comp)}
                      >
                        {comp}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  className="json-textarea mono"
                  rows={3}
                  placeholder="Optional ASCII flow, e.g. Client -> CDN -> LB -> App -> Redis -> Primary/Replica"
                  aria-label="Custom architecture diagram text"
                  value={customDiagram}
                  onChange={(e) => setCustomDiagram(e.target.value)}
                />
              </div>
            </div>
          )}

          {isRubricStep && (
            <div className="learning-stack">
              <div className="quiz-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="layer-chip exercise">Exercises</span>
                  <strong>Self-Score Rubric</strong>
                </div>
                <span className={`badge ${score >= 5 ? 'ok' : score >= 3 ? 'warn' : 'err'}`}>
                  {score} / {scenario.rubric.length}
                </span>
              </div>

              <div className="learning-card">
                <ul className="plan-items" style={{ marginTop: 0, gap: 10 }}>
                  {scenario.rubric.map((item, i) => (
                    <li key={i} className="plan-item">
                      <input
                        type="checkbox"
                        checked={Boolean(rubricChecks[i])}
                        aria-label={item}
                        onChange={() =>
                          setRubricChecks((prev) => {
                            const next = [...prev];
                            next[i] = !next[i];
                            return next;
                          })
                        }
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="btn-row" style={{ marginTop: 16 }}>
                  <button type="button" className="btn primary" onClick={handleSaveScore}>
                    Save Self-Score
                  </button>
                  <button type="button" className="btn" onClick={handleCopyPrompt}>
                    Copy AI Grading Prompt
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowPromptPreview((p) => !p)}
                  >
                    {showPromptPreview ? 'Hide Prompt' : 'Preview Prompt'}
                  </button>
                </div>

                {showPromptPreview && (
                  <pre className="code-block" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>
                    <code>{aiPrompt}</code>
                  </pre>
                )}
              </div>

              <div className="learning-card">
                <div className="detail-item-label" style={{ marginBottom: 6 }}>
                  Diagram Included
                </div>
                <pre className="code-block" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                  <code>{formatArchitectureDiagram(components, customDiagram)}</code>
                </pre>
              </div>
            </div>
          )}

          <div className="step-nav-row">
            <button
              type="button"
              className="btn"
              disabled={stepIdx <= 0}
              onClick={() => {
                setStepIdx((i) => Math.max(0, i - 1));
                setShowGuidance(false);
              }}
            >
              ← Prev Question
            </button>
            <div className="btn-row">
              {!isRubricStep && (
                <button type="button" className="btn" onClick={handleCopyPrompt}>
                  Copy AI Grading Prompt
                </button>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={isRubricStep}
                onClick={() => {
                  setStepIdx((i) => Math.min(scenario.steps.length, i + 1));
                  setShowGuidance(false);
                }}
              >
                {stepIdx === scenario.steps.length - 1 ? 'Go to Rubric →' : 'Next Question →'}
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
