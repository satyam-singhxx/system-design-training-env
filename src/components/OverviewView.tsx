import type { CompletedSets, LastVisited, QuizTopicResult } from '../lib/progress';

interface OverviewViewProps {
  totals: {
    primer: number;
    designs: number;
    ood: number;
    cards: number;
    quizTopics: number;
    missingImages: number;
    manifestFiles: number;
  };
  completed: CompletedSets;
  quizResults: Record<string, QuizTopicResult>;
  dueCardsCount: number;
  lastVisited: LastVisited | null;
  onNavigate: (view: 'plan' | 'review' | 'playground' | 'missions' | 'interview' | 'weak' | 'images' | 'manifest' | 'backup' | 'resume') => void;
  onOpenSearch: () => void;
}

export function OverviewView({
  totals,
  completed,
  quizResults,
  dueCardsCount,
  lastVisited,
  onNavigate,
  onOpenSearch,
}: OverviewViewProps) {
  const totalUnits = totals.primer + totals.designs + totals.ood + totals.cards;
  const doneUnits =
    completed.primer.length +
    completed.designs.length +
    completed.ood.length +
    completed.cards.length;
  const overallPct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;

  const cards = [
    {
      label: 'Primer Topics',
      done: completed.primer.length,
      total: totals.primer,
      hint: 'source/README.md sections',
    },
    {
      label: 'Design Solutions',
      done: completed.designs.length,
      total: totals.designs,
      hint: 'Walkthroughs + 8 .py files',
    },
    {
      label: 'OOD Notebooks',
      done: completed.ood.length,
      total: totals.ood,
      hint: 'Notebooks + outputs + 6 .py',
    },
    {
      label: 'Anki Cards',
      done: completed.cards.length,
      total: totals.cards,
      hint: '3 extracted SQLite decks',
    },
  ];

  return (
    <div className="overview-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Course Progress</h2>
            <p className="panel-sub">
              Live completion counts from <span className="mono">localStorage</span> —{' '}
              <strong>
                {doneUnits} of {totalUnits}
              </strong>{' '}
              items marked complete ({overallPct}%).
            </p>
          </div>
          <div className="btn-row">
            {lastVisited && lastVisited.view !== 'overview' && (
              <button type="button" className="btn primary" onClick={() => onNavigate('resume')}>
                Resume Last Item
              </button>
            )}
            <button type="button" className="btn" onClick={onOpenSearch}>
              Search (⌘K / Ctrl+K)
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('playground')}>
              Playground
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('missions')}>
              Missions (1–5)
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('interview')}>
              Interview Mode
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('weak')}>
              Weak Topics
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('review')}>
              SM-2 Review ({dueCardsCount} due)
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('plan')}>
              Open 8-Week Plan
            </button>
          </div>
        </div>
        <div className="content-pad">
          <div className="progress-track lg" aria-label={`Overall progress ${overallPct}%`}>
            <div className="progress-fill" style={{ width: `${overallPct}%` }} />
          </div>
          <div className="kpi-grid" style={{ marginTop: 16 }}>
            {cards.map((c) => {
              const pct = c.total > 0 ? Math.round((c.done / c.total) * 100) : 0;
              return (
                <div key={c.label} className="kpi-card">
                  <div className="kpi-label">{c.label}</div>
                  <div className="kpi-value">
                    {c.done}
                    <span className="kpi-denom">/{c.total}</span>
                  </div>
                  <div className="kpi-detail">{c.hint}</div>
                  <div className="progress-track" style={{ marginTop: 8 }}>
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Course Tools &amp; Source Integrity</h2>
            <p className="panel-sub">
              Every milestone builds directly on the verified Milestone 1A source extraction.
            </p>
          </div>
        </div>
        <div className="tool-grid">
          <button type="button" className="tool-card" onClick={() => onNavigate('review')}>
            <strong>Flashcard Review (SM-2)</strong>
            <span>
              {dueCardsCount} card{dueCardsCount === 1 ? '' : 's'} due now across 56 extracted Anki
              cards.
            </span>
          </button>
          <button type="button" className="tool-card" onClick={() => onNavigate('plan')}>
            <strong>8-Week Study Plan</strong>
            <span>
              {Object.keys(quizResults).length}/{totals.quizTopics} topic quizzes attempted · synced
              with progress.
            </span>
          </button>
          <button type="button" className="tool-card" onClick={() => onNavigate('backup')}>
            <strong>Export / Import Backup</strong>
            <span>Versioned JSON (schema v3, migrates v1 &amp; v2) validated strictly on import.</span>
          </button>
          <button type="button" className="tool-card" onClick={() => onNavigate('images')}>
            <strong>Image Verification Audit</strong>
            <span>
              45 hotlinked URLs mapped locally ({totals.missingImages} missing flagged explicitly).
            </span>
          </button>
          <button type="button" className="tool-card" onClick={() => onNavigate('manifest')}>
            <strong>Source Manifest ({totals.manifestFiles} files)</strong>
            <span>SHA-256 inventory and extraction status for every upstream file.</span>
          </button>
        </div>
      </section>
    </div>
  );
}
