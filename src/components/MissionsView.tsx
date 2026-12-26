import { useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateMission,
  MISSIONS,
  topologyMonthlyCost,
  type MissionId,
  type MissionResult,
  type MissionTopology,
} from '../simulation/missions';
import { COMPONENT_SPECS } from '../simulation/types';
import { loadMissionsDraft, saveMissionsDraft } from '../lib/viewDrafts';

const MISSION_SHORT_TITLES: Record<MissionId, string> = {
  1: 'Read Scale',
  2: 'HA Resilience',
  3: 'Cache Flush',
  4: 'Zero Data Loss',
  5: 'Write Spike',
};

const TIERS: Array<{ key: keyof Pick<MissionTopology, 'cdn' | 'lb' | 'app' | 'cache' | 'primary' | 'replica' | 'queue' | 'worker'>; label: string; cost: number; cap: string; max: number }> = [
  { key: 'cdn', label: 'CDN', cost: COMPONENT_SPECS.cdn.monthlyCost, cap: '50k/s', max: 5 },
  { key: 'lb', label: 'LB', cost: COMPONENT_SPECS.lb.monthlyCost, cap: '50k/s', max: 5 },
  { key: 'app', label: 'App Server', cost: COMPONENT_SPECS.app.monthlyCost, cap: '1k/s', max: 20 },
  { key: 'cache', label: 'Cache', cost: COMPONENT_SPECS.cache.monthlyCost, cap: '20k/s', max: 6 },
  { key: 'primary', label: 'Primary DB', cost: COMPONENT_SPECS.primary.monthlyCost, cap: '2k/s', max: 4 },
  { key: 'replica', label: 'Read Replica', cost: COMPONENT_SPECS.replica.monthlyCost, cap: '2k/s', max: 6 },
  { key: 'queue', label: 'Queue', cost: COMPONENT_SPECS.queue.monthlyCost, cap: '20k/s', max: 4 },
  { key: 'worker', label: 'Worker', cost: COMPONENT_SPECS.worker.monthlyCost, cap: '200/s', max: 15 },
];

interface MissionsViewProps {
  passedIds: number[];
  onPassMission: (id: number) => void;
  onOpenPlayground: () => void;
}

export function MissionsView({
  passedIds,
  onPassMission,
  onOpenPlayground,
}: MissionsViewProps) {
  const initialDraft = useMemo(() => loadMissionsDraft(), []);
  const initialSelectedId: MissionId =
    initialDraft && MISSIONS.some((m) => m.id === initialDraft.selectedId)
      ? initialDraft.selectedId
      : 1;
  const [selectedId, setSelectedId] = useState<MissionId>(initialSelectedId);
  const mission = useMemo(
    () => MISSIONS.find((m) => m.id === selectedId) ?? MISSIONS[0]!,
    [selectedId]
  );

  const initialMissionDraft = initialDraft?.byMission[initialSelectedId];
  const [topology, setTopology] = useState<MissionTopology>(
    () => initialMissionDraft?.topology ?? mission.starterTopology
  );
  const [prediction, setPrediction] = useState<string>(
    () => initialMissionDraft?.prediction ?? ''
  );
  const [predictionNote, setPredictionNote] = useState<string>(
    () => initialMissionDraft?.predictionNote ?? ''
  );
  const [hintsShown, setHintsShown] = useState(0);
  const [result, setResult] = useState<MissionResult | null>(null);
  const [showSolutionPrompt, setShowSolutionPrompt] = useState(false);

  const loadedIdRef = useRef<MissionId>(initialSelectedId);
  useEffect(() => {
    if (loadedIdRef.current === mission.id) return;
    loadedIdRef.current = mission.id;
    const saved = loadMissionsDraft()?.byMission[mission.id];
    setTopology(saved?.topology ?? mission.starterTopology);
    setPrediction(saved?.prediction ?? '');
    setPredictionNote(saved?.predictionNote ?? '');
    setHintsShown(0);
    setResult(null);
    setShowSolutionPrompt(false);
  }, [mission]);

  useEffect(() => {
    const existing = loadMissionsDraft()?.byMission ?? {};
    saveMissionsDraft({
      selectedId: mission.id,
      byMission: {
        ...existing,
        [mission.id]: { topology, prediction, predictionNote },
      },
    });
  }, [mission.id, topology, prediction, predictionNote]);

  const monthlyCost = topologyMonthlyCost(topology);

  const adjustTier = (
    key: 'cdn' | 'lb' | 'app' | 'cache' | 'primary' | 'replica' | 'queue' | 'worker',
    delta: number,
    max: number
  ) => {
    setTopology((prev) => ({
      ...prev,
      [key]: Math.min(max, Math.max(0, prev[key] + delta)),
    }));
    // Require a fresh run after architecture change
    setResult(null);
  };

  const handleRun = () => {
    if (!prediction) return;
    const res = evaluateMission(mission.id, topology);
    setResult(res);
    if (res.passed && !passedIds.includes(mission.id)) {
      onPassMission(mission.id);
    }
  };

  const handleLoadSolution = () => {
    setTopology(mission.referenceSolution);
    setResult(null);
    setShowSolutionPrompt(false);
  };

  const selectedPredictionLabel =
    mission.predictionOptions.find((o) => o.id === prediction)?.label ?? '';

  return (
    <div className="overview-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="layer-chip exercise">Exercises</span>
              <span className="badge neutral">
                {passedIds.length} / {MISSIONS.length} Passed
              </span>
            </div>
            <h2 className="panel-title">Architecture Missions (Predict Before You Run)</h2>
            <p className="panel-sub">
              Every mission is backed by automated Vitest solvability proofs running our
              deterministic simulation engine.
            </p>
          </div>
          <button type="button" className="btn" onClick={onOpenPlayground}>
            Open Sandbox Playground
          </button>
        </div>

        <div className="mission-tabs" role="tablist" aria-label="Choose mission">
          {MISSIONS.map((m) => {
            const done = passedIds.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={m.id === selectedId}
                className={`step-pill${m.id === selectedId ? ' active' : ''}${
                  done ? ' revealed' : ''
                }`}
                onClick={() => setSelectedId(m.id)}
              >
                <span>M{m.id}: {MISSION_SHORT_TITLES[m.id]}</span>
                {done && <span aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>
      </section>

      <article className="panel">
        <div className="panel-header">
          <div>
            <div className="detail-item-label">Mission {mission.id}</div>
            <h3 className="panel-title" style={{ fontSize: 18 }}>
              {mission.title}
            </h3>
            <p className="panel-sub">{mission.prompt}</p>
          </div>
          <div className="btn-row">
            <span className="dark-pill" style={{ background: 'var(--surface-code)', color: 'var(--ink)', borderColor: 'var(--border-strong)' }}>
              Cost: ${monthlyCost.toLocaleString()}/mo
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setTopology(mission.starterTopology);
                setResult(null);
              }}
            >
              Reset Starter
            </button>
          </div>
        </div>

        <div className="content-pad">
          <div className="mission-constraints">
            <div className="detail-item-label" style={{ marginBottom: 6 }}>
              Constraints &amp; Pass Criteria
            </div>
            <ul className="drill-list">
              {mission.constraints.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>

          <div className="learning-card" style={{ marginTop: 14 }}>
            <div className="learning-card-head">
              <span className="layer-chip exercise">Exercises</span>
              <h3>1. Configure Architecture</h3>
            </div>
            <div className="tier-grid">
              {TIERS.map((tier) => (
                <div key={tier.key} className="tier-card">
                  <div className="tier-head">
                    <strong>{tier.label}</strong>
                    <span className="mono" style={{ color: 'var(--ink-muted)', fontSize: 11 }}>
                      ${tier.cost} · {tier.cap}
                    </span>
                  </div>
                  <div className="tier-controls">
                    <button
                      type="button"
                      className="btn tier-btn"
                      aria-label={`Remove ${tier.label}`}
                      disabled={topology[tier.key] <= 0}
                      onClick={() => adjustTier(tier.key, -1, tier.max)}
                    >
                      −
                    </button>
                    <span className="tier-count mono">{topology[tier.key]}</span>
                    <button
                      type="button"
                      className="btn tier-btn"
                      aria-label={`Add ${tier.label}`}
                      disabled={topology[tier.key] >= tier.max}
                      onClick={() => adjustTier(tier.key, 1, tier.max)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mission-toggles">
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={topology.requestCoalescing}
                  onChange={(e) => {
                    setTopology((prev) => ({ ...prev, requestCoalescing: e.target.checked }));
                    setResult(null);
                  }}
                />
                <span>
                  <strong>Request Coalescing</strong> — cuts DB cache misses by 80% during cold
                  starts / flush storms.
                </span>
              </label>
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={topology.syncReplication}
                  onChange={(e) => {
                    setTopology((prev) => ({ ...prev, syncReplication: e.target.checked }));
                    setResult(null);
                  }}
                />
                <span>
                  <strong>Sync Replication</strong> — adds +10 ms to write latency, drops replica
                  lag to 0 s (0 lost acknowledged writes).
                </span>
              </label>
            </div>
          </div>

          <div className="learning-card" style={{ marginTop: 14 }}>
            <div className="learning-card-head">
              <span className="layer-chip exercise">Exercises</span>
              <h3>2. Predict the Outcome Before Running</h3>
            </div>
            <p className="muted-p">{mission.predictionQuestion}</p>
            <div className="quiz-options">
              {mission.predictionOptions.map((opt) => (
                <label
                  key={opt.id}
                  className={`quiz-opt${prediction === opt.id ? ' selected' : ''}`}
                >
                  <input
                    type="radio"
                    name={`pred-${mission.id}`}
                    checked={prediction === opt.id}
                    onChange={() => setPrediction(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <input
              type="text"
              className="input"
              style={{ width: '100%', minWidth: 0, marginTop: 10 }}
              placeholder="Optional: explain your reasoning (e.g., which component hits capacity first)..."
              value={predictionNote}
              onChange={(e) => setPredictionNote(e.target.value)}
            />

            <div className="btn-row" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn primary"
                disabled={!prediction}
                onClick={handleRun}
              >
                {prediction ? 'Run Simulation' : 'Select a Prediction to Run'}
              </button>
              {hintsShown < mission.hints.length && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setHintsShown((h) => h + 1)}
                >
                  Show Hint ({hintsShown + 1}/{mission.hints.length})
                </button>
              )}
              {!showSolutionPrompt ? (
                <button
                  type="button"
                  className="btn"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => setShowSolutionPrompt(true)}
                >
                  Load Reference Solution
                </button>
              ) : (
                <div className="btn-row" style={{ marginLeft: 'auto' }}>
                  <button type="button" className="btn primary" onClick={handleLoadSolution}>
                    Confirm Load Solution
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowSolutionPrompt(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {hintsShown > 0 && (
            <div className="learning-card" style={{ marginTop: 14 }}>
              <div className="learning-card-head">
                <span className="layer-chip explain">My Explanations</span>
                <h3>Hints ({hintsShown}/{mission.hints.length})</h3>
              </div>
              <ul className="drill-list">
                {mission.hints.slice(0, hintsShown).map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          )}

          {result && (
            <div
              className={`learning-card mission-result ${result.passed ? 'ok' : 'err'}`}
              role="status"
              style={{ marginTop: 14 }}
            >
              <div className="learning-card-head">
                <span className={`badge ${result.passed ? 'ok' : 'err'}`}>
                  {result.passed ? 'MISSION PASSED' : 'MISSION FAILED'}
                </span>
                <strong>Your prediction: &ldquo;{selectedPredictionLabel}&rdquo;</strong>
              </div>
              <p className="learning-prose" style={{ marginBottom: 10 }}>
                {result.summary}
              </p>
              <div className="md-table-wrap" style={{ margin: '10px 0' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Check</th>
                      <th>Actual</th>
                      <th>Target</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.checks.map((c, i) => (
                      <tr key={i}>
                        <td>{c.label}</td>
                        <td className="mono">{c.actual}</td>
                        <td className="mono">{c.target}</td>
                        <td>
                          <span className={`badge ${c.pass ? 'ok' : 'err'}`}>
                            {c.pass ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.timelineNotes.length > 0 && (
                <ul className="drill-list" style={{ marginTop: 8 }}>
                  {result.timelineNotes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
